package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"xchange-order-book/config"
	"xchange-order-book/database"
	"xchange-order-book/scheduler"
	"xchange-order-book/server"
	"xchange-order-book/services"
)

func main() {
	// Load configuration
	if err := config.LoadConfig(); err != nil {
		log.Fatal("Failed to load config:", err)
	}

	// Initialize database
	database.InitDB()

	db := database.GetDB()

	// Create a context that can be cancelled
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	orderService := services.NewOrderService(db)

	sched := scheduler.NewScheduler(ctx, orderService)
	sched.Start()
	defer sched.Close()

	// Start gRPC server in a goroutine
	grpcPort := "5004"
	go func() {
		if err := server.StartGRPCServer(grpcPort); err != nil {
			log.Fatal("Failed to start gRPC server:", err)
		}
	}()

	// Handle graceful shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down server...")
	// server.StopGRPCServer()

	// Create a deadline to wait for
	const shutdownTimeout = 5 * time.Second
	_, cancel = context.WithTimeout(ctx, shutdownTimeout)
	defer cancel()

	log.Println("Server gracefully stopped")
}
