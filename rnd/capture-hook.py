"""Capture the design test with project dependencies installed and Playwright Chromium."""
import base64
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
frames = root / "output" / "anatomy"
frames.mkdir(parents=True, exist_ok=True)
handler = partial(SimpleHTTPRequestHandler, directory=str(root))
with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 540, "height": 960})
    page.goto(f"http://127.0.0.1:{server.server_port}/rnd/anatomy.html")
    page.wait_for_function('typeof draw==="function"')
    for i in range(480):
        data = page.evaluate("t=>draw(t)", i / 60)
        (frames / f"{i:04d}.jpg").write_bytes(base64.b64decode(data))
    browser.close()
    server.shutdown()
