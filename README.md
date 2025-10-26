# Glen - Property Management Platform

Glen is a modern property management platform designed to streamline the rental process for landlords (hosts) and tenants (guests).

## Project Structure

```
glen/
├── backend/           # Go backend API
│   ├── cmd/api/      # Main application entry point
│   ├── internal/     # Private application code
│   ├── configs/      # Configuration files
│   └── docs/         # Technical documentation
├── frontend/         # React Native mobile app (coming soon)
└── docker-compose.yml # Local development environment
```

## Getting Started

### Prerequisites

- Go 1.21+ installed
- Docker and Docker Compose
- PostgreSQL (via Docker)

### Backend Setup

1. Clone the repository:

   ```bash
   git clone https://github.com/yourusername/glen.git
   cd glen
   ```

2. Start the database:

   ```bash
   docker-compose up -d postgres
   ```

3. Set up environment variables:

   ```bash
   # Create a .env file in the backend directory
   cp backend/.env.example backend/.env
   # Update the values as needed
   ```

4. Run the backend:
   ```bash
   cd backend
   make run
   ```

The API will be available at:

- **REST API**: `http://localhost:8080` (recommended for frontend)
- **gRPC API**: `localhost:50051` (for direct gRPC clients)

### Available Make Commands

Run `make help` in the backend directory to see all available commands:

- `make build` - Build the application
- `make run` - Run the application
- `make test` - Run tests
- `make db-up` - Start PostgreSQL database
- `make db-down` - Stop PostgreSQL database

## MVP Features (8-Week Timeline)

### Month 1: Backend Foundation & Core Host Features

- User authentication (registration/login)
- Property listings management
- Application submission system

### Month 2: Guest Features, Payments & Deployment

- Guest application tracking
- Lease management
- Payment integration
- In-app messaging
- Deployment to production

## Tech Stack

- **Backend**: Go, PostgreSQL, gRPC + REST API (via gRPC-Gateway)
- **Frontend**: React Native (coming soon)
- **Infrastructure**: Docker, Cloud deployment (TBD)

## Documentation

### Project Documentation

- [Product Requirements Document](docs/GLEN%20PRD.md)
- [MVP Specification](docs/MVP%20Spec.md)
- [Roadmap](docs/Glen%20Roadmap.md)

### Technical Documentation

- [Backend Data Model TDD](backend/docs/Backend%20Data%20Model%20TDD.md)
- [Authentication API](backend/docs/Authentication%20API.md)

## License

This project is proprietary software. All rights reserved.
