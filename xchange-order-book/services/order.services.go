package services

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strconv"
	"time"
	"xchange-order-book/config"
	"xchange-order-book/models"
	"xchange-order-book/shared/orders"

	"github.com/sirupsen/logrus"
	"gorm.io/gorm"
)

type OrderService struct {
	db *gorm.DB
}

type AssetTransferRequest struct {
	OrderID         string   `json:"orderId"`
	MatchedOrderIds []string `json:"matchedOrderIds"`
	Market          string   `json:"market"`
}

func NewOrderService(db *gorm.DB) *OrderService {
	return &OrderService{db: db}
}

type Candlestick struct {
	Timestamp time.Time `json:"timestamp"`
	Open      float64   `json:"open"`
	High      float64   `json:"high"`
	Low       float64   `json:"low"`
	Close     float64   `json:"close"`
	Volume    float64   `json:"volume"`
}

type MovingAverage struct {
	Timestamp time.Time `json:"timestamp"`
	Value     float64   `json:"value"`
}

type CandlestickResponse struct {
	Candlesticks []Candlestick   `json:"candlesticks"`
	MA9          []MovingAverage `json:"ma9"`
	MA200        []MovingAverage `json:"ma200"`
	Stats        PriceStats      `json:"stats"`
}

type PriceStats struct {
	Open      float64 `json:"open"`
	High      float64 `json:"high"`
	Low       float64 `json:"low"`
	Close     float64 `json:"close"`
	Change    float64 `json:"change"`
	Amplitude float64 `json:"amplitude"`
	Volume    float64 `json:"volume"`
}

func (os *OrderService) PlaceOrder(ctx context.Context, userID, market string, orderType orders.OrderType, bid bool, size, price, stopPrice float64) (string, error) {
	tx := os.db.Begin()
	if tx.Error != nil {
		return "", fmt.Errorf("failed to start transaction: %w", tx.Error)
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			logrus.Errorf("Recovered from panic: %v", r)
		}
	}()

	var modelOrderType models.OrderType
	switch orderType {
	case orders.OrderType_LIMIT:
		modelOrderType = models.LimitOrder
	case orders.OrderType_MARKET:
		modelOrderType = models.MarketOrder
	case orders.OrderType_STOP_MARKET:
		modelOrderType = models.StopMarketOrder
	case orders.OrderType_STOP_LIMIT:
		modelOrderType = models.StopLimitOrder
	default:
		tx.Rollback()
		return "", fmt.Errorf("invalid order type: %v", orderType)
	}

	order := models.Order{
		UserID:         userID,
		Market:         market,
		Type:           modelOrderType,
		Bid:            bid,
		OriginalSize:   size,
		Size:           size,
		Price:          price,
		StopPrice:      stopPrice,
		Timestamp:      time.Now().UnixNano(),
		OrderTimeStamp: time.Now().UTC(),
		Status:         "PENDING",
		Volume:         0,
	}

	if err := tx.Create(&order).Error; err != nil {
		tx.Rollback()
		return "", fmt.Errorf("failed to create order: %w", err)
	}

	if modelOrderType == models.StopMarketOrder || modelOrderType == models.StopLimitOrder {
		logrus.WithFields(logrus.Fields{
			"order_id":   order.ID,
			"type":       modelOrderType,
			"market":     market,
			"stop_price": stopPrice,
		}).Info("Stop order placed, awaiting trigger")
		if err := tx.Commit().Error; err != nil {
			return "", fmt.Errorf("failed to commit stop order: %w", err)
		}
		return order.ID, nil
	}

	req := models.PlaceOrderRequest{
		UserID:    userID,
		Market:    market,
		Type:      modelOrderType,
		Bid:       bid,
		Size:      size,
		Price:     price,
		StopPrice: stopPrice,
	}

	var matches []models.Match
	var err error
	switch req.Type {
	case models.MarketOrder:
		matches, err = os.matchMarketOrder(tx, req, order.ID, userID, ctx)
		if err != nil {
			return "", err
		}
	case models.LimitOrder:
		matches, err = os.matchLimitOrder(tx, req, order.ID, userID)
		if err != nil {
			return "", err
		}
	default:
		tx.Rollback()
		return "", fmt.Errorf("invalid order type for matching: %s", req.Type)
	}
	if err != nil {
		tx.Rollback()
		return "", fmt.Errorf("failed to match order: %w", err)
	}

	var matchedOrderIds []string
	for _, match := range matches {
		matchedOrderIds = append(matchedOrderIds, match.MatchedOrderID)
		trade := models.Trade{
			OrderID:            order.ID,
			MatchedOrderID:     match.MatchedOrderID,
			Price:              match.Price,
			Size:               match.Size,
			ExecutedOrderPrice: match.Price,
			Total:              match.Price * match.Size,
			MakerId:            order.UserID,
			TakerId:            match.TakerId,
			MakerSize:          0,
			MakerVolume:        0,
			TakerSize:          0,
			TakerVolume:        0,
			Timestamp:          time.Now().UnixNano(),
			TradeTimeStamp:     time.Now().UTC(),
		}
		if err := tx.Create(&trade).Error; err != nil {
			tx.Rollback()
			return "", fmt.Errorf("failed to create trade: %w", err)
		}
	}

	if len(matches) > 0 {
		totalVolume := 0.0
		for _, match := range matches {
			totalVolume += match.Size * match.Price
		}
		if err := tx.Model(&models.Order{}).Where("id = ?", order.ID).Update("volume", totalVolume).Error; err != nil {
			tx.Rollback()
			return "", fmt.Errorf("failed to update order volume: %w", err)
		}
	}

	if err := tx.Commit().Error; err != nil {
		return "", fmt.Errorf("failed to commit transaction: %w", err)
	}

	// Send asset transfer request (async or handle differently based on requirements)
	url := config.GetEnv("ASSET_TRANSFER_URL", "http://localhost:5000/wallet/AssetTransfer")
	lastOrderJSON, err := sendAssetTransferRequest(url, order.ID, matchedOrderIds, market)
	if err != nil {
		logrus.WithFields(logrus.Fields{
			"order_id": order.ID,
			"error":    err,
		}).Error("Failed to send asset transfer request")
		// Not rolling back as the order is already committed
	} else if len(lastOrderJSON) > 0 {
		// Update trade fees using lastOrderJSON
		err = os.InsertTradeFromOrderJSON(ctx, lastOrderJSON)
		if err != nil {
			logrus.WithFields(logrus.Fields{
				"order_id": order.ID,
				"error":    err,
			}).Error("Failed to update trade fees from order JSON")
			// Not rolling back as the order is already committed
		}
	}

	logrus.WithFields(logrus.Fields{
		"order_id": order.ID,
		"type":     req.Type,
		"market":   req.Market,
		"matches":  len(matches),
	}).Info("Order placed successfully")

	return order.ID, nil
}

func sendAssetTransferRequest(url string, orderID string, matchedOrderIds []string, market string) ([]map[string]interface{}, error) {
	// Create the request payload
	payload := AssetTransferRequest{
		OrderID:         orderID,
		MatchedOrderIds: matchedOrderIds,
		Market:          market,
	}

	// Marshal the payload to JSON
	jsonData, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal payload: %v", err)
	}

	// Create a new HTTP POST request
	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %v", err)
	}

	// Set the Content-Type header
	req.Header.Set("Content-Type", "application/json")

	// Create an HTTP client and send the request
	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("failed to send request: %v", err)
	}
	defer resp.Body.Close()

	// Read the response body
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read response body: %v", err)
	}

	// Parse the response body into []map[string]interface{}
	var lastOrderJSON []map[string]interface{}
	if err := json.Unmarshal(body, &lastOrderJSON); err != nil {
		return nil, fmt.Errorf("failed to parse response JSON: %v", err)
	}

	// Log the response for debugging
	var prettyJSON bytes.Buffer
	if err := json.Indent(&prettyJSON, body, "", "  "); err != nil {
		logrus.Errorf("Failed to format response JSON: %v", err)
	} else {
		logrus.Infof("lastOrderJSON: %s", prettyJSON.String())
	}

	// Treat 200 and 201 as success
	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusCreated {
		return nil, fmt.Errorf("unexpected status code: %d", resp.StatusCode)
	}

	return lastOrderJSON, nil
}

func (os *OrderService) InsertTradeFromOrderJSON(ctx context.Context, lastOrderJSON []map[string]interface{}) error {
	tx := os.db.Begin()
	if tx.Error != nil {
		return fmt.Errorf("failed to start transaction: %w", tx.Error)
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			logrus.Errorf("Recovered from panic: %v", r)
		}
	}()

	type childAmountsType struct {
		parentSize  float64
		childVolume float64
		childFee    float64
	}

	var parentOrderID string
	var parentChildAmount float64
	var parentAmount float64
	var parentFee float64
	var childOrderIDs []string
	var childAmounts []childAmountsType

	for _, order := range lastOrderJSON {
		hierarchy, ok := order["hierarchy"].(string)
		if !ok {
			tx.Rollback()
			return fmt.Errorf("invalid hierarchy in order JSON")
		}
		orderID, ok := order["orderId"].(string)
		if !ok {
			tx.Rollback()
			return fmt.Errorf("invalid orderId in order JSON")
		}
		childAmount, ok := order["childAmount"].(float64)
		if !ok {
			tx.Rollback()
			return fmt.Errorf("invalid childAmount in order JSON")
		}
		parentParentAmount, ok := order["parentAmount"].(float64)
		if !ok {
			tx.Rollback()
			return fmt.Errorf("invalid childAmount in order JSON")
		}

		orderDetails, err := os.GetOrderByID(ctx, orderID)
		if err != nil {
			tx.Rollback()
			return fmt.Errorf("invalid Order Details")
		}

		if hierarchy == "parent" {
			parentOrderID = orderID
			parentChildAmount = childAmount
			parentAmount = parentParentAmount
			parentFee = (orderDetails.OriginalSize * orderDetails.Price) - childAmount
			fmt.Println("parentFee", parentFee)
		} else if hierarchy == "child" {
			childOrderIDs = append(childOrderIDs, orderID)
			childAmounts = append(childAmounts, childAmountsType{
				parentSize:  parentParentAmount,
				childVolume: childAmount,
				childFee:    orderDetails.OriginalSize - parentParentAmount,
			})

			fmt.Println("childAmounts", childAmounts)
		}
	}

	if parentOrderID == "" || len(childOrderIDs) == 0 {
		tx.Rollback()
		return fmt.Errorf("parent or child order ID not found")
	}

	// Update trades for each child order
	for i, childOrderID := range childOrderIDs {
		if err := tx.Model(&models.Trade{}).
			Where("order_id = ? AND matched_order_id = ?", parentOrderID, childOrderID).
			Updates(map[string]interface{}{
				"makerSize":   childAmounts[i].parentSize,
				"makerVolume": childAmounts[i].childVolume,
				"makerFee":    childAmounts[i].childFee,
				"takerSize":   parentAmount,
				"takerVolume": parentChildAmount,
				"takerFee":    parentFee,
			}).Error; err != nil {
			tx.Rollback()
			return fmt.Errorf("failed to update trade fees for order %s and matched order %s: %w", parentOrderID, childOrderID, err)
		}
	}

	if err := tx.Commit().Error; err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	logrus.WithFields(logrus.Fields{
		"order_id":          parentOrderID,
		"matched_order_ids": childOrderIDs,
		"maker_fee":         childAmounts,
		"taker_fee":         parentChildAmount,
	}).Info("Trade fees updated successfully")

	return nil
}

func (os *OrderService) GetOrderByID(ctx context.Context, orderID any) (*models.Order, error) {
	var order models.Order
	if err := os.db.Where("id = ?", orderID).First(&order).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fmt.Errorf("order with ID %s not found", orderID)
		}
		return nil, fmt.Errorf("failed to retrieve order: %v", err)
	}
	return &order, nil
}

func (os *OrderService) matchMarketOrder(tx *gorm.DB, req models.PlaceOrderRequest, orderID string, userId string, ctx context.Context) ([]models.Match, error) {
	var matches []models.Match
	var orders []models.Order

	// Query opposite side orders (bids for ask orders, asks for bid orders)
	// query := tx.Where("market = ? AND bid = ? AND size > 0 AND deleted_at IS NULL", req.Market, !req.Bid)
	if req.Bid {
		if err := tx.Where("market = ? AND bid = ? AND size > 0 AND user_id <> ? AND deleted_at is NULL", req.Market, false, userId).
			Order("price ASC, timestamp ASC").
			Find(&orders).Error; err != nil {
			return nil, err
		}
	} else {
		if err := tx.Where("market = ? AND bid = ? AND size > 0 AND  user_id <> ? AND deleted_at is NULL", req.Market, true, userId).
			Order("price DESC, timestamp ASC").
			Find(&orders).Error; err != nil {
			return nil, err
		}
	}

	remainingSize := req.Size
	// var totalPrice float64
	// var matchCount int
	for _, matchedOrder := range orders {
		if remainingSize <= 0 {
			break
		}

		sizeFilled := min(matchedOrder.Size, remainingSize)
		remainingSize -= sizeFilled

		matches = append(matches, models.Match{
			MatchedOrderID: matchedOrder.ID,
			Price:          matchedOrder.Price,
			Size:           sizeFilled,
			TakerId:        matchedOrder.UserID,
		})

		// totalPrice += matchedOrder.Price * sizeFilled
		// matchCount++

		// Update matched order
		newSize := matchedOrder.Size - sizeFilled
		status := "PENDING"
		if newSize <= 0 {
			status = "FILLED"
		}
		if err := tx.Model(&models.Order{}).
			Where("id = ?", matchedOrder.ID).
			Updates(map[string]interface{}{
				"size":   newSize,
				"status": status,
			}).Error; err != nil {
			return nil, fmt.Errorf("failed to update matched order %s: %w", matchedOrder.ID, err)
		}
	}

	price := 0.0
	status := "FILLED"
	if remainingSize > 0 {
		status = "PENDING"
		// For market orders with remaining size, fetch last trade price
		tradePrice, err := os.GetMarketLastTrade(ctx, req.Market)
		if err != nil {
			logrus.WithFields(logrus.Fields{
				"market": req.Market,
				"error":  err,
			}).Error("Failed to get last market trade")
			price = 0 // Handle as per your requirements
		} else {
			price = tradePrice.Price
			tradePriceJSON, _ := json.MarshalIndent(tradePrice, "", "  ")
			logrus.WithFields(logrus.Fields{
				"market":      req.Market,
				"last_price":  tradePrice.Price,
				"trade_price": string(tradePriceJSON),
			}).Debug("Last trade price retrieved")
		}
	}

	if err := tx.Model(&models.Order{}).
		Where("id = ?", orderID).
		Updates(map[string]interface{}{
			"size":   remainingSize,
			"status": status,
			"price":  price,
		}).Error; err != nil {
		return nil, fmt.Errorf("failed to update order %s: %w", orderID, err)
	}

	logrus.WithFields(logrus.Fields{
		"order_id":  orderID,
		"matches":   len(matches),
		"market":    req.Market,
		"remaining": remainingSize,
	}).Info("Market order matched")

	return matches, nil
}
func (os *OrderService) matchLimitOrder(tx *gorm.DB, req models.PlaceOrderRequest, orderID string, userId string) ([]models.Match, error) {
	var matches []models.Match
	var orders []models.Order

	// Query opposite side orders with price matching
	// query := tx.Where("market = ? AND bid = ? AND size > 0 AND deleted_at IS NULL", req.Market, !req.Bid)
	if req.Bid {
		if err := tx.Where("market = ? AND bid = ? AND size > 0 AND user_id <> ? AND price <= ? AND deleted_at is NULL", req.Market, false, userId, req.Price).
			Order("price ASC, timestamp ASC").
			Find(&orders).Error; err != nil {
			return nil, err
		}
	} else {
		if err := tx.Where("market = ? AND bid = ? AND size > 0 AND user_id <> ? AND price >= ? AND deleted_at is NULL", req.Market, true, userId, req.Price).
			Order("price DESC, timestamp ASC").
			Find(&orders).Error; err != nil {
			return nil, err
		}
	}

	remainingSize := req.Size
	for _, matchedOrder := range orders {
		if remainingSize <= 0 {
			break
		}

		sizeFilled := min(matchedOrder.Size, remainingSize)
		remainingSize -= sizeFilled

		matches = append(matches, models.Match{
			MatchedOrderID: matchedOrder.ID,
			Price:          matchedOrder.Price,
			Size:           sizeFilled,
			TakerId:        matchedOrder.UserID,
		})

		// Update matched order
		newSize := matchedOrder.Size - sizeFilled
		status := "PENDING"
		if newSize <= 0 {
			status = "FILLED"
		}
		if err := tx.Model(&models.Order{}).
			Where("id = ?", matchedOrder.ID).
			Updates(map[string]interface{}{
				"size":   newSize,
				"status": status,
			}).Error; err != nil {
			return nil, fmt.Errorf("failed to update matched order %s: %w", matchedOrder.ID, err)
		}
	}

	// Update the original order
	status := "FILLED"
	if remainingSize > 0 {
		status = "PENDING"
	}
	if err := tx.Model(&models.Order{}).
		Where("id = ?", orderID).
		Updates(map[string]interface{}{
			"size":   remainingSize,
			"status": status,
		}).Error; err != nil {
		return nil, fmt.Errorf("failed to update order %s: %w", orderID, err)
	}

	if remainingSize > 0 {
		logrus.WithFields(logrus.Fields{
			"order_id":       orderID,
			"remaining_size": remainingSize,
			"price":          req.Price,
			"market":         req.Market,
		}).Info("Limit order added to order book")
	}

	logrus.WithFields(logrus.Fields{
		"order_id": orderID,
		"matches":  len(matches),
		"market":   req.Market,
	}).Info("Limit order matched")

	return matches, nil
}

func (os *OrderService) GetOrders(ctx context.Context, userID string, market string) ([]*orders.Order, []*orders.Order, []*orders.MatchOrder, error) {
	type MatchedOrderDetails struct {
		ID           string  `json:"id"`
		UserID       string  `json:"user_id"`
		Market       string  `json:"market"`
		Type         string  `json:"order_type"`
		Bid          bool    `json:"bid"`
		Size         float64 `json:"size"`
		Price        float64 `json:"price"`
		Timestamp    int64   `json:"timestamp"`
		ParentId     string  `json:"parent_id"`
		OriginalSize float64 `json:"original_size"`
	}

	type MatchedOrder struct {
		MatchedOrderID      string               `json:"matched_order_id"`
		ExecutedOrderPrice  float64              `json:"executedOrderPrice"`
		ExecutedSize        float64              `json:"executedSize"`
		MakerFee            float64              `json:"makerFee"`
		TakerFee            float64              `json:"takerFee"`
		MatchedOrderDetails *MatchedOrderDetails `json:"matched_order_details"`
	}

	type OrderWithMatches struct {
		OrderID        string         `json:"order_id"`
		OrderUserID    string         `json:"order_user_id"`
		OrderMarket    string         `json:"order_market"`
		OrderType      string         `json:"order_type"`
		OrderBid       bool           `json:"order_bid"`
		OrderSize      float64        `json:"order_size"`
		OrderPrice     float64        `json:"order_price"`
		OrderTimestamp int64          `json:"order_timestamp"`
		OriginalSize   float64        `json:"original_size"`
		MatchedOrders  []MatchedOrder `json:"matched_orders"`
		Status         string         `json:"status"`
		MeanMatchPrice float64        `json:"mean_match_price"` // New field for mean price
	}

	type TempOrderData struct {
		OrderData []byte `json:"order_data"`
	}

	var tempData []TempOrderData

	query := `
            SELECT
                json_build_object(
                    'order_id', o.id,
                    'order_user_id', o.user_id,
                    'order_market', o.market,
                    'order_type', o.order_type,
                    'order_bid', o.bid,
                    'order_size', o.size,
                    'order_price', o.price,
                    'order_timestamp', o.timestamp,
                    'original_size', o."originalSize",
                    'status', o."status",
                    'matched_orders', COALESCE(
                        (
                            SELECT json_agg(
                                json_build_object(
                                    'matched_order_id', t.matched_order_id,
                                    'executedOrderPrice', t."executedOrderPrice",
									'makerFee',t."makerFee",
									'takerFee',t."takerFee",
									'executedSize',t."size",
                                    'matched_order_details', CASE
                                        WHEN o2.id IS NOT NULL THEN json_build_object(
                                            'parent_id', o.id,
                                            'id', o2.id,
                                            'user_id', o2.user_id,
                                            'market', o2.market,
                                            'order_type', o2.order_type,
                                            'bid', o2.bid,
                                            'size', o2.size,
                                            'price', o2.price,
                                            'timestamp', t."timestamp",
                                            'original_size', o2."originalSize"
                                        )
                                        ELSE NULL
                                    END
                                )
                            )
                            FROM trades t
                            LEFT JOIN orders o2 ON o2.id = t.matched_order_id
                            WHERE t.order_id = o.id OR t.matched_order_id = o.id
                        ),
                        '[]'::json
                    )
                ) AS order_data
            FROM
                orders o
            WHERE
                o.user_id = ?`

	args := []interface{}{userID}
	if market != "" {
		query += ` AND o.market = ?`
		args = append(args, market)
	}
	err := os.db.WithContext(ctx).
		Raw(query, args...).
		Scan(&tempData).Error
	if err != nil {
		fmt.Printf("Failed to query orders: %v\n", err)
		return nil, nil, nil, err
	}

	var orderData []OrderWithMatches
	for _, td := range tempData {
		var order OrderWithMatches
		if err := json.Unmarshal(td.OrderData, &order); err != nil {
			fmt.Printf("Failed to unmarshal order_data: %v\n", err)
			return nil, nil, nil, err
		}

		// Calculate mean price of matched orders
		if len(order.MatchedOrders) > 0 {
			var totalPrice float64
			var validMatches int
			for _, mo := range order.MatchedOrders {
				if mo.MatchedOrderDetails != nil {
					totalPrice += mo.ExecutedOrderPrice
					validMatches++
				}
			}
			if validMatches > 0 {
				order.MeanMatchPrice = totalPrice / float64(validMatches)
			} else {
				order.MeanMatchPrice = 0.0
			}
		} else {
			order.MeanMatchPrice = 0.0
		}

		orderData = append(orderData, order)
	}

	asks := []*orders.Order{}
	bids := []*orders.Order{}
	orderMap := make(map[string]*orders.Order)
	var matchedOrders []*orders.MatchOrder
	for _, om := range orderData {
		if _, exists := orderMap[om.OrderID]; !exists {
			pbOrder := &orders.Order{
				Id:             om.OrderID,
				UserId:         om.OrderUserID,
				Market:         om.OrderMarket,
				OrderType:      convertModelOrderTypeToPB(models.OrderType(om.OrderType)),
				Bid:            om.OrderBid,
				Size:           om.OrderSize,
				Price:          om.OrderPrice,
				Timestamp:      strconv.FormatInt(om.OrderTimestamp, 10),
				OriginalSize:   om.OriginalSize,
				Status:         om.Status,
				MeanMatchPrice: float32(om.MeanMatchPrice),
			}
			orderMap[om.OrderID] = pbOrder
			if om.OrderBid {
				bids = append(bids, pbOrder)
			} else {
				asks = append(asks, pbOrder)
			}
		}

		for _, mo := range om.MatchedOrders {
			if mo.MatchedOrderDetails != nil {
				pbMatchedOrder := &orders.MatchOrder{
					Id:                 mo.MatchedOrderDetails.ID,
					UserId:             mo.MatchedOrderDetails.UserID,
					Market:             mo.MatchedOrderDetails.Market,
					OrderType:          convertModelOrderTypeToPB(models.OrderType(mo.MatchedOrderDetails.Type)),
					Bid:                mo.MatchedOrderDetails.Bid,
					Size:               mo.MatchedOrderDetails.Size,
					Price:              mo.MatchedOrderDetails.Price,
					Timestamp:          strconv.FormatInt(mo.MatchedOrderDetails.Timestamp, 10),
					ParentId:           mo.MatchedOrderDetails.ParentId,
					ExecutedOrderPrice: mo.ExecutedOrderPrice,
					ExecutedSize:       mo.ExecutedSize,
					MakerFee:           float32(mo.MakerFee),
					TakerFee:           float32(mo.TakerFee),
				}
				matchedOrders = append(matchedOrders, pbMatchedOrder)
			} else {
				fmt.Printf("No matched order details for OrderID %s: MatchedOrderID=%s\n",
					om.OrderID, mo.MatchedOrderID)
			}
		}
	}

	return asks, bids, matchedOrders, nil
}
func convertModelOrderTypeToPB(modelType models.OrderType) orders.OrderType {
	switch modelType {
	case models.LimitOrder:
		return orders.OrderType_LIMIT
	case models.MarketOrder:
		return orders.OrderType_MARKET
	default:
		return orders.OrderType_LIMIT // Default to LIMIT or handle error
	}
}

func (os *OrderService) GetOrderBook(ctx context.Context, market string, orderType string) (*orders.OrderBookData, error) {
	// var modelOrders []models.Order
	// if err := os.db.WithContext(ctx).Debug().
	// 	Where("market = ? AND  order_type = ? AND size > 0", market, orderType).
	// 	Order("price DESC, timestamp ASC").
	// 	Find(&modelOrders).Error; err != nil {
	// 	return nil, err
	// }

	// book := &orders.OrderBookData{
	// 	Asks:           []*orders.Order{},
	// 	Bids:           []*orders.Order{},
	// 	TotalBidVolume: 0,
	// 	TotalAskVolume: 0,
	// }

	// for _, o := range modelOrders {
	// 	// Convert models.Order to orders.Order
	// 	pbOrder := &orders.Order{
	// 		Id:           o.ID, // Assuming ID is a uint (from gorm.Model), convert to string
	// 		UserId:       o.UserID,
	// 		Market:       o.Market,
	// 		OrderType:    convertModelOrderTypeToPB(o.Type),
	// 		Bid:          o.Bid,
	// 		Size:         o.Size,
	// 		Price:        o.Price,
	// 		OriginalSize: o.OriginalSize,
	// 		Timestamp:    strconv.FormatInt(o.Timestamp, 10),
	// 	}

	// 	if o.Bid {
	// 		book.Bids = append(book.Bids, pbOrder)
	// 		book.TotalBidVolume += o.Size
	// 	} else {
	// 		book.Asks = append(book.Asks, pbOrder)
	// 		book.TotalAskVolume += o.Size
	// 	}
	// }

	// return book, nil

	type AggregatedOrder struct {
		Bid   bool    `gorm:"column:bid"`
		Price float64 `gorm:"column:price"`
		Qty   float64 `gorm:"column:qty"`
	}

	var aggregatedOrders []AggregatedOrder
	if err := os.db.WithContext(ctx).Debug().
		Model(&models.Order{}).
		Select("bid, price, SUM(size) as qty").
		Where("market = ? AND size > 0", market).
		Group("bid, price").
		Find(&aggregatedOrders).Error; err != nil {
		return nil, err
	}

	book := &orders.OrderBookData{
		Asks:           []*orders.Order{},
		Bids:           []*orders.Order{},
		TotalBidVolume: 0,
		TotalAskVolume: 0,
	}

	for _, agg := range aggregatedOrders {
		pbOrder := &orders.Order{
			Price:  agg.Price,
			Size:   agg.Qty,
			Market: market,
			Bid:    agg.Bid,
		}

		if agg.Bid {
			book.Bids = append(book.Bids, pbOrder)
			book.TotalBidVolume += agg.Qty * agg.Price
		} else {
			book.Asks = append(book.Asks, pbOrder)
			book.TotalAskVolume += agg.Qty * agg.Price
		}
	}

	// Sort Bids (descending by price) and Asks (ascending by price)
	sort.Slice(book.Bids, func(i, j int) bool {
		return book.Bids[i].Price > book.Bids[j].Price
	})
	sort.Slice(book.Asks, func(i, j int) bool {
		return book.Asks[i].Price > book.Asks[j].Price
	})

	return book, nil
}

func (os *OrderService) GetMarketLastTrade(ctx context.Context, market string) (*models.Order, error) {
	type Result struct {
		models.Order
		ExecutedOrderPrice float64 // Match the case of excutedOrder from the query
		Price              float64
	}

	var result Result

	// Execute the UNION query
	if err := os.db.WithContext(ctx).Debug().
		Raw(`
            SELECT o.*, t."executedOrderPrice", t.price
            FROM orders o
            INNER JOIN trades t ON o.id = t.order_id
            WHERE o.market = ?
            UNION
            SELECT o.*, t."executedOrderPrice", t.price
            FROM orders o
            INNER JOIN trades t ON o.id = t.matched_order_id
            WHERE o.market = ?
            ORDER BY timestamp DESC
            LIMIT 1
        `, market, market).
		Scan(&result).Error; err != nil {
		return nil, fmt.Errorf("failed to get last market trade for market %s: %v", market, err)
	}

	// Log the result as JSON for debugging
	resultJSON, err := json.MarshalIndent(result, "", "  ")
	if err != nil {
		fmt.Printf("Failed to marshal lastOrderJSON to JSON: %v\n", err)
		return nil, fmt.Errorf("failed to marshal order for market %s: %v", market, err)
	}
	fmt.Println("lastOrderJSON:", string(resultJSON))

	// Check if an order was found
	if result.Order.ID == "" {
		return nil, fmt.Errorf("order with market %s not found", market)
	}

	// Assign the price from the trades table to the order
	if result.ExecutedOrderPrice == 0 {
		result.Order.Price = result.Price
	} else {
		result.Order.Price = result.ExecutedOrderPrice
	}

	return &result.Order, nil
}

func (os *OrderService) CancelOrder(ctx context.Context, orderID string) error {

	if orderID == "" {
		return fmt.Errorf("invalid order ID")
	}

	// Perform the update and get the result
	result := os.db.WithContext(ctx).Model(&models.Order{}).
		Where("id = ? AND deleted_at IS NULL", orderID).
		Updates(map[string]interface{}{
			"status":     "CANCELED",
			"deleted_at": time.Now().UTC(),
		})

	// Check for errors
	if result.Error != nil {
		return fmt.Errorf("failed to cancel order: %w", result.Error)
	}

	// Check if any rows were affected
	if result.RowsAffected == 0 {
		return fmt.Errorf("order not found or already canceled")
	}

	logrus.WithFields(logrus.Fields{
		"order_id": orderID,
	}).Info("Order canceled successfully")

	return nil
}

func (os *OrderService) GetBestBid(ctx context.Context, market string) (*orders.Order, error) {
	var modelOrder models.Order
	if err := os.db.WithContext(ctx).
		Where("market = ? AND bid = ? AND size > 0", market, false).
		Order("price DESC, timestamp ASC").
		First(&modelOrder).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil // No bid found, return nil order
		}
		return nil, err
	}

	// Convert models.Order to orders.Order
	pbOrder := &orders.Order{
		Id:        modelOrder.ID, // Assuming ID is a uint (from gorm.Model), convert to string
		UserId:    modelOrder.UserID,
		Market:    modelOrder.Market,
		OrderType: convertModelOrderTypeToPB(modelOrder.Type),
		Bid:       modelOrder.Bid,
		Size:      modelOrder.Size,
		Price:     modelOrder.Price,
		Timestamp: strconv.FormatInt(modelOrder.Timestamp, 10),
	}

	return pbOrder, nil
}

func (os *OrderService) GetBestAsk(ctx context.Context, market string) (*orders.Order, error) {
	var modelOrder models.Order
	if err := os.db.WithContext(ctx).
		Where("market = ? AND bid = ? AND size > 0", market, true).
		Order("price ASC, timestamp ASC").
		First(&modelOrder).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil // No ask found, return nil order
		}
		return nil, err
	}

	// Convert models.Order to orders.Order
	pbOrder := &orders.Order{
		Id:        modelOrder.ID, // Assuming ID is a uint (from gorm.Model), convert to string
		UserId:    modelOrder.UserID,
		Market:    modelOrder.Market,
		OrderType: convertModelOrderTypeToPB(modelOrder.Type),
		Bid:       modelOrder.Bid,
		Size:      modelOrder.Size,
		Price:     modelOrder.Price,
		Timestamp: strconv.FormatInt(modelOrder.Timestamp, 10),
	}

	return pbOrder, nil
}

func (os *OrderService) OldGetCandlesticks(ctx context.Context, market string, interval int64, startTime, endTime string) (*orders.CandlestickResponse, error) {
	// Parse the input date strings
	start, err := time.Parse("2006-01-02 15:04:05", startTime)
	if err != nil {
		return nil, fmt.Errorf("invalid start_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err)
	}
	end, err := time.Parse("2006-01-02 15:04:05", endTime)
	if err != nil {
		return nil, fmt.Errorf("invalid end_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err)
	}

	// Ensure end time is after start time
	if end.Before(start) || end.Equal(start) {
		return nil, fmt.Errorf("end_time must be after start_time")
	}

	// Fetch the last known price for the market (optional, for continuity)
	var lastPrice float64
	var lastTrade models.Trade
	err = os.db.WithContext(ctx).
		Where("order_id IN (SELECT id FROM orders WHERE market = ?)", market).
		Order("created_at DESC").
		First(&lastTrade).Error
	if err == nil {
		lastPrice = lastTrade.ExecutedOrderPrice
	} else {
		lastPrice = 0 // Default price if no prior trades exist
	}

	var trades []models.Trade
	// Fetch trades for the market within the time range using CreatedAt
	if err := os.db.WithContext(ctx).Debug().
		Where("order_id IN (SELECT id FROM orders WHERE market = ?)", market).
		Where("created_at BETWEEN ? AND ?", start, end).
		Order("created_at ASC").
		Preload("Order").Preload("MatchedOrder").
		Find(&trades).Error; err != nil {
		return nil, err
	}

	candlesticks := aggregateToCandlesticks(trades, interval, start, end, lastPrice)

	candlesticksJSON, err := json.MarshalIndent(candlesticks, "", "  ")
	if err != nil {
		fmt.Printf("Failed to marshal orderData to JSON: %v\n", err)
	}
	fmt.Println("matchJSON:", string(candlesticksJSON))

	// Convert models.Candlestick to orders.Candlestick
	pbCandlesticks := make([]*orders.Candlestick, len(candlesticks))
	for i, c := range candlesticks {
		pbCandlesticks[i] = &orders.Candlestick{
			Timestamp: c.Timestamp.Format(time.RFC3339),
			Open:      c.Open,
			High:      c.High,
			Low:       c.Low,
			Close:     c.Close,
			Volume:    c.Volume,
		}
	}

	// Calculate moving averages
	ma9 := calculateMovingAverage(candlesticks, 9)
	ma200 := calculateMovingAverage(candlesticks, 200)

	// Convert models.MovingAverage to orders.MovingAverage
	pbMa9 := make([]*orders.MovingAverage, len(ma9))
	for i, ma := range ma9 {
		pbMa9[i] = &orders.MovingAverage{
			Timestamp: ma.Timestamp.Format(time.RFC3339),
			Value:     ma.Value,
		}
	}
	pbMa200 := make([]*orders.MovingAverage, len(ma200))
	for i, ma := range ma200 {
		pbMa200[i] = &orders.MovingAverage{
			Timestamp: ma.Timestamp.Format(time.RFC3339),
			Value:     ma.Value,
		}
	}

	// Calculate price stats
	stats := calculatePriceStats(candlesticks)

	// Convert models.PriceStats to orders.PriceStats
	pbStats := &orders.PriceStats{
		Open:      stats.Open,
		High:      stats.High,
		Low:       stats.Low,
		Close:     stats.Close,
		Change:    stats.Change,
		Amplitude: stats.Amplitude,
		Volume:    stats.Volume,
	}

	return &orders.CandlestickResponse{
		Candlesticks: pbCandlesticks,
		Ma9:          pbMa9,
		Ma200:        pbMa200,
		Stats:        pbStats,
	}, nil
}

func (os *OrderService) GetCandlesticks(ctx context.Context, market string, interval int64, startTime, endTime string) (*orders.CandlestickResponse, error) {
	// Parse the input date strings
	start, err := time.Parse("2006-01-02 15:04:05", startTime)
	if err != nil {
		return nil, fmt.Errorf("invalid start_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err)
	}
	end, err := time.Parse("2006-01-02 15:04:05", endTime)
	if err != nil {
		return nil, fmt.Errorf("invalid end_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err)
	}

	// Ensure end time is after start time
	if end.Before(start) || end.Equal(start) {
		return nil, fmt.Errorf("end_time must be after start_time")
	}

	// Defineburgo: Define struct to hold query results
	type CandlestickResult struct {
		IntervalStart time.Time `json:"interval_start"`
		Timestamp     int64     `json:"timestamp"`
		Open          float64   `json:"open"`
		High          float64   `json:"high"`
		Low           float64   `json:"low"`
		Close         float64   `json:"close"`
		Volume        float64   `json:"volume"`
	}

	// SQL query with dynamic interval using date_bin
	query := `
		WITH time_series AS (
			SELECT generate_series(
				?::timestamp,
				?::timestamp,
				?::interval
			) AS interval_start
		),
		trade_data AS (
			SELECT 
				t.price,
				t.size,
				t.trade_timestamp,
				date_bin(?::interval, t.trade_timestamp, '1970-01-01'::timestamp) AS interval_start
			FROM trades t
			JOIN orders o ON o.id = t.order_id
			WHERE o.market = ?
				AND t.trade_timestamp BETWEEN ? AND ?
		),
		trade_data_with_ranks AS (
			SELECT *,
				ROW_NUMBER() OVER (PARTITION BY interval_start ORDER BY trade_timestamp) AS rn_open,
				ROW_NUMBER() OVER (PARTITION BY interval_start ORDER BY trade_timestamp DESC) AS rn_close
			FROM trade_data
		),
		ohlcv_raw AS (
			SELECT 
				interval_start,
				MAX(CASE WHEN rn_open = 1 THEN price END) AS open,
				MAX(price) AS high,
				MIN(price) AS low,
				MAX(CASE WHEN rn_close = 1 THEN price END) AS close,
				SUM(size) AS volume
			FROM trade_data_with_ranks
			GROUP BY interval_start
		),
		merged AS (
			SELECT 
				ts.interval_start,
				o.open,
				o.high,
				o.low,
				o.close,
				o.volume
			FROM time_series ts
			LEFT JOIN ohlcv_raw o ON o.interval_start = ts.interval_start
		),
		filled AS (
			SELECT
				interval_start,
				COALESCE(open, LAG(close) OVER (ORDER BY interval_start)) AS open,
				COALESCE(high, LAG(close) OVER (ORDER BY interval_start)) AS high,
				COALESCE(low, LAG(close) OVER (ORDER BY interval_start)) AS low,
				COALESCE(close, LAG(close) OVER (ORDER BY interval_start)) AS close,
				COALESCE(volume, 0) AS volume
			FROM merged
		)
		SELECT 
			interval_start,
			EXTRACT(EPOCH FROM interval_start)::INT AS timestamp,
			open,
			high,
			low,
			close,
			volume
		FROM filled
		ORDER BY interval_start;
	`

	// Format interval as a PostgreSQL interval (e.g., "60 seconds")
	intervalStr := fmt.Sprintf("%d seconds", interval)
	var results []CandlestickResult
	if err := os.db.WithContext(ctx).Raw(query, start, end, intervalStr, intervalStr, market, start, end).Scan(&results).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch candlestick data: %v", err)
	}

	// Convert query results to models.Candlestick
	candlesticks := make([]Candlestick, len(results))
	for i, r := range results {
		candlesticks[i] = Candlestick{
			Timestamp: time.Unix(r.Timestamp, 0), // Convert Unix seconds to time.Time
			Open:      r.Open,
			High:      r.High,
			Low:       r.Low,
			Close:     r.Close,
			Volume:    r.Volume,
		}
	}

	// Debug logging (optional, remove in production)
	candlesticksJSON, err := json.MarshalIndent(candlesticks, "", "  ")
	if err != nil {
		fmt.Printf("Failed to marshal candlesticks to JSON: %v\n", err)
	}
	fmt.Println("candlesticksJSON:", string(candlesticksJSON))

	// Convert to orders.Candlestick for response
	pbCandlesticks := make([]*orders.Candlestick, len(candlesticks))
	for i, c := range candlesticks {
		pbCandlesticks[i] = &orders.Candlestick{
			Timestamp: c.Timestamp.Format(time.RFC3339),
			Open:      c.Open,
			High:      c.High,
			Low:       c.Low,
			Close:     c.Close,
			Volume:    c.Volume,
		}
	}

	// Calculate moving averages
	ma9 := calculateMovingAverage(candlesticks, 9)
	ma200 := calculateMovingAverage(candlesticks, 200)

	// Convert models.MovingAverage to orders.MovingAverage
	pbMa9 := make([]*orders.MovingAverage, len(ma9))
	for i, ma := range ma9 {
		pbMa9[i] = &orders.MovingAverage{
			Timestamp: ma.Timestamp.Format(time.RFC3339),
			Value:     ma.Value,
		}
	}
	pbMa200 := make([]*orders.MovingAverage, len(ma200))
	for i, ma := range ma200 {
		pbMa200[i] = &orders.MovingAverage{
			Timestamp: ma.Timestamp.Format(time.RFC3339),
			Value:     ma.Value,
		}
	}

	// Calculate price stats
	stats := calculatePriceStats(candlesticks)

	// Convert models.PriceStats to orders.PriceStats
	pbStats := &orders.PriceStats{
		Open:      stats.Open,
		High:      stats.High,
		Low:       stats.Low,
		Close:     stats.Close,
		Change:    stats.Change,
		Amplitude: stats.Amplitude,
		Volume:    stats.Volume,
	}

	return &orders.CandlestickResponse{
		Candlesticks: pbCandlesticks,
		Ma9:          pbMa9,
		Ma200:        pbMa200,
		Stats:        pbStats,
	}, nil
}
func aggregateToCandlesticks(trades []models.Trade, interval int64, startTime, endTime time.Time, defaultPrice float64) []Candlestick {
	candlesticks := []Candlestick{}
	intervalDuration := time.Duration(interval) * time.Second

	// Align the start time to the nearest interval
	currentInterval := startTime.Truncate(intervalDuration)

	// If no trades, generate empty candlesticks for the entire time range
	if len(trades) == 0 {
		for !currentInterval.After(endTime) {
			candlesticks = append(candlesticks, Candlestick{
				Timestamp: currentInterval,
				Open:      defaultPrice,
				High:      defaultPrice,
				Low:       defaultPrice,
				Close:     defaultPrice,
				Volume:    0,
			})
			currentInterval = currentInterval.Add(intervalDuration)
		}
		return candlesticks
	}

	// Process trades as before
	var ohlc Candlestick
	var firstTradeInInterval = true
	lastOHLC := Candlestick{}

	tradeIndex := 0
	for !currentInterval.After(endTime) {
		// Check if there are trades in the current interval
		hasTrades := false
		for tradeIndex < len(trades) {
			trade := trades[tradeIndex]
			tradeInterval := trade.TradeTimeStamp.Truncate(intervalDuration)

			// If trade is in the future interval, break and move to next interval
			if tradeInterval.After(currentInterval) {
				break
			}

			// If trade belongs to the current interval
			if tradeInterval.Equal(currentInterval) {
				hasTrades = true
				price := trade.Price
				volume := trade.Size
				if firstTradeInInterval {
					ohlc = Candlestick{
						Timestamp: currentInterval,
						Open:      price,
						High:      price,
						Low:       price,
						Close:     price,
						Volume:    volume,
					}
					firstTradeInInterval = false
				} else {
					ohlc.High = max(ohlc.High, price)
					ohlc.Low = min(ohlc.Low, price)
					ohlc.Close = price
					ohlc.Volume += volume
				}
				tradeIndex++
			}
		}

		// If there were trades in this interval, append the candlestick
		if hasTrades && !ohlc.Timestamp.IsZero() {
			candlesticks = append(candlesticks, ohlc)
			lastOHLC = ohlc
		} else {
			// No trades in this interval, use the last known close price or default
			price := defaultPrice
			if !lastOHLC.Timestamp.IsZero() {
				price = lastOHLC.Close
			}
			candlesticks = append(candlesticks, Candlestick{
				Timestamp: currentInterval,
				Open:      price,
				High:      price,
				Low:       price,
				Close:     price,
				Volume:    0,
			})
		}

		// Move to the next interval
		currentInterval = currentInterval.Add(intervalDuration)
		firstTradeInInterval = true
	}

	return candlesticks
}

// calculateMovingAverage computes a moving average over the candlesticks
func calculateMovingAverage(candlesticks []Candlestick, period int) []MovingAverage {
	ma := []MovingAverage{}
	if len(candlesticks) < period {
		return ma
	}

	for i := period - 1; i < len(candlesticks); i++ {
		sum := 0.0
		for j := i - period + 1; j <= i; j++ {
			sum += candlesticks[j].Close
		}
		avg := sum / float64(period)
		ma = append(ma, MovingAverage{
			Timestamp: candlesticks[i].Timestamp,
			Value:     avg,
		})
	}

	return ma
}

// calculatePriceStats computes OHLC stats, change, and amplitude
func calculatePriceStats(candlesticks []Candlestick) PriceStats {
	if len(candlesticks) == 0 {
		return PriceStats{}
	}

	first := candlesticks[0]
	last := candlesticks[len(candlesticks)-1]
	high := first.High
	low := first.Low
	totalVolume := 0.0

	for _, candle := range candlesticks {
		high = max(high, candle.High)
		low = min(low, candle.Low)
		totalVolume += candle.Volume
	}

	change := (last.Close - first.Open) / first.Open * 100
	amplitude := (high - low) / first.Open * 100

	return PriceStats{
		Open:      first.Open,
		High:      high,
		Low:       low,
		Close:     last.Close,
		Change:    change,
		Amplitude: amplitude,
		Volume:    totalVolume,
	}
}

func max(a, b float64) float64 {
	if a > b {
		return a
	}
	return b
}

func min(a, b float64) float64 {
	if a < b {
		return a
	}
	return b
}

func (os *OrderService) MonitorAndTriggerStopOrders(ctx context.Context) error {

	var orders []models.Order
	if err := os.db.WithContext(ctx).
		Where("status = ?", "PENDING").
		Where("order_type IN (?, ?)", models.StopMarketOrder, models.StopLimitOrder).
		Find(&orders).Error; err != nil {
		return err
	}

	marketOrders := make(map[string][]models.Order)
	for _, order := range orders {
		marketOrders[order.Market] = append(marketOrders[order.Market], order)
	}

	// Define the time range for fetching candlesticks (e.g., last 1 minute)
	now := time.Now().UTC()
	startTime := now.Add(-1 * time.Minute).Format("2006-01-02 15:04:05")
	endTime := now.Format("2006-01-02 15:04:05")

	for market, marketPendingOrders := range marketOrders {
		// Call GetCandlesticks with string dates
		candlestickResp, err := os.GetCandlesticks(ctx, market, 60, startTime, endTime)
		if err != nil {
			logrus.WithField("market", market).Errorf("Failed to fetch candlesticks: %v", err)
			continue
		}

		if len(candlestickResp.Candlesticks) == 0 {
			continue
		}

		latestPrice := candlestickResp.Candlesticks[len(candlestickResp.Candlesticks)-1].Close
		logrus.WithFields(logrus.Fields{
			"market":       market,
			"latest_price": latestPrice,
		}).Debug("Monitoring market price")

		for _, order := range marketPendingOrders {
			shouldTrigger := false
			if order.Bid {
				if latestPrice >= order.StopPrice {
					shouldTrigger = true
				}
			} else {
				if latestPrice <= order.StopPrice {
					shouldTrigger = true
				}
			}

			if shouldTrigger {
				logrus.WithFields(logrus.Fields{
					"order_id":     order.ID,
					"market":       market,
					"stop_price":   order.StopPrice,
					"latest_price": latestPrice,
				}).Info("Triggering stop order")

				tx := os.db.Begin()
				if tx.Error != nil {
					logrus.Errorf("Failed to start transaction: %v", tx.Error)
					continue
				}
				defer tx.Rollback()

				if err := tx.Model(&models.Order{}).
					Where("id = ?", order.ID).
					Updates(map[string]interface{}{
						"status": "TRIGGERED",
						"order_type": map[models.OrderType]models.OrderType{
							models.StopMarketOrder: models.MarketOrder,
							models.StopLimitOrder:  models.LimitOrder,
						}[order.Type],
					}).Error; err != nil {
					logrus.Errorf("Failed to update order status: %v", err)
					continue
				}

				req := models.PlaceOrderRequest{
					UserID: order.UserID,
					Market: order.Market,
					Type: map[models.OrderType]models.OrderType{
						models.StopMarketOrder: models.MarketOrder,
						models.StopLimitOrder:  models.LimitOrder,
					}[order.Type],
					Bid:       order.Bid,
					Size:      order.Size,
					Price:     order.Price,
					StopPrice: 0,
				}

				var matches []models.Match
				var err error
				switch req.Type {
				case models.MarketOrder:
					matches, err = os.matchMarketOrder(tx, req, order.ID, order.UserID, ctx)
					if err != nil {
						logrus.Errorf("Failed to match market order: %v", err)
						continue
					}
					if err := tx.Model(&models.Order{}).Where("id = ?", order.ID).Update("size", 0).Update("status", "FILLED").Error; err != nil {
						logrus.Errorf("Failed to update order size: %v", err)
						continue
					}
				case models.LimitOrder:
					matches, err = os.matchLimitOrder(tx, req, order.ID, order.UserID)
					if err != nil {
						logrus.Errorf("Failed to match limit order: %v", err)
						continue
					}
					status := "FILLED"
					if req.Size > 0 {
						status = "PARTIALLY_FILLED"
					}
					if err := tx.Model(&models.Order{}).Where("id = ?", order.ID).Update("status", status).Error; err != nil {
						logrus.Errorf("Failed to update order status: %v", err)
						continue
					}
				}

				for _, match := range matches {
					trade := models.Trade{
						OrderID:        order.ID,
						MatchedOrderID: match.MatchedOrderID,
						Price:          match.Price,
						Size:           match.Size,
						TradeTimeStamp: time.Now().UTC(), // Use time.Time instead of UnixNano
					}
					if err := tx.Create(&trade).Error; err != nil {
						logrus.Errorf("Failed to create trade: %v", err)
						continue
					}
				}

				if err := tx.Commit().Error; err != nil {
					logrus.Errorf("Failed to commit transaction: %v", err)
					continue
				}

				logrus.WithFields(logrus.Fields{
					"order_id": order.ID,
					"market":   market,
				}).Info("Stop order triggered and matched")
			}
		}
	}

	return nil
}

func (os *OrderService) GetTradesByMarket(ctx context.Context, market string, startTime, endTime string) ([]*orders.TradeQuery, error) {
	// Parse startTime and endTime, or default to last 12 hours
	var start, end time.Time
	var err error

	if startTime == "" || endTime == "" {
		// Default to last 12 hours
		end = time.Now().UTC()
		start = end.Add(-24 * time.Hour)
	} else {
		// Parse provided times
		start, err = time.Parse("2006-01-02 15:04:05", startTime)
		if err != nil {
			logrus.WithFields(logrus.Fields{
				"market":     market,
				"start_time": startTime,
				"error":      err,
			}).Error("Invalid start_time format, expected 'YYYY-MM-DD HH:MM:SS'")
			return nil, fmt.Errorf("invalid start_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err)
		}
		end, err = time.Parse("2006-01-02 15:04:05", endTime)
		if err != nil {
			logrus.WithFields(logrus.Fields{
				"market":   market,
				"end_time": endTime,
				"error":    err,
			}).Error("Invalid end_time format, expected 'YYYY-MM-DD HH:MM:SS'")
			return nil, fmt.Errorf("invalid end_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err)
		}

		// Ensure end time is after start time
		if end.Before(start) || end.Equal(start) {
			logrus.WithFields(logrus.Fields{
				"market":     market,
				"start_time": startTime,
				"end_time":   endTime,
			}).Error("end_time must be after start_time")
			return nil, fmt.Errorf("end_time must be after start_time")
		}
	}

	var trades []models.Trade
	err = os.db.WithContext(ctx).Debug().
		Preload("Order", func(db *gorm.DB) *gorm.DB {
			return db.Unscoped() // Include soft-deleted orders
		}).
		Preload("MatchedOrder", func(db *gorm.DB) *gorm.DB {
			return db.Unscoped() // Include soft-deleted matched orders
		}).
		Joins("JOIN orders ON orders.id = trades.order_id").
		Where("orders.market = ?", market).
		Where("trades.created_at BETWEEN ? AND ?", start, end).
		Order("trades.created_at DESC").
		Find(&trades).Error
	if err != nil {
		logrus.WithFields(logrus.Fields{
			"market":     market,
			"start_time": start.Format(time.RFC3339),
			"end_time":   end.Format(time.RFC3339),
			"error":      err,
		}).Error("Failed to retrieve trades for market")
		return nil, err
	}

	tradesDataJSON, err := json.MarshalIndent(trades, "", "  ")
	if err != nil {
		fmt.Printf("Failed to marshal orderData to JSON: %v\n", err)
		// return nil, ni, err
	}
	fmt.Println("tradesDataJSON:", string(tradesDataJSON))

	// Convert models.Trade to orders.TradeQuery for compatibility with your service layer
	pbTrades := make([]*orders.TradeQuery, len(trades))
	for i, trade := range trades {
		pbTrades[i] = &orders.TradeQuery{
			Id:             trade.ID,
			OrderId:        trade.OrderID,
			MatchedOrderId: trade.MatchedOrderID,
			Price:          trade.Price,
			ExecutedOrder:  trade.ExecutedOrderPrice,
			Size:           trade.Size,
			Timestamp:      trade.TradeTimeStamp.Format(time.RFC3339),
			Order: &orders.Order{
				Id:           trade.Order.ID,
				UserId:       trade.Order.UserID,
				Market:       trade.Order.Market,
				OrderType:    convertModelOrderTypeToPB(trade.Order.Type),
				Bid:          trade.Order.Bid,
				Size:         trade.Order.Size,
				Price:        trade.Order.Price,
				Timestamp:    strconv.FormatInt(trade.Order.Timestamp, 10),
				OriginalSize: trade.Order.OriginalSize,
				Status:       trade.Order.Status,
			},
			MatchedOrder: &orders.Order{
				Id:           trade.MatchedOrder.ID,
				UserId:       trade.MatchedOrder.UserID,
				Market:       trade.MatchedOrder.Market,
				OrderType:    convertModelOrderTypeToPB(trade.MatchedOrder.Type),
				Bid:          trade.MatchedOrder.Bid,
				Size:         trade.MatchedOrder.Size,
				Price:        trade.MatchedOrder.Price,
				Timestamp:    strconv.FormatInt(trade.MatchedOrder.Timestamp, 10),
				OriginalSize: trade.MatchedOrder.OriginalSize,
				Status:       trade.MatchedOrder.Status,
			},
		}
	}

	// Log the number of trades retrieved
	logrus.WithFields(logrus.Fields{
		"market":      market,
		"trade_count": len(trades),
		"start_time":  start.Format(time.RFC3339),
		"end_time":    end.Format(time.RFC3339),
	}).Info("Successfully retrieved trades for market")

	// Optional: Log trades as JSON for debugging
	if len(trades) > 0 {
		tradesJSON, err := json.MarshalIndent(pbTrades, "", "  ")
		if err != nil {
			logrus.WithFields(logrus.Fields{
				"market": market,
				"error":  err,
			}).Warn("Failed to marshal trades to JSON for logging")
		} else {
			logrus.Debugf("Trades for market %s: %s", market, string(tradesJSON))
		}
	}

	return pbTrades, nil
}

// func (os *OrderService) getCandlesticks(ctx context.Context, market string, interval, startTime, endTime int64) (*orders.CandlestickResponse, error) {
// 	var trades []models.Trade

// 	// Fetch trades for the market within the time range
// 	if err := os.db.WithContext(ctx).
// 		Where("order_id IN (SELECT id FROM orders WHERE market = ?)", market).
// 		Where("timestamp BETWEEN ? AND ?", startTime, endTime).
// 		Order("timestamp ASC").
// 		Preload("Order").Preload("MatchedOrder").
// 		Find(&trades).Error; err != nil {
// 		return nil, err
// 	}

// 	if len(trades) == 0 {
// 		return &orders.CandlestickResponse{
// 			Candlesticks: []*orders.Candlestick{},
// 			Ma9:          []*orders.MovingAverage{},
// 			Ma200:        []*orders.MovingAverage{},
// 			Stats:        &orders.PriceStats{},
// 		}, nil
// 	}

// 	// Aggregate trades into candlesticks (assumed to return []models.Candlestick)
// 	candlesticks := aggregateToCandlesticks(trades, interval)

// 	// Convert models.Candlestick to orders.Candlestick
// 	pbCandlesticks := make([]*orders.Candlestick, len(candlesticks))
// 	for i, c := range candlesticks {
// 		pbCandlesticks[i] = &orders.Candlestick{
// 			Timestamp: c.Timestamp,
// 			Open:      c.Open,
// 			High:      c.High,
// 			Low:       c.Low,
// 			Close:     c.Close,
// 		}
// 	}

// 	// Calculate moving averages (assumed to return []models.MovingAverage)
// 	ma9 := calculateMovingAverage(candlesticks, 9)
// 	ma200 := calculateMovingAverage(candlesticks, 200)

// 	// Convert models.MovingAverage to orders.MovingAverage
// 	pbMa9 := make([]*orders.MovingAverage, len(ma9))
// 	for i, ma := range ma9 {
// 		pbMa9[i] = &orders.MovingAverage{
// 			Timestamp: ma.Timestamp,
// 			Value:     ma.Value,
// 		}
// 	}
// 	pbMa200 := make([]*orders.MovingAverage, len(ma200))
// 	for i, ma := range ma200 {
// 		pbMa200[i] = &orders.MovingAverage{
// 			Timestamp: ma.Timestamp,
// 			Value:     ma.Value,
// 		}
// 	}

// 	// Calculate price stats (assumed to return models.PriceStats)
// 	stats := calculatePriceStats(candlesticks)

// 	// Convert models.PriceStats to orders.PriceStats
// 	pbStats := &orders.PriceStats{
// 		Open:      stats.Open,
// 		High:      stats.High,
// 		Low:       stats.Low,
// 		Close:     stats.Close,
// 		Change:    stats.Change,
// 		Amplitude: stats.Amplitude,
// 	}

// 	return &orders.CandlestickResponse{
// 		Candlesticks: pbCandlesticks,
// 		Ma9:          pbMa9,
// 		Ma200:        pbMa200,
// 		Stats:        pbStats,
// 	}, nil
// }

// func (os *OrderService) GetCandlesticks(ctx context.Context, market string, interval int64, startTime, endTime string) (*orders.CandlestickResponse, error) {
// 	// Parse the input date strings
// 	start, err := time.Parse("2006-01-02 15:04:05", startTime)
// 	if err != nil {
// 		return nil, fmt.Errorf("invalid start_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err)
// 	}
// 	end, err := time.Parse("2006-01-02 15:04:05", endTime)
// 	if err != nil {
// 		return nil, fmt.Errorf("invalid end_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err)
// 	}

// 	// Ensure end time is after start time
// 	if end.Before(start) || end.Equal(start) {
// 		return nil, fmt.Errorf("end_time must be after start_time")
// 	}

// 	var trades []models.Trade

// 	// Fetch trades for the market within the time range
// 	if err := os.db.WithContext(ctx).
// 		Where("order_id IN (SELECT id FROM orders WHERE market = ?)", market).
// 		Where("timestamp BETWEEN ? AND ?", startTime, endTime).
// 		Order("timestamp ASC").
// 		Preload("Order").Preload("MatchedOrder").
// 		Find(&trades).Error; err != nil {
// 		return nil, err
// 	}

// 	if len(trades) == 0 {
// 		return &orders.CandlestickResponse{
// 			Candlesticks: []*orders.Candlestick{},
// 			Ma9:          []*orders.MovingAverage{},
// 			Ma200:        []*orders.MovingAverage{},
// 			Stats:        &orders.PriceStats{},
// 		}, nil
// 	}

// 	// Aggregate trades into candlesticks (assumed to return []models.Candlestick)
// 	candlesticks := aggregateToCandlesticks(trades, interval)

// 	// Convert models.Candlestick to orders.Candlestick
// 	pbCandlesticks := make([]*orders.Candlestick, len(candlesticks))
// 	for i, c := range candlesticks {
// 		pbCandlesticks[i] = &orders.Candlestick{
// 			Timestamp: c.Timestamp,
// 			Open:      c.Open,
// 			High:      c.High,
// 			Low:       c.Low,
// 			Close:     c.Close,
// 		}
// 	}

// 	// Calculate moving averages (assumed to return []models.MovingAverage)
// 	ma9 := calculateMovingAverage(candlesticks, 9)
// 	ma200 := calculateMovingAverage(candlesticks, 200)

// 	// Convert models.MovingAverage to orders.MovingAverage
// 	pbMa9 := make([]*orders.MovingAverage, len(ma9))
// 	for i, ma := range ma9 {
// 		pbMa9[i] = &orders.MovingAverage{
// 			Timestamp: ma.Timestamp,
// 			Value:     ma.Value,
// 		}
// 	}
// 	pbMa200 := make([]*orders.MovingAverage, len(ma200))
// 	for i, ma := range ma200 {
// 		pbMa200[i] = &orders.MovingAverage{
// 			Timestamp: ma.Timestamp,
// 			Value:     ma.Value,
// 		}
// 	}

// 	// Calculate price stats (assumed to return models.PriceStats)
// 	stats := calculatePriceStats(candlesticks)

// 	// Convert models.PriceStats to orders.PriceStats
// 	pbStats := &orders.PriceStats{
// 		Open:      stats.Open,
// 		High:      stats.High,
// 		Low:       stats.Low,
// 		Close:     stats.Close,
// 		Change:    stats.Change,
// 		Amplitude: stats.Amplitude,
// 	}

// 	return &orders.CandlestickResponse{
// 		Candlesticks: pbCandlesticks,
// 		Ma9:          pbMa9,
// 		Ma200:        pbMa200,
// 		Stats:        pbStats,
// 	}, nil
// }

// aggregateToCandlesticks converts trades into OHLC candlesticks
// func aggregateToCandlesticks(trades []models.Trade, interval int64) []Candlestick {
// 	candlesticks := []Candlestick{}
// 	if len(trades) == 0 {
// 		return candlesticks
// 	}

// 	// Convert interval from seconds to nanoseconds
// 	intervalNano := interval * 1_000_000_000

// 	// Align the first timestamp to the nearest interval
// 	firstTimestamp := trades[0].Timestamp
// 	firstInterval := (firstTimestamp / intervalNano) * intervalNano
// 	currentInterval := firstInterval

// 	var ohlc Candlestick
// 	var firstTradeInInterval = true

// 	for _, trade := range trades {
// 		// Align the trade's timestamp to the nearest interval
// 		tradeInterval := trade.TradeTimeStamp.Truncate(intervalDuration)

// 		// If the trade belongs to a new interval, finalize the current candlestick and start a new one
// 		if tradeInterval.After(currentInterval) {
// 			if !ohlc.Timestamp.IsZero() {
// 				candlesticks = append(candlesticks, ohlc)
// 			}
// 			// Move to the next interval
// 			currentInterval = tradeInterval
// 			firstTradeInInterval = true
// 		}

// 		price := trade.Price
// 		if firstTradeInInterval {
// 			ohlc = Candlestick{
// 				Timestamp: currentInterval,
// 				Open:      price,
// 				High:      price,
// 				Low:       price,
// 				Close:     price,
// 			}
// 			firstTradeInInterval = false
// 		} else {
// 			ohlc.High = max(ohlc.High, price)
// 			ohlc.Low = min(ohlc.Low, price)
// 			ohlc.Close = price
// 		}
// 	}

// 	// Append the last candlestick
// 	if !ohlc.Timestamp.IsZero() {
// 		candlesticks = append(candlesticks, ohlc)
// 	}

// 	return candlesticks
// }
