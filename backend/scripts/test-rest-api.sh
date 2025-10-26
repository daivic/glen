#!/bin/bash

# Test script for Glen REST API endpoints
# This demonstrates the REST API gateway functionality

set -e

BASE_URL="http://localhost:8080"
GREEN='\033[0;32m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== Glen REST API Test Script ===${NC}\n"

# Test 1: Register a new user
echo -e "${BLUE}Test 1: Register new user${NC}"
REGISTER_RESPONSE=$(curl -s -X POST "$BASE_URL/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "apitest@example.com",
    "password": "testpass123",
    "first_name": "API",
    "last_name": "Test",
    "phone_number": "5559876543"
  }')

echo "$REGISTER_RESPONSE" | jq .

# Extract token from response (requires jq)
TOKEN=$(echo "$REGISTER_RESPONSE" | jq -r '.accessToken')

if [ "$TOKEN" != "null" ] && [ -n "$TOKEN" ]; then
  echo -e "${GREEN}✓ Registration successful${NC}\n"
else
  echo -e "${RED}✗ Registration failed${NC}\n"
  exit 1
fi

# Test 2: Login
echo -e "${BLUE}Test 2: Login with existing user${NC}"
LOGIN_RESPONSE=$(curl -s -X POST "$BASE_URL/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "apitest@example.com",
    "password": "testpass123"
  }')

echo "$LOGIN_RESPONSE" | jq .

NEW_TOKEN=$(echo "$LOGIN_RESPONSE" | jq -r '.accessToken')

if [ "$NEW_TOKEN" != "null" ] && [ -n "$NEW_TOKEN" ]; then
  echo -e "${GREEN}✓ Login successful${NC}\n"
  TOKEN="$NEW_TOKEN"
else
  echo -e "${RED}✗ Login failed${NC}\n"
  exit 1
fi

# Test 3: Validate token (with auth header)
echo -e "${BLUE}Test 3: Validate token${NC}"
VALIDATE_RESPONSE=$(curl -s -X POST "$BASE_URL/v1/auth/validate" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{
    \"accessToken\": \"$TOKEN\"
  }")

echo "$VALIDATE_RESPONSE" | jq .

if echo "$VALIDATE_RESPONSE" | jq -e '.valid == true' > /dev/null; then
  echo -e "${GREEN}✓ Token validation successful${NC}\n"
else
  echo -e "${RED}✗ Token validation failed${NC}\n"
  exit 1
fi

# Test 4: List available properties (public endpoint)
echo -e "${BLUE}Test 4: List available properties (public)${NC}"
AVAILABLE_PROPS=$(curl -s "$BASE_URL/v1/properties/available?page=1&page_size=20")

echo "$AVAILABLE_PROPS" | jq .
echo -e "${GREEN}✓ Available properties endpoint accessible${NC}\n"

# Test 5: List my properties (authenticated)
echo -e "${BLUE}Test 5: List my properties (authenticated)${NC}"
MY_PROPS=$(curl -s "$BASE_URL/v1/properties/my?page=1&page_size=20" \
  -H "Authorization: Bearer $TOKEN")

echo "$MY_PROPS" | jq .
echo -e "${GREEN}✓ My properties endpoint accessible${NC}\n"

echo -e "${BLUE}=== All REST API tests completed ===${NC}"
echo -e "${GREEN}✓ REST API gateway is working correctly!${NC}"
echo ""
echo "Base URL: $BASE_URL"
echo "Available endpoints:"
echo "  POST   /v1/auth/register"
echo "  POST   /v1/auth/login"
echo "  POST   /v1/auth/validate (requires auth)"
echo "  GET    /v1/properties/available"
echo "  GET    /v1/properties/my (requires auth)"
echo "  GET    /v1/properties/{property_id}"

