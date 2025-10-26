# Glen Backend Makefile

# Variables
BINARY_NAME=glen-api
GO_FILES=$(shell find . -name '*.go' -not -path "./vendor/*")
DOCKER_COMPOSE=docker-compose
PROTO_FILES=$(shell find proto -name '*.proto')

# Build the application
.PHONY: build
build:
	go build -o bin/$(BINARY_NAME) ./cmd/api

# Run the application
.PHONY: run
run:
	go run ./cmd/api

# Run tests
.PHONY: test
test:
	go test -v ./...

# Run tests with coverage
.PHONY: test-coverage
test-coverage:
	go test -v -coverprofile=coverage.out ./...
	go tool cover -html=coverage.out -o coverage.html

# Lint the code
.PHONY: lint
lint:
	golangci-lint run

# Format code
.PHONY: fmt
fmt:
	go fmt ./...

# Install dependencies
.PHONY: deps
deps:
	go mod download
	go mod tidy

# Generate protobuf code
.PHONY: proto
proto:
	@echo "Generating protobuf code..."
	@for proto in $(PROTO_FILES); do \
		protoc -I. -I./proto \
			--go_out=. --go_opt=paths=source_relative \
			--go-grpc_out=. --go-grpc_opt=paths=source_relative \
			--grpc-gateway_out=. --grpc-gateway_opt=paths=source_relative \
			$$proto; \
	done

# Database commands
.PHONY: db-up
db-up:
	cd .. && $(DOCKER_COMPOSE) up -d postgres

.PHONY: db-down
db-down:
	cd .. && $(DOCKER_COMPOSE) down

.PHONY: db-migrate-up
db-migrate-up:
	# TODO: Add migration tool (e.g., golang-migrate)
	# For now, manually apply migrations:
	# docker exec -i glen_postgres psql -U glen_user -d glen < migrations/001_init.sql
	@echo "To apply migrations manually: make db-up && docker exec -i glen_postgres psql -U glen_user -d glen < migrations/001_init.sql"

.PHONY: db-migrate-down
db-migrate-down:
	# TODO: Add migration rollback command when migration tool is set up
	@echo "Migration rollback not yet configured"

# Clean build artifacts
.PHONY: clean
clean:
	rm -rf bin/
	rm -f coverage.out coverage.html

# Development setup
.PHONY: dev-setup
dev-setup: deps db-up proto
	@echo "Development environment setup complete"
	@echo "Don't forget to copy .env.example to .env and update values"

# Help command
.PHONY: help
help:
	@echo "Available commands:"
	@echo "  make build         - Build the application"
	@echo "  make run           - Run the application"
	@echo "  make test          - Run tests"
	@echo "  make test-coverage - Run tests with coverage report"
	@echo "  make lint          - Run linter"
	@echo "  make fmt           - Format code"
	@echo "  make deps          - Download and tidy dependencies"
	@echo "  make proto         - Generate protobuf code"
	@echo "  make db-up         - Start PostgreSQL database"
	@echo "  make db-down       - Stop PostgreSQL database"
	@echo "  make clean         - Clean build artifacts"
	@echo "  make dev-setup     - Setup development environment"
	@echo "  make help          - Show this help message"

# Default command
.DEFAULT_GOAL := help
