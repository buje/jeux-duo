"""Page d'accueil : un lien par jeu, dates affichées, anciens liens d'invitation redirigés. Captures dans /tmp/ah.

Usage : python3 tests/accueil-smoke.py [url de la racine du site]
"""
import http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = "/tmp/ah"; os.makedirs(OUT, exist_ok=True)
GAMES = ["tete-du-lutin/", "air-hockey/", "ne-cligne-pas/"]
base = sys.argv[1] if len(sys.argv) > 1 else None
if not base:
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
        def log_message(self, *a): pass
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}/"
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 669, "height": 869})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    pg.goto(base); pg.wait_for_timeout(800)
    assert pg.eval_on_selector_all("a.card", "els => els.map(e => e.getAttribute('href'))") == GAMES
    for t in pg.eval_on_selector_all(".date", "els => els.map(e => e.textContent)"): assert "Mis à jour le" in t, t
    pg.screenshot(path=f"{OUT}/accueil.png", full_page=True)
    for g in GAMES:
        pg.goto(base); pg.click(f"a.card[href='{g}']"); pg.wait_for_url(f"**/{g}"); pg.wait_for_timeout(1500)
        back = pg.locator("a.back, a[href='../']").first
        assert back.get_attribute("href") == "../", g
    pg.goto(base + "?join=ABCD"); pg.wait_for_url("**/air-hockey/?join=ABCD", timeout=8000)
    b.close()
assert not errors, errors
print("OK accueil", base)
