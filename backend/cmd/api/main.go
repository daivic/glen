package main

import (
	"context"
	"fmt"
	"log"
	"net"
	"os"
	"os/signal"
	"sync"
	"syscall"

	"google.golang.org/grpc"
	"google.golang.org/grpc/reflection"

	"github.com/daivic/glen/backend/internal/auth"
	"github.com/daivic/glen/backend/internal/database"
	"github.com/daivic/glen/backend/internal/middleware"
	"github.com/daivic/glen/backend/internal/services"
	authPb "github.com/daivic/glen/backend/proto/auth"
	propertyPb "github.com/daivic/glen/backend/proto/property"
)

func main() {
	// Database configuration
	dbConfig := database.Config{
		Host:     getEnv("DB_HOST", "localhost"),
		Port:     getEnv("DB_PORT", "5432"),
		User:     getEnv("DB_USER", "glen_user"),
		Password: getEnv("DB_PASSWORD", "glen_password"),
		DBName:   getEnv("DB_NAME", "glen"),
		SSLMode:  getEnv("DB_SSLMODE", "disable"),
	}

	// Connect to database
	db, err := database.NewConnection(dbConfig)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer db.Close()

	log.Printf("Database connected to %s:%s", dbConfig.Host, dbConfig.Port)

	// Create a context that will be cancelled on interrupt
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// Handle shutdown gracefully
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)

	go func() {
		<-sigChan
		log.Println("Shutting down servers...")
		cancel()
	}()

	var wg sync.WaitGroup

	// Start gRPC server
	wg.Add(1)
	go func() {
		defer wg.Done()
		if err := startGRPCServer(ctx, db); err != nil {
			log.Printf("gRPC server error: %v", err)
		}
	}()

	// Wait for servers to finish
	wg.Wait()
	log.Println("All servers stopped")
}

func startGRPCServer(ctx context.Context, db *database.DB) error {
	grpcPort := getEnv("GRPC_PORT", "50051")

	lis, err := net.Listen("tcp", fmt.Sprintf(":%s", grpcPort))
	if err != nil {
		return fmt.Errorf("failed to listen on port %s: %w", grpcPort, err)
	}

	// Create token manager for auth
	tokenManager := auth.NewTokenManager()

	// Create gRPC server with auth interceptor
	grpcServer := grpc.NewServer(
		grpc.UnaryInterceptor(middleware.AuthInterceptor(tokenManager)),
	)

	// Register auth service
	authService := services.NewAuthService(db)
	authPb.RegisterAuthServiceServer(grpcServer, authService)

	// Register property service
	propertyService := services.NewPropertyService(db)
	propertyPb.RegisterPropertyServiceServer(grpcServer, propertyService)

	// Register reflection
	reflection.Register(grpcServer)

	log.Printf("gRPC server starting on port %s", grpcPort)

	// Start server in a goroutine
	errChan := make(chan error, 1)
	go func() {
		if err := grpcServer.Serve(lis); err != nil {
			errChan <- err
		}
	}()

	// Wait for context cancellation or error
	select {
	case <-ctx.Done():
		log.Println("Stopping gRPC server...")
		grpcServer.GracefulStop()
		return nil
	case err := <-errChan:
		return err
	}
}

func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
