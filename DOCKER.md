# Docker Setup for Project Glen

## Overview

The Glen project uses Docker and Docker Compose to manage both the PostgreSQL database and the gRPC API server. This ensures consistent environments across development, testing, and production.

## Quick Start

### Prerequisites

- Docker
- Docker Compose

### Start All Services

```bash
docker-compose up
```

This will:

1. Start PostgreSQL database (port 5432)
2. Build and start the gRPC API (port 50051)
3. Initialize the database with migrations

### Stop All Services

```bash
docker-compose down
```

To also remove data volumes:

```bash
docker-compose down -v
```

## Services

### PostgreSQL (`postgres`)

- **Port**: 5432
- **Container**: glen_postgres
- **Image**: postgres:15-alpine
- **User**: glen_user
- **Password**: glen_password
- **Database**: glen
- **Health Check**: Every 30s

### gRPC API (`api`)

- **Port**: 50051
- **Container**: glen_api
- **Image**: Built from `backend/Dockerfile`
- **Health Check**: Every 10s

## Development Workflow

### Running Services in Background

```bash
docker-compose up -d
```

### View Logs

```bash
# All services
docker-compose logs

# API service only
docker-compose logs api

# PostgreSQL only
docker-compose logs postgres

# Follow logs in real-time
docker-compose logs -f
```

### Rebuilding After Code Changes

```bash
# Rebuild the API image
docker-compose build api

# Start with fresh build
docker-compose up --build api
```

## Testing gRPC Services

### List Available Services

```bash
grpcurl -plaintext localhost:50051 list
```

### Describe a Service

```bash
grpcurl -plaintext localhost:50051 describe auth.AuthService
```

### Interactive UI

```bash
grpcui -plaintext localhost:50051
```

## Networking

Both services are connected on a custom Docker network called `glen`. This allows:

- Services to communicate by service name (e.g., `postgres:5432`)
- Isolation from other Docker networks
- Predictable networking behavior

Inside the container, use:

- Database: `postgres:5432`
- gRPC API: `glen_api:50051`

From your Mac (localhost):

- Database: `localhost:5432`
- gRPC API: `localhost:50051`

## Environment Variables

The API service uses these environment variables (set in docker-compose.yml):

```
DB_HOST: postgres          # Internal Docker hostname
DB_PORT: 5432
DB_USER: glen_user
DB_PASSWORD: glen_password
DB_NAME: glen
DB_SSLMODE: disable
GRPC_PORT: 50051
```

To override these locally, create a `.env` file:

```bash
# .env
DB_HOST=postgres
GRPC_PORT=50051
```

## Common Issues

### Port Already in Use

```bash
# Kill local processes holding ports
lsof -i :5432 -t | xargs kill -9
lsof -i :50051 -t | xargs kill -9

# Then restart docker-compose
docker-compose up -d
```

### Database Connection Issues

```bash
# Check PostgreSQL is healthy
docker-compose logs postgres | grep "ready to accept"

# Verify network connectivity
docker-compose exec api ping postgres
```

### Container Won't Start

```bash
# Check build errors
docker-compose build --no-cache api

# View service logs
docker-compose logs api
```

## Performance Tips

1. **Rebuild only when needed**:

   ```bash
   docker-compose up  # Uses cached layers
   docker-compose up --build  # Force rebuild
   ```

2. **Clean up unused images/containers**:

   ```bash
   docker system prune
   ```

3. **Check resource usage**:
   ```bash
   docker stats
   ```

## Production Considerations

For production deployment:

1. Use secrets management (not env vars)
2. Set proper resource limits
3. Use health checks for container orchestration
4. Consider multi-stage builds (already implemented)
5. Minimize image size (using Alpine)

## Additional Resources

- [Docker Documentation](https://docs.docker.com/)
- [Docker Compose Documentation](https://docs.docker.com/compose/)
- [gRPC Documentation](https://grpc.io/docs/)
