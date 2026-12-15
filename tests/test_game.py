"""Plays the real game in headless Chromium. Run: pytest tests/"""
import json
import logging
import sys
import threading
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright
from werkzeug.serving import make_server

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from server import create_app  # noqa: E402

logging.getLogger("werkzeug").setLevel(logging.ERROR)
GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
# Steps the simulation at 30 fps; `code` runs before each step with G, S (debug hooks), input and frame index i.
STEP = """([secs, code]) => { const S = SCC, G = S.G, input = S.input; G.state = 'play';
  const f = new Function('S', 'G', 'input', 'i', code); let out;
  for (let i = 0; i < secs*30; i++) { out = f(S, G, input, i); if (out !== undefined) break; S.frame(1/30); } S.render(); return out ?? null; }"""


@pytest.fixture(scope="session")
def base(tmp_path_factory):
    srv = make_server("127.0.0.1", 0, create_app(tmp_path_factory.mktemp("db") / "t.db"), threaded=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_port}"
    srv.shutdown()


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(args=GL)
        yield b
        b.close()


def open_game(browser, base, **ctx):
    page = browser.new_context(**({"viewport": {"width": 800, "height": 450}} | ctx)).new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.on("console", lambda m: page.errors.append(m.text) if m.type == "error" else None)
    page.goto(base + "/?debug=manual")
    page.wait_for_function("window.SCC", timeout=60000)
    return page


@pytest.fixture
def page(browser, base):
    p = open_game(browser, base)
    p.evaluate("SCC.start()")
    p.run = lambda secs, code="": p.evaluate(STEP, [secs, code])
    yield p
    assert p.errors == []
    p.context.close()


# clears traffic and puts the player in a given car on an empty stretch of road
CAR = "if (i === 0) { G.me.hp = 100; const c = S.newCar('%s', -310, -248+3.3, Math.PI/2); G.me.x = c.x; G.me.z = c.z+2.2; input.use = true; } "


def test_walk_and_jump(page):
    r = page.run(3, "if (i === 0) G.x0 = [G.me.x, G.me.z]; input.f = 1; G.cam.yaw = 0; if (i === 20) input.jump = true; G.top = Math.max(G.top||0, G.me.y); if (i === 60) return [Math.hypot(G.me.x-G.x0[0], G.me.z-G.x0[1]), G.top]")
    assert r[0] > 5 and r[1] > 0.8


@pytest.mark.parametrize("kind", ["mule", "shiv", "breadbox", "hauler", "plow", "cruiser", "tacvan", "apc", "tank"])
def test_every_vehicle_drives(page, kind):
    r = page.run(4, CAR % kind + "if (i > 2) input.f = 1; if (i === 100) return [G.me.car?.type, Math.hypot(G.me.vx, G.me.vz)]")
    assert r[0] == kind and r[1] > 6


def test_steering_right_turns_right(page):
    r = page.run(3, CAR % "mule" + "if (i > 2) input.f = 1; if (i === 40) G.h0 = G.me.car.h; if (i > 40) input.s = 1; if (i === 55) return G.me.car.h-G.h0")
    assert r < -0.1


def test_city_stays_solid(page):
    """Nobody should end up inside a building or over the sea wall after a lot of chaos."""
    bad = page.run(25, CAR % "shiv" + "if (i > 2) { input.f = 1; input.s = Math.sin(i/13); } G.me.hp = 100; if (G.me.car) { G.me.car.hp = 85; G.me.car.burn = 0; } if (i === 740) return S.W.colliders.filter(c => [...G.cars, ...G.peds].some(p => p.y < c.h && p.x > c.x0+.5 && p.x < c.x1-.5 && p.z > c.z0+.5 && p.z < c.z1-.5)).length")
    assert bad == 0


def test_shooting_raises_heat_and_score(page):
    r = page.run(8, "if (i === 0) { S.give('smg', 300); S.selectWeapon(0, 2); } const t = G.peds.filter(p => p !== G.me && !p.dead).sort((a, b) => Math.hypot(a.x-G.me.x, a.z-G.me.z)-Math.hypot(b.x-G.me.x, b.z-G.me.z))[0]; if (t) { t.x = G.me.x; t.z = G.me.z+6; G.cam.yaw = 0; G.cam.pitch = -.05; input.fire = true; } G.me.hp = 100; if (G.mayhem > 100 && G.level > 0) return [G.mayhem, G.level]")
    assert r and r[1] >= 1


def test_heat_escalates_then_cools(page):
    r = page.run(40, "if (i === 0) S.crime(700); G.me.hp = 100; G.seenU ||= new Set(); G.cars.forEach(c => { if (c.driver === 'law') G.seenU.add(c.type); if (c.driver === 'gang') G.seenU.add('gang'); }); if (G.heli) G.seenU.add('heli'); if (G.seenU.size >= 5) return [...G.seenU]")
    assert {"tank", "apc", "tacvan", "heli", "gang"} <= set(r)
    r = page.run(1, "S.cool(); return G.level")
    assert r == 5


def test_enemy_shell_is_survivable_and_camera_stays_outside_cars(page):
    r = page.run(2, "if (i === 0) { S.explode(G.me.x+1, 0, G.me.z, 8, 170, {}); G.h1 = G.me.hp; const c = S.newCar('apc', G.me.x, G.me.z+5, 0); G.cam.yaw = Math.PI; } if (i === 20) return [G.h1, G.camera.position.y]")
    assert 0 < r[0] < 60 and r[1] > 1


def test_death_and_respawn(page):
    page.run(5, "if (i === 0) { G.mayhem = 1234; S.explode(G.me.x, 0, G.me.z, 8, 900, null); }")
    page.wait_for_selector("#over:not([hidden])", timeout=8000)
    assert "1,234" in page.inner_text("#overstats")
    page.fill("#initials", "Tester")
    page.click("#scoreform button")
    page.click("#again")
    assert page.evaluate("[SCC.G.me.hp, SCC.G.level, SCC.G.mayhem, SCC.G.state]") == [100, 0, 0, "play"]
    page.wait_for_function("fetch('api/scores').then(r => r.json()).then(l => l.some(s => s.name === 'TESTER' && s.score === 1234))")


def test_level_one_is_an_arrest(page):
    r = page.run(60, "if (i === 0) S.crime(25); if (G.level === 1) G.seen = G.clock; if (G.me.dead) return G.how")
    assert r == "busted"


def test_respray_clears_heat(page):
    r = page.run(6, "if (i === 0) { const r = S.W.places.respray[0], c = S.newCar('mule', r[0], r[1], 0); c.hp = 50; G.me.x = c.x+2; G.me.z = c.z; G.cash = 500; S.crime(100); input.use = true; } if (i === 60) return [G.level, G.cash, G.me.car?.hp]")
    assert r == [0, 350, 100]


def test_every_contract_starts_and_one_pays(page):
    kinds = page.run(1, "const out = []; for (let k = 0; k < 40; k++) { const p = G.phones[0]; G.me.x = p.x; G.me.z = p.z; G.me.car = null; G.contract = null; input.use = true; S.frame(.02); if (G.contract) out.push(G.contract.kind); } return [...new Set(out)].sort()")
    assert kinds == ["courier", "gang", "heat", "steal"]
    r = page.run(30, "if (i === 0) { G.contract = { kind: 'courier', title: 'T', text: '', n: 2, time: 30, pay: 400, x: G.me.x, z: G.me.z }; G.c0 = G.cash; } if (!G.contract) return G.cash-G.c0; G.me.x = G.contract.x; G.me.z = G.contract.z")
    assert r >= 400


def test_simulation_is_cheap_enough(page):
    ms = page.run(16, "if (i === 0) S.crime(700); G.me.hp = 100; if (i === 360) G.t0 = performance.now(); if (i === 420) return (performance.now()-G.t0)/60")
    print("ms per simulated frame at max heat:", ms)
    assert ms < 12


def test_menus_settings_and_news(browser, base):
    p = open_game(browser, base)
    for panel in ("news", "settings", "controls", "scores"):
        p.click(f"#menu [data-panel={panel}]")
        assert p.is_visible("#" + panel)
        if panel == "news":
            assert json.loads((ROOT / "changelog.json").read_text())[0]["title"] in p.inner_text("#newslist")
        if panel == "settings":
            p.select_option("#s-gfx", "0")
        p.click(f"#{panel} .back")
    p.reload()
    p.wait_for_function("window.SCC")
    assert p.input_value("#s-gfx") == "0"
    assert p.errors == []


def test_phone_layout(browser, base):
    p = open_game(browser, base, viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    boxes = p.evaluate("[...document.querySelectorAll('#menu h1, #menu button')].map(e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; })")
    assert min(b[0] for b in boxes) >= 0 and max(b[1] for b in boxes) <= 390
    p.evaluate("SCC.start()")
    assert p.is_visible("#stick") and not p.is_visible("#rotate")
    box = p.locator("#stick").bounding_box()
    p.evaluate("""([x, y]) => { const s = document.getElementById('stick'); s.setPointerCapture = () => {}; const o = t => new PointerEvent(t, { pointerId: 5, clientX: x, clientY: y }); s.onpointerdown(o('pointerdown')); }""", [box["x"] + 65, box["y"] + 10])
    assert p.evaluate("SCC.input.f") > 0.8
    p.evaluate("document.fullscreenElement && document.exitFullscreen()")
    p.wait_for_function("!document.fullscreenElement")
    p.set_viewport_size({"width": 390, "height": 844})
    assert p.is_visible("#rotate")
    assert p.errors == []


def test_server_api_rejects_junk_and_hides_files(tmp_path):
    c = create_app(tmp_path / "s.db").test_client()
    for bad in (None, [], {"name": "A"}, {"name": "A", "score": -1}, {"name": "A", "score": True}, {"name": 4, "score": 4}, {"name": "A", "score": 10**12}):
        assert c.post("/api/scores", json=bad).status_code == 400
    assert c.post("/api/scores", json={"name": "  ", "score": 5}).status_code == 201
    assert c.get("/api/scores").json == [{"name": "COLE", "score": 5}]
    for path in ("/server.py", "/.git/config", "/scores.db", "/js/../server.py"):
        assert c.get(path).status_code == 404
