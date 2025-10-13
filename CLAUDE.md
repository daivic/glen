# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Glen is a property management platform designed to streamline the rental process for landlords (hosts) and tenants (guests). The platform provides functionality for property listing, tenant application, lease management, communication, and financial tracking.

## Architecture

This is a Go-based backend project with the following structure:

- `backend/` - Main Go application
  - `cmd/api/` - API server entry point 
  - `internal/` - Internal application code
    - `database/` - Database connection utilities
    - `handlers/` - HTTP request handlers
    - `models/` - Data models (User, Property entities)
  - `configs/` - Configuration files
  - `docs/` - Technical documentation

## Core Data Models

Based on the TDD, the main entities are:
- **User** - Represents both hosts (landlords) and guests (tenants)
- **Property** - Rental properties with types: Room, Home, Apartment
- **Application** - Tenant applications for properties
- **Lease** - Lease agreements between hosts and guests
- **Message** - Communications between hosts and guests
- **Payment** - Payment records and transactions

## Development Commands

### Go Backend Commands
```bash
# Build the application
go build ./cmd/api

# Run the application
go run ./cmd/api

# Run tests
go test ./...

# Install dependencies
go mod tidy

# Format code
go fmt ./...

# Static analysis (as per Cursor rules)
golangci-lint run --fix
```

## Development Standards

### Code Quality
- Use `golangci-lint run --fix` for linting (runs automatically on save/edit/gen)
- Follow conventional commit messages (e.g., 'feat:', 'fix:', 'docs:')
- Adhere to the CTO/Advisor principle: clarify and confirm plans before executing

### Database
- Uses PostgreSQL with standard `database/sql` package
- Connection via DSN format: `postgres://user:pass@host:5432/dbname?sslmode=disable`
- Database utilities in `internal/database/database.go`

### Project Context
- Refer to technical documentation in `backend/docs/` for detailed specifications
- MVP features focus on property listing, applications, basic communication, and lease management
- Core entities align with the Technical Design Document (TDD)