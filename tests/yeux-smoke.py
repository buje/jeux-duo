"""Test de fumée de la page « Ne cligne pas, test des yeux » avec la vraie détection MediaPipe.

Une fausse caméra montre un portrait libre de droits (skimage, NASA) dont on baisse les paupières au moment voulu.
Demande `pip install scikit-image opencv-python`. Captures dans /tmp/ah.
Usage : python3 tests/yeux-smoke.py [url de la racine du site]
MP_DIR=dossier (package/ de @mediapipe/tasks-vision et face.task) pour servir MediaPipe en local.
"""
import json, os, sys
from fausse_camera import CAMERA, serve, local_models
from playwright.sync_api import sync_playwright

OUT = "/tmp/ah"; os.makedirs(OUT, exist_ok=True)
base = sys.argv[1] if len(sys.argv) > 1 else serve()

errors, hosts = [], set()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--enable-unsafe-swiftshader"])
    ctx = b.new_context(viewport={"width": 626, "height": 890}, has_touch=True)
    ctx.add_init_script(CAMERA)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("request", lambda r: hosts.add((r.method, r.url.split("/")[2])) if r.url.startswith("http") else None)
    local_models(pg)
    pg.goto(base + "ne-cligne-pas/test.html"); pg.wait_for_timeout(400)
    pg.screenshot(path=f"{OUT}/yeux-1.png")
    pg.click("#b-cam")
    pg.wait_for_selector("#b-go:not([disabled])", timeout=60000)
    pg.screenshot(path=f"{OUT}/yeux-2.png")
    before = pg.inner_text("#live")
    pg.evaluate("() => { __cam.closed = 1 }"); pg.wait_for_timeout(350); pg.screenshot(path=f"{OUT}/yeux-3.png")
    pg.evaluate("() => { __cam.closed = 0 }"); pg.wait_for_timeout(800)
    print(before, "->", pg.inner_text("#live"))
    if os.environ.get("QUICK"): b.close(); sys.exit(print(errors))

    pg.click("#b-go")
    pg.wait_for_selector("#p-ask:not([hidden])", timeout=30000); pg.screenshot(path=f"{OUT}/yeux-4.png"); pg.click("#ask button:nth-child(1)")
    # Étape 2 : cligner à chaque flash.
    pg.evaluate("""() => { window.__o = new MutationObserver(() => { if (document.getElementById('top').classList.contains('flash')) setTimeout(__blink, 300); });
      __o.observe(document.getElementById('top'), { attributes: true, attributeFilter: ['class'] }); }""")
    pg.wait_for_selector("#target:not([hidden])", timeout=60000)
    pg.evaluate("() => __o.disconnect()"); pg.screenshot(path=f"{OUT}/yeux-5.png")
    for _ in range(12):
        pg.click("#target"); pg.wait_for_timeout(250)
    pg.wait_for_selector("#p-ask:not([hidden])"); pg.click("#ask button:nth-child(1)")
    # Étape 4 : le visage disparaît quand on demande de tourner la tête.
    pg.evaluate("""() => new MutationObserver(() => { __cam.face = !document.getElementById('step-text').textContent.startsWith('Tourne'); })
      .observe(document.getElementById('step-text'), { childList: true })""")
    pg.wait_for_selector("#p-end:not([hidden])", timeout=60000); pg.screenshot(path=f"{OUT}/yeux-6.png")
    raw = pg.evaluate("() => document.getElementById('raw').value"); res = json.loads(raw)
    print(res["verdict"], res["r"], res["moteur"], "taille", len(raw)); print(hosts)
    for k, v in res["phases"].items(): print(k, v["images"], v["sec"], v["ev"][:12])
    assert res["r"]["beeps"]["hits"] >= 8 and res["r"]["open"]["seen"] == 0 and res["r"]["turns"]["hits"] == 3, res["r"]
    assert all(m in ("GET", "HEAD") for m, _ in hosts), hosts
    # Petit écran : le résultat reste lisible et le bouton atteignable.
    pg.set_viewport_size({"width": 390, "height": 700}); pg.wait_for_timeout(200)
    pg.locator("#b-again").scroll_into_view_if_needed(); pg.screenshot(path=f"{OUT}/yeux-7.png")
    b.close()
assert not errors, errors
print("OK")
