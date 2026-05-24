#!/bin/bash

# Substack Contextual Linker - Dev Server Launcher
PROJECT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

# Open Terminal and run dev server there
osascript <<APPLESCRIPT
tell application "Terminal"
    activate
    do script "cd '$PROJECT_DIR' && npm run dev"
end tell
APPLESCRIPT

# Wait for server to be ready (check if port 3000 responds)
echo "⏳ Waiting for server to start..."
for i in {1..30}; do
    if nc -z localhost 3000 2>/dev/null; then
        echo "✅ Server is ready!"
        # Give it a tiny bit more time to fully initialize
        sleep 1
        open "http://localhost:3000"
        exit 0
    fi
    echo "  Attempt $i/30..."
    sleep 1
done

echo "⚠️  Server took too long to start. Opening localhost:3000 anyway..."
open "http://localhost:3000"
