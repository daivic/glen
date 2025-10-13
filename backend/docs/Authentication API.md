# Glen Authentication API (gRPC)

This document describes the authentication service implemented using gRPC and Protocol Buffers.

## Overview

The authentication service provides user registration, login, and token validation functionality for the Glen property management platform. The service runs on port 50051 by default (configurable via `GRPC_PORT` environment variable).

## Service Definition

```protobuf
service AuthService {
  rpc Register(RegisterRequest) returns (RegisterResponse);
  rpc Login(LoginRequest) returns (LoginResponse);
  rpc Validate(ValidateRequest) returns (ValidateResponse);
}
```

## API Methods

### 1. Register

Creates a new user account.

**Request:**

```json
{
  "email": "user@example.com",
  "password": "securepassword123",
  "first_name": "John",
  "last_name": "Doe",
  "phone_number": "+1234567890"
}
```

**Response:**

```json
{
  "success": true,
  "message": "User registered successfully",
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Error Cases:**

- Email already exists
- Missing required fields (email, password)
- Invalid email format (future enhancement)

### 2. Login

Authenticates a user and returns an access token.

**Request:**

```json
{
  "email": "user@example.com",
  "password": "securepassword123"
}
```

**Response:**

```json
{
  "success": true,
  "message": "Login successful",
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "user@example.com",
    "first_name": "John",
    "last_name": "Doe",
    "phone_number": "+1234567890",
    "created_at": "2024-01-10T15:04:05Z",
    "updated_at": "2024-01-10T15:04:05Z"
  }
}
```

**Error Cases:**

- Invalid email or password
- User not found
- Account locked (future enhancement)

### 3. Validate

Validates a JWT access token.

**Request:**

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Response:**

```json
{
  "valid": true,
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "message": "Token is valid"
}
```

**Error Cases:**

- Invalid token format
- Expired token
- Token signature mismatch

## Security Features

1. **Password Hashing**: Uses bcrypt with default cost (10)
2. **JWT Tokens**:
   - HS256 algorithm
   - 24-hour expiration
   - Contains user_id and email in claims
3. **Database**: Prepared statements to prevent SQL injection

## Testing

### Using grpcurl

Install grpcurl:

```bash
brew install grpcurl  # macOS
# or download from https://github.com/fullstorydev/grpcurl
```

Test commands:

```bash
# List services
grpcurl -plaintext localhost:50051 list

# Register a user
grpcurl -plaintext -d '{
  "email": "test@example.com",
  "password": "password123",
  "first_name": "Test",
  "last_name": "User"
}' localhost:50051 auth.AuthService/Register

# Login
grpcurl -plaintext -d '{
  "email": "test@example.com",
  "password": "password123"
}' localhost:50051 auth.AuthService/Login

# Validate token
grpcurl -plaintext -d '{
  "access_token": "YOUR_TOKEN_HERE"
}' localhost:50051 auth.AuthService/Validate
```

### Test Script

A comprehensive test script is available at `scripts/test-grpc.sh`:

```bash
cd backend
./scripts/test-grpc.sh
```

## Implementation Details

### Directory Structure

```
backend/
├── proto/auth/
│   ├── auth.proto         # Protocol buffer definitions
│   ├── auth.pb.go        # Generated message types
│   └── auth_grpc.pb.go   # Generated gRPC service
├── internal/
│   ├── auth/
│   │   └── jwt.go        # JWT token management
│   ├── models/
│   │   └── user.go       # User model
│   └── services/
│       └── auth_service.go # Service implementation
```

### Key Design Decisions

1. **No user_type field**: Users can be both hosts and guests based on their relationships (properties owned, applications submitted)
2. **Single token type**: Using JWT for both authentication and session management
3. **Stateless authentication**: No server-side session storage
4. **UUID primary keys**: Better for distributed systems and security

## Future Enhancements

1. **Refresh tokens**: Implement refresh token flow for better security
2. **OAuth2 integration**: Support Google, Facebook login
3. **Email verification**: Verify email addresses during registration
4. **Password reset**: Implement forgot password flow
5. **Rate limiting**: Prevent brute force attacks
6. **Two-factor authentication**: Add 2FA support
7. **Role-based access control**: Add permissions system

## Environment Variables

```bash
# Required
DB_HOST=localhost
DB_PORT=5432
DB_USER=glen_user
DB_PASSWORD=glen_password
DB_NAME=glen

# Optional
GRPC_PORT=50051        # gRPC server port
JWT_SECRET=secret-key  # JWT signing key (auto-generated if not set)
```
