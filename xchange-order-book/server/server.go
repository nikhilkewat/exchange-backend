package server

import (
	"context"
	"fmt"
	"log"
	"net"
	"strconv"
	"strings"

	// "strings"
	"time"

	"xchange-order-book/models"
	pb "xchange-order-book/shared/orders"

	"xchange-order-book/database"
	"xchange-order-book/services"

	"github.com/sirupsen/logrus"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type OrderServer struct {
	pb.UnimplementedOrderServiceServer
	orderService *services.OrderService
}

func NewOrderServer() *OrderServer {
	db := database.GetDB()                       // Assuming database package provides a GetDB function
	orderService := services.NewOrderService(db) // Assuming services package has this constructor
	return &OrderServer{
		orderService: orderService,
	}
}

// PlaceOrder handles the PlaceOrder gRPC request.
func (s *OrderServer) PlaceOrder(ctx context.Context, req *pb.PlaceOrderRequest) (*pb.PlaceOrderResponse, error) {
	if req.UserId == "" || req.Market == "" || req.Size <= 0 || (req.Type == pb.OrderType_LIMIT && req.Price <= 0) {
		return nil, status.Error(codes.InvalidArgument, "invalid request parameters")
	}

	orderID, err := s.orderService.PlaceOrder(ctx, req.UserId, req.Market, req.Type, req.Bid, req.Size, req.Price, req.StopPrice)

	if err != nil {
		log.Printf("Failed to place order: %v", err)
		return nil, status.Error(codes.Internal, "failed to place order")
	}

	return &pb.PlaceOrderResponse{OrderId: orderID}, nil
}

func (s *OrderServer) GetMarketLastTrade(ctx context.Context, req *pb.Market) (*pb.OrderDetails, error) {

	order, err := s.orderService.GetMarketLastTrade(ctx, req.Market)

	if err != nil {
		log.Printf("Failed to get Last Market Trade %v", err)
		return nil, nil
	}

	return &pb.OrderDetails{
		Id:             order.ID,
		UserId:         order.UserID,
		OriginalSize:   order.OriginalSize,
		Market:         order.Market,
		OrderType:      convertModelOrderTypeToString(order.Type),
		StopPrice:      float32(order.StopPrice),
		Bid:            order.Bid,
		Size:           order.Size,
		Price:          float32(order.Price),
		Timestamp:      strconv.FormatInt(order.Timestamp, 10),
		Status:         order.Status,
		OrderTimestamp: order.OrderTimeStamp.Format(time.RFC3339),
	}, nil
}

func convertModelOrderTypeToString(modelType models.OrderType) string {
	switch modelType {
	case models.LimitOrder:
		return "LIMIT"
	case models.MarketOrder:
		return "MARKET"
	case models.StopMarketOrder:
		return "STOP_MARKET"
	case models.StopLimitOrder:
		return "STOP_LIMIT"
	default:
		return "UNKNOWN" // Or handle invalid types as needed
	}
}

func (s *OrderServer) GetOrderDetails(ctx context.Context, req *pb.OrderId) (*pb.OrderDetails, error) {
	if req.OrderId == "" {
		return nil, status.Error(codes.InvalidArgument, "invalid order ID")
	}

	order, err := s.orderService.GetOrderByID(ctx, req.OrderId)
	if err != nil {
		log.Printf("Failed to get order details: %v", err)
		if strings.Contains(err.Error(), "not found") {
			return nil, status.Error(codes.NotFound, "order not found")
		}
		return nil, status.Error(codes.Internal, "failed to get order details")
	}

	return &pb.OrderDetails{
		Id:             order.ID,
		UserId:         order.UserID,
		OriginalSize:   order.OriginalSize,
		Market:         order.Market,
		OrderType:      convertModelOrderTypeToString(order.Type),
		StopPrice:      float32(order.StopPrice),
		Bid:            order.Bid,
		Size:           order.Size,
		Price:          float32(order.Price),
		Timestamp:      strconv.FormatInt(order.Timestamp, 10),
		Status:         order.Status,
		OrderTimestamp: order.OrderTimeStamp.Format(time.RFC3339),
	}, nil
}

// GetOrders retrieves a user's orders.
func (s *OrderServer) GetOrders(ctx context.Context, req *pb.GetOrdersRequest) (*pb.GetOrdersResponse, error) {
	if req.UserId == "" {
		return nil, status.Error(codes.InvalidArgument, "invalid user ID")
	}

	asks, bids, matchedOrders, err := s.orderService.GetOrders(ctx, req.UserId, req.Market)
	if err != nil {
		log.Printf("Failed to get orders: %v", err)
		return nil, status.Error(codes.Internal, "failed to get orders")
	}

	return &pb.GetOrdersResponse{
		Asks:         asks,
		Bids:         bids,
		MatchedOrder: matchedOrders,
	}, nil
}

// GetOrderBook retrieves the order book for a market.
func (s *OrderServer) GetOrderBook(ctx context.Context, req *pb.GetOrderBookRequest) (*pb.OrderBookData, error) {
	if req.Market == "" {
		return nil, status.Error(codes.InvalidArgument, "market is required")
	}

	orderBook, err := s.orderService.GetOrderBook(ctx, req.Market, req.OrderType)
	if err != nil {
		log.Printf("Failed to get order book: %v", err)
		return nil, status.Error(codes.Internal, "failed to get order book")
	}

	return orderBook, nil
}

// CancelOrder cancels an order.
func (s *OrderServer) CancelOrder(ctx context.Context, req *pb.CancelOrderRequest) (*pb.CancelOrderResponse, error) {
	fmt.Println("CONTROLLER USER ID", req.OrderId)
	if req.OrderId == "" {
		return nil, status.Error(codes.InvalidArgument, "invalid order ID")
	}

	err := s.orderService.CancelOrder(ctx, req.OrderId)
	if err != nil {
		log.Printf("Failed to cancel order: %v", err)
		return nil, status.Error(codes.Internal, "failed to cancel order")
	}

	return &pb.CancelOrderResponse{Message: "order cancelled"}, nil
}

// GetBestBid retrieves the best bid for a market.
func (s *OrderServer) GetBestBid(ctx context.Context, req *pb.GetBestBidRequest) (*pb.Order, error) {
	if req.Market == "" {
		return nil, status.Error(codes.InvalidArgument, "market is required")
	}

	bid, err := s.orderService.GetBestBid(ctx, req.Market)
	if err != nil {
		log.Printf("Failed to get best bid: %v", err)
		return nil, status.Error(codes.Internal, "failed to get best bid")
	}

	return bid, nil
}

// GetBestAsk retrieves the best ask for a market.
func (s *OrderServer) GetBestAsk(ctx context.Context, req *pb.GetBestAskRequest) (*pb.Order, error) {
	if req.Market == "" {
		return nil, status.Error(codes.InvalidArgument, "market is required")
	}

	ask, err := s.orderService.GetBestAsk(ctx, req.Market)
	if err != nil {
		log.Printf("Failed to get best ask: %v", err)
		return nil, status.Error(codes.Internal, "failed to get best ask")
	}

	return ask, nil
}

func (s *OrderServer) GetTradesByMarket(ctx context.Context, req *pb.GetTradesByMarketParams) (*pb.GetTradesByMarketResponse, error) {
	// Validate market parameter
	if req.Market == "" {
		logrus.Error("Market is required")
		return nil, status.Error(codes.InvalidArgument, "market is required")
	}

	// Validate start_time and end_time if provided
	if req.StartTime != "" && req.EndTime != "" {
		start, err := time.Parse("2006-01-02 15:04:05", req.StartTime)
		if err != nil {
			logrus.WithFields(logrus.Fields{
				"market":     req.Market,
				"start_time": req.StartTime,
				"error":      err,
			}).Error("Invalid start_time format")
			return nil, status.Error(codes.InvalidArgument, fmt.Sprintf("invalid start_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err))
		}
		end, err := time.Parse("2006-01-02 15:04:05", req.EndTime)
		if err != nil {
			logrus.WithFields(logrus.Fields{
				"market":   req.Market,
				"end_time": req.EndTime,
				"error":    err,
			}).Error("Invalid end_time format")
			return nil, status.Error(codes.InvalidArgument, fmt.Sprintf("invalid end_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err))
		}
		if end.Before(start) || end.Equal(start) {
			logrus.WithFields(logrus.Fields{
				"market":     req.Market,
				"start_time": req.StartTime,
				"end_time":   req.EndTime,
			}).Error("end_time must be after start_time")
			return nil, status.Error(codes.InvalidArgument, "end_time must be after start_time")
		}
	} else if req.StartTime != "" || req.EndTime != "" {
		logrus.WithFields(logrus.Fields{
			"market":     req.Market,
			"start_time": req.StartTime,
			"end_time":   req.EndTime,
		}).Error("Both start_time and end_time must be provided or neither")
		return nil, status.Error(codes.InvalidArgument, "both start_time and end_time must be provided or neither")
	}

	trades, err := s.orderService.GetTradesByMarket(ctx, req.Market, req.StartTime, req.EndTime)
	if err != nil {
		logrus.WithFields(logrus.Fields{
			"market":     req.Market,
			"start_time": req.StartTime,
			"end_time":   req.EndTime,
			"error":      err,
		}).Error("Failed to get trades by market")
		return nil, status.Error(codes.Internal, "failed to get trades by market")
	}

	return &pb.GetTradesByMarketResponse{
		Trades: trades,
	}, nil
}

// GetCandlesticks retrieves candlestick data for a market.
func (s *OrderServer) GetCandlesticks(ctx context.Context, req *pb.GetCandlesticksRequest) (*pb.CandlestickResponse, error) {
	// Validate request parameters
	if req.Market == "" || req.Interval <= 0 || req.StartTime == "" || req.EndTime == "" {
		return nil, status.Error(codes.InvalidArgument, "invalid request parameters: market, interval, start_time, and end_time must be non-empty")
	}

	// Optionally, validate date format
	start, err := time.Parse("2006-01-02 15:04:05", req.StartTime)
	if err != nil {
		return nil, status.Error(codes.InvalidArgument, fmt.Sprintf("invalid start_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err))
	}
	end, err := time.Parse("2006-01-02 15:04:05", req.EndTime)
	if err != nil {
		return nil, status.Error(codes.InvalidArgument, fmt.Sprintf("invalid end_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err))
	}
	if end.Before(start) || end.Equal(start) {
		return nil, status.Error(codes.InvalidArgument, "end_time must be after start_time")
	}

	// Call the OrderService GetCandlesticks with string parameters
	response, err := s.orderService.GetCandlesticks(ctx, req.Market, req.Interval, req.StartTime, req.EndTime)
	if err != nil {
		logrus.WithFields(logrus.Fields{
			"market":     req.Market,
			"interval":   req.Interval,
			"start_time": req.StartTime,
			"end_time":   req.EndTime,
			"error":      err,
		}).Error("Failed to get candlesticks")
		return nil, status.Error(codes.Internal, "failed to get candlesticks")
	}

	return response, nil
}

func (s *OrderServer) OldGetCandlesticks(ctx context.Context, req *pb.GetCandlesticksRequest) (*pb.CandlestickResponse, error) {
	// Validate request parameters
	if req.Market == "" || req.Interval <= 0 || req.StartTime == "" || req.EndTime == "" {
		return nil, status.Error(codes.InvalidArgument, "invalid request parameters: market, interval, start_time, and end_time must be non-empty")
	}

	// Optionally, validate date format
	start, err := time.Parse("2006-01-02 15:04:05", req.StartTime)
	if err != nil {
		return nil, status.Error(codes.InvalidArgument, fmt.Sprintf("invalid start_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err))
	}
	end, err := time.Parse("2006-01-02 15:04:05", req.EndTime)
	if err != nil {
		return nil, status.Error(codes.InvalidArgument, fmt.Sprintf("invalid end_time format, expected 'YYYY-MM-DD HH:MM:SS': %v", err))
	}
	if end.Before(start) || end.Equal(start) {
		return nil, status.Error(codes.InvalidArgument, "end_time must be after start_time")
	}

	// Call the OrderService GetCandlesticks with string parameters
	response, err := s.orderService.OldGetCandlesticks(ctx, req.Market, req.Interval, req.StartTime, req.EndTime)
	if err != nil {
		logrus.WithFields(logrus.Fields{
			"market":     req.Market,
			"interval":   req.Interval,
			"start_time": req.StartTime,
			"end_time":   req.EndTime,
			"error":      err,
		}).Error("Failed to get candlesticks")
		return nil, status.Error(codes.Internal, "failed to get candlesticks")
	}

	return response, nil
}

// StartGRPCServer starts the gRPC server.
func StartGRPCServer(port string) error {
	lis, err := net.Listen("tcp", fmt.Sprintf(":%s", port))
	if err != nil {
		return fmt.Errorf("failed to listen: %v", err)
	}

	grpcServer := grpc.NewServer(
		grpc.UnaryInterceptor(loggingInterceptor),
	)

	pb.RegisterOrderServiceServer(grpcServer, NewOrderServer())

	log.Printf("gRPC server starting on port %s", port)
	if err := grpcServer.Serve(lis); err != nil {
		return fmt.Errorf("failed to serve: %v", err)
	}

	return nil
}

// loggingInterceptor logs gRPC requests and responses.
func loggingInterceptor(
	ctx context.Context,
	req interface{},
	info *grpc.UnaryServerInfo,
	handler grpc.UnaryHandler,
) (interface{}, error) {
	log.Printf("gRPC method: %s, request: %+v", info.FullMethod, req)
	resp, err := handler(ctx, req)
	if err != nil {
		log.Printf("gRPC method: %s, error: %v", info.FullMethod, err)
	} else {
		log.Printf("gRPC method: %s, response: %+v", info.FullMethod, resp)
	}
	return resp, err
}
