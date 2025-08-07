package scheduler

import (
	"context"
	"xchange-order-book/services"

	"github.com/robfig/cron/v3"
	"github.com/sirupsen/logrus"
)

type Scheduler struct {
	cron         *cron.Cron
	orderService *services.OrderService
	ctx          context.Context
}

func NewScheduler(ctx context.Context, orderService *services.OrderService) *Scheduler {
	return &Scheduler{
		cron:         cron.New(),
		orderService: orderService,
		ctx:          ctx,
	}
}

func (s *Scheduler) Start() {
	_, err := s.cron.AddFunc("* * * * *", func() {
		logrus.Debug("Running Monitor And Trigger")
		if err := s.orderService.MonitorAndTriggerStopOrders(s.ctx); err != nil {
			logrus.WithError(err).Error("Failed to Monitor and trigger stop order")
		} else {
			logrus.Debug("Successfully monitored and triggered stop order")
		}
	})

	if err != nil {
		logrus.WithError(err).Fatal("Failed to schedule Monitor And Trigger Stop Order")
	}
	logrus.Info("Starting Scheduler")
	s.cron.Start()
}

func (s *Scheduler) Close() {
	logrus.Info("Stopping Scheduler")
	s.cron.Stop()
}
