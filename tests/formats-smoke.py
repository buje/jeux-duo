"""« Ne cligne pas » sur téléphone classique, tablette, ordinateur et pliable ouvert : textes, placement, touches, paysage.

Usage : python3 tests/formats-smoke.py [url de la racine du site]. Captures dans /tmp/ah. MP_DIR : voir fausse_camera.py.
"""
import os, sys
from fausse_camera import CAMERA, serve, local_models
from playwright.sync_api import sync_playwright

OUT = "/tmp/ah"; os.makedirs(OUT, exist_ok=True)
base = sys.argv[1] if len(sys.argv) > 1 else serve()
errors = []
FORMATS = {"phone": (375, 553, True), "tablet": (820, 1100, True), "desktop": (1280, 680, False), "fold": (669, 780, True)}
MOTION = "window.__asked = 0; DeviceMotionEvent.requestPermission = async () => { window.__asked++; return 'granted'; };"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--enable-unsafe-swiftshader"])
    for kind, (w, h, touch) in FORMATS.items():
        ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch)
        ctx.add_init_script(CAMERA); ctx.add_init_script(MOTION)
        pg = ctx.new_page(); pg.set_default_timeout(90000); pg.on("pageerror", lambda e: errors.append(str(e))); local_models(pg)
        J = pg.evaluate
        pg.goto(base + "ne-cligne-pas/"); pg.wait_for_timeout(1200)
        assert J("() => document.body.dataset.kind") == kind
        text = pg.inner_text("#p-menu"); assert ("plié" in text) == (kind == "fold"), text
        box = pg.locator("#btn-play").bounding_box(); assert box["y"] + box["height"] <= h, (kind, box)
        pg.click("#btn-play"); pg.wait_for_selector("#btn-placed:not([disabled])"); pg.wait_for_timeout(400)
        assert pg.is_visible("#side") == pg.is_visible("#place-angle") == (kind == "fold")
        assert J("() => __asked") == (1 if kind == "fold" else 0), "autorisation du capteur demandée pour rien"
        pg.click("#btn-placed"); pg.wait_for_timeout(900)
        assert pg.inner_text("#say").startswith("Clique" if kind == "desktop" else "Touche")
        def press():
            pg.wait_for_function("() => __ncp.game.busy === 0")
            k = J("() => { const g = __ncp.game, k = __ncp.r.keyAt(g.keys.indexOf(g.code[g.typed])), b = document.getElementById('stage').getBoundingClientRect(); return [k.x + b.left, k.y + b.top]; }")
            (pg.touchscreen.tap if touch else pg.mouse.click)(*k); pg.wait_for_timeout(80)
        press(); assert J("() => __ncp.game.typed") == 1, kind
        pg.screenshot(path=f"{OUT}/format-{kind}.png")
        if kind == "phone":
            # Couché : la partie attend, même avec le chrono lancé et le visage perdu.
            J("() => { const g = __ncp.game; g.state = 'play'; g.left = g.limit = 60; g.step = 1; }")
            pg.set_viewport_size({"width": 740, "height": 340}); pg.wait_for_timeout(500); assert pg.is_visible("#turn")
            J("() => { __cam.face = false }"); a = J("() => [__ncp.game.left, __ncp.game.step]"); pg.wait_for_timeout(2000)
            assert J("() => [__ncp.game.left, __ncp.game.step]") == a
            J("() => { __cam.face = true }"); pg.wait_for_timeout(500)
            pg.set_viewport_size({"width": w, "height": h}); pg.wait_for_timeout(1500)
            assert not pg.is_visible("#turn") and J("() => __ncp.game.left") < a[0] and J("() => __ncp.game.step") == a[1]
        print("ok", kind); ctx.close()
    b.close()
assert not errors, errors
print("OK")
