"""Test de fumée de la page « Ne cligne pas, test des yeux » avec la vraie détection MediaPipe.

Une fausse caméra montre un portrait libre de droits (skimage, NASA) dont on baisse les paupières au moment voulu.
Demande `pip install scikit-image opencv-python`. Captures dans /tmp/ah.
Usage : python3 tests/yeux-smoke.py [url de la racine du site]
MP_DIR=dossier (package/ de @mediapipe/tasks-vision et face.task) pour servir MediaPipe en local.
"""
import base64, http.server, json, os, socketserver, sys, threading
import cv2
from skimage import data
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = "/tmp/ah"; os.makedirs(OUT, exist_ok=True)
base = sys.argv[1] if len(sys.argv) > 1 else None
MP = os.environ.get("MP_DIR")
if not base:
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
        def log_message(self, *a): pass
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}/"

face = cv2.cvtColor(data.astronaut(), cv2.COLOR_RGB2BGR)[0:240, 64:384]
png = base64.b64encode(cv2.imencode(".png", cv2.resize(face, (640, 480), interpolation=cv2.INTER_CUBIC))[1]).decode()
CAMERA = """
(() => {
  const img = new Image(); img.src = 'data:image/png;base64,%s';
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d');
  window.__cam = { closed: 0, face: true, eyes: %s };
  setInterval(() => {
    if (!__cam.face) { g.fillStyle = '#334'; g.fillRect(0, 0, 640, 480); return; }
    g.drawImage(img, 0, 0);
    if (__cam.closed) for (const [x, y] of __cam.eyes) {
      g.fillStyle = '#c99a80'; g.beginPath(); g.ellipse(x, y, 22, 11, 0, 0, 7); g.fill();
      g.strokeStyle = '#3a2018'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y + 4, 19, 6, 0, 0.1, 3.04); g.stroke();
    }
  }, 33);
  window.__blink = (ms = 260) => { __cam.closed = 1; setTimeout(() => (__cam.closed = 0), ms); };
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(30);
})();
""" % (png, json.dumps(json.loads(os.environ.get("EYES", "[[277,202],[367,206]]"))))

errors, hosts = [], set()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--enable-unsafe-swiftshader"])
    ctx = b.new_context(viewport={"width": 626, "height": 890}, has_touch=True)
    ctx.add_init_script(CAMERA)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("request", lambda r: hosts.add((r.method, r.url.split("/")[2])) if r.url.startswith("http") else None)
    if MP:
        def local(route):
            u = route.request.url
            f = f"{MP}/face.task" if u.endswith(".task") else f"{MP}/package/" + u.split("tasks-vision@0.10.14/")[1]
            t = "text/javascript" if f.endswith("js") else "application/wasm" if f.endswith("wasm") else "application/octet-stream"
            route.fulfill(path=f, content_type=t, headers={"Access-Control-Allow-Origin": "*"})
        pg.route("https://cdn.jsdelivr.net/**", local); pg.route("https://storage.googleapis.com/**", local)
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
