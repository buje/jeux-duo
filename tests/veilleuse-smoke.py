"""Partie complète de « Ne cligne pas » dans Chrome sans écran, avec la vraie détection et une fausse caméra.

Usage : python3 tests/veilleuse-smoke.py [url de la racine du site]. Captures dans /tmp/ah. MP_DIR : voir fausse_camera.py.
"""
import os, sys
from fausse_camera import CAMERA, serve, local_models
from playwright.sync_api import sync_playwright

OUT = "/tmp/ah"; os.makedirs(OUT, exist_ok=True)
base = sys.argv[1] if len(sys.argv) > 1 else serve()
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--enable-unsafe-swiftshader"])
    # Petite fenêtre aux proportions du Duo : le rendu se fait sans carte graphique.
    ctx = b.new_context(viewport={"width": 400, "height": 520}, has_touch=True)
    ctx.add_init_script(CAMERA)
    ctx.add_init_script("Object.defineProperty(navigator, 'devicePosture', { value: { type: 'folded' } })") # cette petite fenêtre passerait pour un téléphone classique
    pg = ctx.new_page(); pg.set_default_timeout(90000)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    local_models(pg)
    J = pg.evaluate
    pg.goto(base + "ne-cligne-pas/")
    pg.click("#btn-play")
    # Placement : angle simulé, puis entraînement.
    pg.wait_for_selector("#btn-placed:not([disabled])")
    def lean(deg): J("""(d) => { const a = d * Math.PI / 180; for (let i = 0; i < 80; i++) dispatchEvent(Object.assign(new Event('devicemotion'),
      { accelerationIncludingGravity: { x: 0, y: -9.8 * Math.cos(a), z: -9.8 * Math.sin(a) } })); }""", deg - 90); pg.wait_for_timeout(700)
    lean(150); pg.screenshot(path=f"{OUT}/ncp-a.png"); assert "Referme" in pg.inner_text("#place-text") and "150" in pg.inner_text("#place-angle")
    lean(112); pg.screenshot(path=f"{OUT}/ncp-b.png"); print(pg.inner_text("#place-text"), "|", pg.inner_text("#place-angle"))
    pg.click("#btn-placed"); pg.wait_for_timeout(900); assert J("() => __ncp.game.state") == "train"
    pg.screenshot(path=f"{OUT}/ncp-c.png")
    def press(want):
        pg.wait_for_function("() => __ncp.game.busy === 0")
        k = J("(w) => { const g = __ncp.game; const i = g.keys.indexOf(g.code[g.typed]); return __ncp.r.keyAt(w ? i : (i + 1) % 8); }", want)
        pg.touchscreen.tap(k["x"], k["y"]); pg.wait_for_timeout(60)
    press(False); pg.wait_for_timeout(250); pg.screenshot(path=f"{OUT}/ncp-d.png")
    for _ in range(3): press(True)
    assert J("() => __ncp.game.state") == "wake", "entraînement"
    pg.wait_for_timeout(1500)
    fps = J("() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => (++n, performance.now() - t > 3000 ? r(n / 3) : requestAnimationFrame(f)); f(); })")
    print("images par seconde ici", round(fps, 1))
    slow = max(260, int(2500 / max(fps, 1)))
    def wink():
        J("(ms) => __blink(ms)", min(slow, 480)); pg.wait_for_timeout(1300)
    for _ in range(8):
        if J("() => __ncp.game.state") != "wake": break
        wink()
    assert J("() => __ncp.game.state") == "play", "réveil non détecté"
    print("réglage", J("() => [__ncp.det.rise, __ncp.det.closedAt]"), "pas", J("() => __ncp.game.step"))
    J("() => { window.__calm = setInterval(() => { const g = __ncp.game; if (g.state === 'play') g.left = g.limit; }, 50); }") # chrono neutralisé pour les vérifications lentes
    pg.wait_for_timeout(1500); s0 = J("() => __ncp.game.step")
    pg.wait_for_timeout(4000); assert J("() => __ncp.game.step") == s0, "elle bouge alors qu'on la regarde"
    # À 8 images par seconde, un clignement simulé peut tomber entre deux images : quelques essais sont permis.
    for tries in range(1, 6):
        wink(); s1 = J("() => __ncp.game.step")
        if s1 != s0: break
    print("clignement vu à l'essai", tries); assert s1 == s0 + 1, (s0, s1)
    pg.screenshot(path=f"{OUT}/ncp-1.png")
    # Parallaxe : visage décalé vers la gauche de l'image, donc joueur parti vers sa droite.
    J("() => { __cam.dx = -70 }"); pg.wait_for_timeout(900)
    hx = J("() => __ncp.head.x"); print("tête à droite de", round(hx, 1), "cm"); assert hx > 1
    J("() => { __cam.dx = 0 }"); pg.wait_for_timeout(700)
    # Une erreur puis une porte entière.
    press(True); assert J("() => __ncp.game.typed") == 1
    press(False); assert J("() => __ncp.game.typed") == 1 and J("() => __ncp.game.errors") == 2 and J("() => __ncp.game.step") == s1 + 1
    for _ in range(40):
        if J("() => __ncp.game.state") != "play": break
        press(True)
    assert J("() => __ncp.game.state") == "rest"
    pg.wait_for_timeout(1500); pg.screenshot(path=f"{OUT}/ncp-2.png")
    pg.wait_for_function("() => __ncp.game.door === 2")
    # Règles dures de la porte 4 : erreur punie et touches qui bougent seules.
    assert J("() => document.querySelectorAll('#doors svg').length") == 8 and "sur 8" in pg.inner_text("#locks")
    # Chrono visible, temps écoulé puni, caméra figée relancée sans perdre la partie.
    J("() => { clearInterval(__calm); __ncp.game.step = 1; }"); assert pg.is_visible("#clock")
    J("() => { __ncp.game.left = 0.02 }"); pg.wait_for_timeout(400); assert J("() => __ncp.game.step") == 2 and "Temps" in pg.inner_text("#say")
    J("() => { __ncp.game.left = 60; document.getElementById('cam').srcObject.getTracks().forEach((t) => t.stop()); }")
    pg.wait_for_function("() => document.getElementById('say').textContent.includes('reparti')", timeout=30000); print("caméra coupée : relancée")
    J("() => { __ncp.game.left = 60; __cam.still = true; }"); pg.wait_for_function("() => document.getElementById('say').textContent.includes('relance')", timeout=30000)
    J("() => { __cam.still = false; }"); pg.wait_for_function("() => document.getElementById('say').textContent.includes('reparti')", timeout=30000); print("image figée : relancée")
    J("() => { __ncp.game.step = 2; }")
    J("() => { window.__calm = setInterval(() => { const g = __ncp.game; if (g.state === 'play') g.left = g.limit; }, 50); }")
    J("() => { const g = __ncp.game; g.door = 4; g.driftIn = 999; g.step = 2; }"); press(False); pg.wait_for_timeout(300)
    assert J("() => __ncp.game.step") == 3 and "Elle avance" in pg.inner_text("#say"), pg.inner_text("#say")
    k0 = J("() => __ncp.game.keys.join()"); J("() => { __ncp.game.driftIn = 0.01 }"); pg.wait_for_timeout(700); assert J("() => __ncp.game.keys.join()") != k0
    # Regarder ailleurs jusqu'à la prise, puis l'écran de fin avec la photo.
    J("() => { __cam.face = false; setInterval(() => { if (__ncp.mode === 'caught') __cam.face = true; }, 30); }")
    pg.wait_for_selector("#p-over:not([hidden])")
    pg.wait_for_timeout(500); pg.screenshot(path=f"{OUT}/ncp-3.png")
    over = pg.inner_text("#p-over"); print(" | ".join(over.split("\n")))
    assert "1 porte sur 8" in over and "points" in pg.inner_text("#over-score") and pg.is_visible("#photo")
    assert J("() => document.getElementById('cam').srcObject") is None, "caméra restée allumée"
    # Nom, classement du téléphone et lien de défi.
    pg.fill("#name", "Thomas"); pg.press("#name", "Enter")
    J("() => { navigator.share = async (d) => { window.__shared = d; }; }")
    pg.click("#btn-dare"); pg.wait_for_function("() => window.__shared"); link = J("() => __shared.url"); print(link, "|", J("() => __shared.text"))
    pg.click("#btn-list"); assert "Thomas" in pg.inner_text("#list"); pg.screenshot(path=f"{OUT}/ncp-4.png"); pg.click("#btn-close")
    pg.click("#btn-again"); pg.wait_for_function("() => __ncp.mode === 'play' && __ncp.game.state === 'wake'")
    pg.click("#btn-quit"); assert pg.is_visible("#p-menu") and "Record" in pg.inner_text("#best")
    pg.goto(link); pg.wait_for_timeout(800); assert "Thomas te défie" in pg.inner_text("#defi"); pg.screenshot(path=f"{OUT}/ncp-5.png")
    # Fin cachée : clignements, puis yeux fermés.
    pg.goto(base + "ne-cligne-pas/?fin"); pg.click("#btn-play"); pg.wait_for_selector("#btn-placed:not([disabled])"); pg.click("#btn-placed"); pg.wait_for_timeout(1500)
    for _ in range(10):
        if J("() => __ncp.mode") == "party": break
        wink()
    pg.wait_for_function("() => __ncp.party?.phase === 'meet'"); pg.wait_for_timeout(1500)
    for _ in range(8):
        wink()
        if J("() => __ncp.party.blinks") >= 2: break
    assert J("() => __ncp.party.phase") == "dance"
    J("() => { __ncp.party.blinks = 8 }"); pg.wait_for_timeout(900); pg.screenshot(path=f"{OUT}/ncp-6.png")
    J("() => { __ncp.party.blinks = 15 }")
    for _ in range(8):
        wink()
        if J("() => __ncp.party.phase") == "tired": break
    J("() => { __cam.closed = 1 }"); pg.wait_for_function("() => __ncp.party.phase === 'asleep'"); J("() => { __cam.closed = 0 }")
    pg.wait_for_timeout(1200); pg.screenshot(path=f"{OUT}/ncp-7.png")
    pg.wait_for_selector("#p-over:not([hidden])"); assert "8 portes sur 8" in pg.inner_text("#over-rank"); print("fin cachée complète")
    # Sons : le cri et l'ambiance sortent vraiment.
    lv = J("""async () => { const s = await import(new URL('../shared/sound.js', location.href)); const a = await import(new URL('src/audio.js', location.href));
      s.unlock(); await new Promise((r) => setTimeout(r, 300)); a.ambience(0); await new Promise((r) => setTimeout(r, 2500)); const before = s.peak();
      a.play('caught'); await new Promise((r) => setTimeout(r, 400)); return [before, s.peak()]; }""")
    print("niveau sonore avant et pendant le cri", lv); assert lv[1] > 0.2 and lv[0] < 0.05
    b.close()
assert not [e for e in errors if "INFO" not in e], errors
print("OK")
