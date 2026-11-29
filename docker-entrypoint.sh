#!/bin/sh
set -e

# Allow starting cleanly with zero secret keys in standalone Docker mode
if [ -z "$MONGODB_URI" ]; then
  mkdir -p /data/db
  mongod --dbpath /data/db --bind_ip 127.0.0.1 --fork --logpath /tmp/mongod.log
  export MONGODB_URI="mongodb://127.0.0.1:27017/asha-awaaz"
fi

if [ -z "$GEMINI_API_KEY" ]; then
  export GEMINI_API_KEY="demo-fallback-key"
fi

if [ -z "$JWT_SECRET" ]; then
  export JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
fi

exec node backend/src/server.js
