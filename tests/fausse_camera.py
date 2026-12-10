"""Fausse caméra pour les tests de « Ne cligne pas » : un portrait libre de droits (skimage, NASA) dont on pilote
les paupières (__blink, __cam.closed), la présence (__cam.face) et la position (__cam.dx) depuis la page.
MP_DIR=dossier (package/ de @mediapipe/tasks-vision 0.10.14 et face.task) sert MediaPipe en local.
"""
import base64, http.server, json, os, socketserver, threading
import cv2
from skimage import data

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MP = os.environ.get("MP_DIR")

face = cv2.cvtColor(data.astronaut(), cv2.COLOR_RGB2BGR)[0:240, 64:384]
png = base64.b64encode(cv2.imencode(".png", cv2.resize(face, (640, 480), interpolation=cv2.INTER_CUBIC))[1]).decode()
CAMERA = """
(() => {
  const img = new Image(); img.src = 'data:image/png;base64,%s';
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d');
  window.__cam = { closed: 0, face: true, dx: 0, eyes: %s };
  setInterval(() => {
    g.setTransform(1, 0, 0, 1, 0, 0); if (!__cam.face) { g.fillStyle = '#334'; g.fillRect(0, 0, 640, 480); return; }
    g.setTransform(1, 0, 0, 1, __cam.dx, 0); g.drawImage(img, __cam.still ? 0 : Math.sin(performance.now() / 300) * 1.5, 0);
    if (__cam.closed) for (const [x, y] of __cam.eyes) {
      g.fillStyle = '#c99a80'; g.beginPath(); g.ellipse(x, y, 22, 11, 0, 0, 7); g.fill();
      g.strokeStyle = '#3a2018'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y + 4, 19, 6, 0, 0.1, 3.04); g.stroke();
    }
  }, 33);
  window.__blink = (ms = 260) => { __cam.closed = 1; setTimeout(() => (__cam.closed = 0), ms); };
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(30);
})();
""" % (png, json.dumps(json.loads(os.environ.get("EYES", "[[277,202],[367,206]]"))))


def serve():
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
        def log_message(self, *a): pass
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_address[1]}/"

def local_models(pg):
    if not MP: return
    def local(route):
        u = route.request.url
        f = f"{MP}/face.task" if u.endswith(".task") else f"{MP}/package/" + u.split("tasks-vision@0.10.14/")[1]
        t = "text/javascript" if f.endswith("js") else "application/wasm" if f.endswith("wasm") else "application/octet-stream"
        route.fulfill(path=f, content_type=t, headers={"Access-Control-Allow-Origin": "*"})
    pg.route("https://cdn.jsdelivr.net/**", local); pg.route("https://storage.googleapis.com/**", local)
