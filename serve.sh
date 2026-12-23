#!/bin/sh
# Serve the deck over http (WASM demos don't load from file://). Works offline.
# Usage: ./serve.sh [port]   then open http://localhost:8080
cd "$(dirname "$0")" || exit 1
PORT="${1:-8080}"
echo "Deck: http://localhost:$PORT"
exec python3 -c '
import sys
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
class Server(ThreadingHTTPServer):
    request_queue_size = 128
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()
Server(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
' "$PORT"
