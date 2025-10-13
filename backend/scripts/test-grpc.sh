#!/bin/bash

# Test script for gRPC authentication endpoints
# Requires grpcurl: brew install grpcurl

GRPC_SERVER="localhost:50051"

echo "Testing Glen gRPC Authentication Service"
echo "======================================="

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Test 1: Register a new user
echo -e "\n${GREEN}Test 1: Register a new user${NC}"
echo "Request: Register user test@example.com"
grpcurl -plaintext -d '{
  "email": "test@example.com",
  "password": "securepassword123",
  "first_name": "Test",
  "last_name": "User",
  "phone_number": "+1234567890"
}' $GRPC_SERVER auth.AuthService/Register

# Test 2: Login with the registered user
echo -e "\n${GREEN}Test 2: Login with registered user${NC}"
echo "Request: Login as test@example.com"
LOGIN_RESPONSE=$(grpcurl -plaintext -d '{
  "email": "test@example.com",
  "password": "securepassword123"
}' $GRPC_SERVER auth.AuthService/Login)

echo "$LOGIN_RESPONSE"

# Extract token from response (if jq is available)
if command -v jq &> /dev/null; then
    TOKEN=$(echo "$LOGIN_RESPONSE" | jq -r '.accessToken // empty')
    if [ -n "$TOKEN" ]; then
        echo -e "\nExtracted token: ${TOKEN:0:20}..."
        
        # Test 3: Validate the token
        echo -e "\n${GREEN}Test 3: Validate token${NC}"
        echo "Request: Validate extracted token"
        grpcurl -plaintext -d "{
          \"access_token\": \"$TOKEN\"
        }" $GRPC_SERVER auth.AuthService/Validate
    fi
fi

# Test 4: Try to register the same user again (should fail)
echo -e "\n${GREEN}Test 4: Register duplicate user (should fail)${NC}"
echo "Request: Register duplicate user test@example.com"
grpcurl -plaintext -d '{
  "email": "test@example.com",
  "password": "anotherpassword",
  "first_name": "Test",
  "last_name": "User"
}' $GRPC_SERVER auth.AuthService/Register

# Test 5: Login with wrong password (should fail)
echo -e "\n${GREEN}Test 5: Login with wrong password (should fail)${NC}"
echo "Request: Login with incorrect password"
grpcurl -plaintext -d '{
  "email": "test@example.com",
  "password": "wrongpassword"
}' $GRPC_SERVER auth.AuthService/Login

# Test 6: Validate invalid token (should fail)
echo -e "\n${GREEN}Test 6: Validate invalid token (should fail)${NC}"
echo "Request: Validate invalid token"
grpcurl -plaintext -d '{
  "access_token": "invalid.token.here"
}' $GRPC_SERVER auth.AuthService/Validate

# List available services
echo -e "\n${GREEN}Available gRPC services:${NC}"
grpcurl -plaintext $GRPC_SERVER list

# Describe auth service
echo -e "\n${GREEN}Auth service methods:${NC}"
grpcurl -plaintext $GRPC_SERVER describe auth.AuthService
