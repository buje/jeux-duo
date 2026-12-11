"""Partie complète de « La tête du lutin » dans Chrome sans écran : vraie détection du visage sur une fausse caméra,
grimaces imposées par le test. Captures dans /tmp/ah. MP_DIR : voir fausse_camera.py.

Usage : python3 tests/lutin-smoke.py [url de la racine du site]
"""
import os, sys
from fausse_camera import CAMERA, serve, local_models
from playwright.sync_api import sync_playwright

OUT = "/tmp/ah"; os.makedirs(OUT, exist_ok=True)
base = sys.argv[1] if len(sys.argv) > 1 else serve()
errors = []
FORMATS = {"fold": (669, 780, True), "phone": (393, 660, True), "desktop": (1280, 680, False)}
DRIVER = """() => { window.__bad = false; let since = 0, was = '';
  setInterval(() => { const g = __lutin.game; const ids = ['sourire','bouche','bisou','sourcils','clin','fache','penche','travers'];
    const sc = Object.fromEntries(ids.map((k) => [k, 0]));
    if (g.state !== was) { was = g.state; since = performance.now(); }
    if (g.state === 'play') { const want = g.seq[g.pos];
      if (!__bad) sc[want] = 1; else if (performance.now() - since > 400) sc[ids.find((k) => k !== want)] = 1; }
    __lutin.fake = sc; }, 40); }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--enable-unsafe-swiftshader"])
    for kind, (w, h, touch) in FORMATS.items():
        ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch)
        ctx.add_init_script(CAMERA)
        pg = ctx.new_page(); pg.set_default_timeout(90000)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        local_models(pg); J = pg.evaluate
        pg.goto(base + "tete-du-lutin/?defi=3&par=Annie"); pg.wait_for_timeout(1200)
        assert J("() => document.body.dataset.kind") == kind
        assert "Annie te défie : 3 grimaces" in pg.inner_text("#defi") and "3 essais" in pg.inner_text("#p-menu")
        box = pg.locator("#btn-play").bounding_box(); assert box["y"] + box["height"] <= h, (kind, box)
        pg.screenshot(path=f"{OUT}/lutin-{kind}-1.png")
        pg.click("#btn-play"); pg.wait_for_function("() => __lutin.mode === 'play'")
        # Le vrai visage de la fausse caméra, immobile, ne déclenche aucune grimace.
        pg.wait_for_function("() => __lutin.scores"); sc = J("() => __lutin.scores"); assert max(sc.values()) < 0.25, sc
        J(DRIVER)
        pg.wait_for_function("() => __lutin.game.state === 'show' && __lutin.game.seq.length === 3 && __lutin.game.on"); pg.screenshot(path=f"{OUT}/lutin-{kind}-2.png")
        pg.wait_for_function("() => __lutin.game.state === 'play'"); pg.wait_for_timeout(150); pg.screenshot(path=f"{OUT}/lutin-{kind}-3.png")
        pg.wait_for_function("() => __lutin.game.best >= 4")
        assert J("() => __lutin.game.lives") == 3 and J("() => Object.keys(__lutin.shots).length") >= 2
        J("() => { __bad = true }")
        pg.wait_for_function("() => __lutin.game.lives === 2"); pg.wait_for_timeout(300); pg.screenshot(path=f"{OUT}/lutin-{kind}-4.png")
        assert "Raté" in pg.inner_text("#say") and "Encore 2 essais" in pg.inner_text("#say")
        pg.wait_for_selector("#p-over:not([hidden])"); pg.wait_for_timeout(500)
        best = J("() => __lutin.game.best"); assert best >= 4 and f"{best} grimaces" in pg.inner_text("#over-score") and "Tu bats Annie" in pg.inner_text("#over-text")
        assert J("() => document.getElementById('poster').naturalWidth") == 1080
        assert J("() => document.getElementById('cam').srcObject") is None, "caméra restée allumée"
        pg.fill("#name", "Thomas"); pg.press("#name", "Enter"); pg.wait_for_timeout(300)
        pg.screenshot(path=f"{OUT}/lutin-{kind}-5.png")
        if kind == "fold":
            open(f"{OUT}/lutin-montage.jpg", "wb").write(__import__("base64").b64decode(J("() => document.getElementById('poster').src.split(',')[1]")))
            J("() => { navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = d; }; }")
            pg.click("#btn-share"); pg.wait_for_function("() => window.__shared")
            t = J("() => __shared.text"); print(t); assert f"defi={best}&par=Thomas" in t and J("() => __shared.files[0].type") == "image/jpeg"
        pg.click("#btn-menu"); assert pg.is_visible("#p-menu") and f"Ton record : {best} grimaces" in pg.inner_text("#best")
        print("ok", kind); ctx.close()
    b.close()
assert not errors, errors
print("OK")
