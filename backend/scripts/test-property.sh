#!/bin/bash

# Color codes for output
GREEN='\033[0;32m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}Testing Glen Property Service${NC}"
echo "======================================="

# Test data
TEST_EMAIL="host@example.com"
TEST_PASSWORD="hostpassword123"

# Step 1: Register a host user
echo -e "\n${BLUE}Step 1: Register a host user${NC}"
REGISTER_RESPONSE=$(grpcurl -plaintext -d '{
  "email": "'$TEST_EMAIL'",
  "password": "'$TEST_PASSWORD'",
  "firstName": "Test",
  "lastName": "Host",
  "phoneNumber": "+1234567890"
}' localhost:50051 auth.AuthService/Register 2>&1)

if [[ $REGISTER_RESPONSE == *"Success"* ]] || [[ $REGISTER_RESPONSE == *"already exists"* ]]; then
  echo -e "${GREEN}✓ Host registered or already exists${NC}"
else
  echo -e "${RED}✗ Failed to register host: $REGISTER_RESPONSE${NC}"
fi

# Step 2: Login to get access token
echo -e "\n${BLUE}Step 2: Login to get access token${NC}"
LOGIN_RESPONSE=$(grpcurl -plaintext -d '{
  "email": "'$TEST_EMAIL'",
  "password": "'$TEST_PASSWORD'"
}' localhost:50051 auth.AuthService/Login)

# Extract access token
ACCESS_TOKEN=$(echo $LOGIN_RESPONSE | grep -o '"accessToken": "[^"]*"' | cut -d'"' -f4)

if [ -n "$ACCESS_TOKEN" ]; then
  echo -e "${GREEN}✓ Login successful${NC}"
  echo "Access token: ${ACCESS_TOKEN:0:20}..."
else
  echo -e "${RED}✗ Login failed${NC}"
  echo "$LOGIN_RESPONSE"
  exit 1
fi

# Step 3: List my properties (should be empty initially)
echo -e "\n${BLUE}Step 3: List my properties${NC}"
MY_PROPERTIES=$(grpcurl -plaintext \
  -H "authorization: Bearer $ACCESS_TOKEN" \
  -d '{
    "page": 1,
    "pageSize": 20
  }' \
  localhost:50051 property.PropertyService/ListMyProperties)

echo "$MY_PROPERTIES" | jq '.'

# Step 4: List available properties (public endpoint)
echo -e "\n${BLUE}Step 4: List available properties (public)${NC}"
AVAILABLE_PROPERTIES=$(grpcurl -plaintext -d '{
  "page": 1,
  "pageSize": 20
}' localhost:50051 property.PropertyService/ListAvailableProperties)

echo "$AVAILABLE_PROPERTIES" | jq '.'

# Step 5: List available properties with filters
echo -e "\n${BLUE}Step 5: List available properties with filters${NC}"
FILTERED_PROPERTIES=$(grpcurl -plaintext -d '{
  "page": 1,
  "pageSize": 20,
  "city": "San Francisco",
  "minBedrooms": 2,
  "maxRent": "3000.00"
}' localhost:50051 property.PropertyService/ListAvailableProperties)

echo "$FILTERED_PROPERTIES" | jq '.'

# Step 6: Try to access my properties without auth (should fail)
echo -e "\n${BLUE}Step 6: Try unauthorized access (should fail)${NC}"
UNAUTH_RESPONSE=$(grpcurl -plaintext -d '{
  "page": 1,
  "pageSize": 20
}' localhost:50051 property.PropertyService/ListMyProperties 2>&1)

if [[ $UNAUTH_RESPONSE == *"Unauthenticated"* ]] || [[ $UNAUTH_RESPONSE == *"Missing authorization"* ]]; then
  echo -e "${GREEN}✓ Unauthorized access correctly blocked${NC}"
else
  echo -e "${RED}✗ Unexpected response: $UNAUTH_RESPONSE${NC}"
fi

echo -e "\n${BLUE}Testing complete!${NC}"
