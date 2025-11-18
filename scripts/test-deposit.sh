#!/usr/bin/env bash
set -euo pipefail

BASE=${BASE:-http://127.0.0.1:5000}

echo "Using base URL: $BASE"

# Register a test user
echo "Registering test user..."
REG=$(curl -s -X POST "$BASE/api/register" -H 'Content-Type: application/json' -d '{"username":"itestuser","password":"itestpass"}')
TOKEN=$(echo "$REG" | jq -r .token)
if [ "$TOKEN" = "null" ] || [ -z "$TOKEN" ]; then
  echo "Failed to register user. Response: $REG"
  exit 1
fi
echo "User token: $TOKEN"

# Create a deposit (will be pending)
echo "Creating deposit..."
DEP=$(curl -s -X POST "$BASE/api/deposit" -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" -d '{"amount":25,"acceptedDisclaimer":true}')
DEPID=$(echo "$DEP" | jq -r .deposit.id)
if [ -z "$DEPID" ] || [ "$DEPID" = "null" ]; then
  echo "Failed to create deposit. Response: $DEP"
  exit 1
fi
echo "Deposit created with id: $DEPID"

# Admin login
echo "Logging in as admin..."
ADM=$(curl -s -X POST "$BASE/api/login" -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin"}')
ADMINTOKEN=$(echo "$ADM" | jq -r .token)
if [ -z "$ADMINTOKEN" ] || [ "$ADMINTOKEN" = "null" ]; then
  echo "Failed to login as admin. Response: $ADM"
  exit 1
fi

# List deposits
echo "Listing deposits (admin)..."
curl -s -X GET "$BASE/api/admin/deposits" -H "Authorization: Bearer $ADMINTOKEN" | jq

# Approve deposit
echo "Approving deposit..."
APP=$(curl -s -X POST "$BASE/api/admin/deposits/$DEPID/approve" -H "Authorization: Bearer $ADMINTOKEN")
echo "Approve response: $APP" | jq || true

# Verify user balance
echo "Fetching users to verify balance..."
USERS=$(curl -s -X GET "$BASE/api/admin/users" -H "Authorization: Bearer $ADMINTOKEN")
echo "$USERS" | jq

echo "Integration test complete."
