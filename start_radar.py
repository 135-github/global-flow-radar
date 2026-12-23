#!/usr/bin/env python3
"""
Global Flow Radar — Zero-Dependency Portable Local Launcher
Serves docs/ on http://127.0.0.1:<port>/ with proper ES module MIME types
so Web Crypto (Vault), Web Workers (Quant Lab), Service Worker, and live
Cloudflare Worker quotes work identically to production HTTPS.
"""

from __future__ import annotations

import argparse
import socket
import sys
import threading
import time
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DOCS_DIR = ROOT / "docs"


class RadarRequestHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".svg": "image/svg+xml",
        ".webmanifest": "application/manifest+json; charset=utf-8",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format, *args):  # noqa: A002
        return


def pick_port(host: str, preferred: int, max_tries: int = 20) -> int:
    for offset in range(max_tries):
        port = preferred + offset
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((host, port))
                return port
            except OSError:
                continue
    raise OSError(f"No free port available in range {preferred}-{preferred + max_tries - 1}")


def get_lan_ip() -> str:
    """Discover the primary local LAN IPv4 address without sending any packets."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
    except OSError:
        pass
    return "127.0.0.1"


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Start Global Flow Radar locally or on home LAN (--lan)")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (default: 127.0.0.1)")
    parser.add_argument("--lan", action="store_true", help="Bind 0.0.0.0 to share static docs/ across your home Wi-Fi LAN")
    parser.add_argument("--port", type=int, default=8788, help="Preferred port (default: 8788)")
    parser.add_argument("--no-open", action="store_true", help="Do not auto-open browser")
    parser.add_argument("--check", action="store_true", help="Verify docs/ and port binding, then exit")
    args = parser.parse_args(argv)

    if not (DOCS_DIR / "index.html").exists():
        print(f"ERROR: missing {DOCS_DIR / 'index.html'}", file=sys.stderr)
        return 1

    bind_host = "0.0.0.0" if args.lan else args.host
    port = pick_port(bind_host, args.port)
    local_url = f"http://127.0.0.1:{port}/"
    lan_ip = get_lan_ip() if args.lan else None
    lan_url = f"http://{lan_ip}:{port}/" if lan_ip and lan_ip != "127.0.0.1" else None

    if args.check:
        suffix = f" | LAN {lan_url}" if lan_url else ""
        print(f"OK {local_url}{suffix} ({DOCS_DIR})")
        return 0

    handler = partial(RadarRequestHandler, directory=str(DOCS_DIR))
    server = ThreadingHTTPServer((bind_host, port), handler)
    print(f"Global Flow Radar running at {local_url}")
    if args.lan:
        print(f"LAN Home Terminal enabled: {lan_url or f'http://0.0.0.0:{port}/'} (same Wi-Fi phone/tablet access)")
    print(f"Serving directory: {DOCS_DIR}")
    print("Press Ctrl+C to stop.")

    if not args.no_open:
        threading.Timer(0.4, lambda: webbrowser.open(local_url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
