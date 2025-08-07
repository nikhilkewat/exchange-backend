package models

import (
	"time"

	"gorm.io/gorm"
)

type OrderType string

func (o OrderType) String() {
	panic("unimplemented")
}

const (
	LimitOrder      OrderType = "LIMIT"
	MarketOrder     OrderType = "MARKET"
	StopMarketOrder OrderType = "STOP_MARKET"
	StopLimitOrder  OrderType = "STOP_LIMIT"
)

type PlaceOrderRequest struct {
	UserID    string    `json:"user_id"`
	Market    string    `json:"market"`
	Type      OrderType `json:"type"`
	Bid       bool      `json:"bid"`
	Size      float64   `json:"size"`
	Price     float64   `json:"price"`
	StopPrice float64   `json:"stopPrice"`
}

type Order struct {
	ID             string         `gorm:"primaryKey;type:uuid;default:uuid_generate_v4()" json:"id"`
	UserID         string         `gorm:"column:user_id" json:"user_id"`
	OriginalSize   float64        `gorm:"column:originalSize;default:0" json:"originalSize"`
	Market         string         `gorm:"column:market" json:"market"`
	Type           OrderType      `gorm:"column:order_type" json:"orderType"`
	StopPrice      float64        `gorm:"default:0" json:"stopPrice"`
	Bid            bool           `gorm:"column:bid" json:"bid"`
	Size           float64        `gorm:"column:size" json:"size"`
	Price          float64        `gorm:"column:price" json:"price"`
	Timestamp      int64          `gorm:"column:timestamp" json:"timestamp"`
	Status         string         `gorm:"default:'PENDING'" json:"status"`
	Volume         float64        `gorm:"column:volume;default:0" json:"volume"`
	OrderTimeStamp time.Time      `gorm:"column:order_timestamp;type:timestamp with time zone" json:"orderTimestamp"`
	CreatedAt      time.Time      `gorm:"column:created_at;autoCreateTime" json:"createdAt"`
	UpdatedAt      time.Time      `gorm:"column:updated_at;autoUpdateTime" json:"updatedAt"`
	DeletedAt      gorm.DeletedAt `gorm:"column:deleted_at;index" json:"deletedAt"`
}

type Trade struct {
	ID                 string         `gorm:"primaryKey;type:uuid;default:uuid_generate_v4()" json:"id"`
	OrderID            string         `gorm:"column:order_id" json:"order_id"`
	MatchedOrderID     string         `gorm:"column:matched_order_id" json:"matched_order_id"`
	Price              float64        `gorm:"column:price" json:"price"`
	Size               float64        `gorm:"column:size" json:"size"`
	ExecutedOrderPrice float64        `gorm:"column:executedOrderPrice;default:0" json:"executedOrder"`
	Total              float64        `gorm:"column:total;default:0" json:"total"`
	MakerId            string         `gorm:"column:makerId;default:\"f59197ab-a70c-4d06-99f2-665a09f7073f\"" json:"makerId"`
	TakerId            string         `gorm:"column:takerId;default:\"f59197ab-a70c-4d06-99f2-665a09f7073f\"" json:"takerId"`
	MakerSize          float64        `gorm:"column:makerSize;default:0" json:"makerSize"`
	MakerVolume        float64        `gorm:"column:makerVolume;default:0" json:"makerVolume"`
	TakerSize          float64        `gorm:"column:takerSize;default:0" json:"takerSize"`
	TakerVolume        float64        `gorm:"column:takerVolume;default:0" json:"takerVolume"`
	Timestamp          int64          `gorm:"column:timestamp" json:"timestamp"`
	MakerFee           float32        `gorm:"column:makerFee;default:0" json:"makerFee"`
	TakerFee           float32        `gorm:"column:takerFee;default:0" json:"takerFee"`
	TradeTimeStamp     time.Time      `gorm:"column:trade_timestamp;type:timestamp with time zone" json:"tradeTimestamp"`
	CreatedAt          time.Time      `gorm:"column:created_at;autoCreateTime" json:"createdAt"`
	UpdatedAt          time.Time      `gorm:"column:updated_at;autoUpdateTime" json:"updatedAt"`
	DeletedAt          gorm.DeletedAt `gorm:"column:deleted_at;index" json:"deletedAt"`
	MatchedOrder       Order          `gorm:"foreignKey:MatchedOrderID;references:ID" json:"matched_order"`
	Order              Order          `gorm:"foreignKey:OrderID;references:ID" json:"order"`
}

type Match struct {
	MatchedOrderID string  `json:"matched_order_id"`
	Price          float64 `json:"price"`
	Size           float64 `json:"size"`
	TakerId        string  `json:"takerId"`
}

type OrderbookData struct {
	TotalBidVolume float64  `json:"total_bid_volume"`
	TotalAskVolume float64  `json:"total_ask_volume"`
	Asks           []*Order `json:"asks"`
	Bids           []*Order `json:"bids"`
}

type GetOrdersResponse struct {
	Asks []Order `json:"asks"`
	Bids []Order `json:"bids"`
}

type Candlestick struct {
	Timestamp int64   `json:"timestamp"`
	Open      float64 `json:"open"`
	High      float64 `json:"high"`
	Low       float64 `json:"low"`
	Close     float64 `json:"close"`
}

type MovingAverage struct {
	Timestamp int64   `json:"timestamp"`
	Value     float64 `json:"value"`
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
