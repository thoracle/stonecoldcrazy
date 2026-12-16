"""Plays the real game in headless Chromium. Run: pytest tests/"""
import json
import logging
import re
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
    r = page.run(40, "if (i === 0) S.crime(900); G.me.hp = 100; G.seenU ||= new Set(); G.cars.forEach(c => { if (c.driver === 'law') G.seenU.add(c.type); if (c.driver === 'gang') G.seenU.add('gang'); }); if (G.heli) G.seenU.add('heli'); if (G.seenU.size >= 5) return [...G.seenU]")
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
    ms = page.run(16, "if (i === 0) S.crime(900); G.me.hp = 100; if (i === 360) G.t0 = performance.now(); if (i === 420) return (performance.now()-G.t0)/60")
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


# ---------------------------------------------------------------- edge cases
LOOP = "const { G, W, input } = SCC, f = (n, c = () => {}) => { for (let i = 0; i < n; i++) { G.state = 'play'; G.me.hp = 100; c(i); SCC.frame(1/30); } };"


@pytest.mark.parametrize("seed", range(6))
def test_fuzz_never_reaches_an_impossible_state(page, seed):
    bad = page.evaluate("""seed => { let s = seed*7919+1; Math.random = () => { s = (s*1664525+1013904223) >>> 0; return s/4294967296; };
      const { G, W, input } = SCC, R = Math.random, T = ['mule', 'shiv', 'breadbox', 'hauler', 'plow', 'cruiser', 'tacvan', 'apc', 'tank'], bad = [];
      for (let i = 0; i < 2400; i++) { G.state = 'play';
        if (i%400 === 0) { const c = W.colliders[Math.floor(R()*W.colliders.length)]; if (G.me.car) { G.me.car.driver = null; G.me.car = null; } G.me.x = c.x0-3; G.me.z = c.z0-3; SCC.newCar(T[Math.floor(R()*9)], c.x0-3, c.z0-5.5, R()*6); SCC.give('rocket', 9); SCC.give('smg', 300); if (R() < .5) SCC.crime(R()*700); }
        if (i%20 === 0) { input.f = Math.floor(R()*3)-.6; input.s = Math.floor(R()*3)-1; input.jump = R() < .2; input.fire = R() < .4; input.fireP = true; if (R() < .15) input.use = true; if (R() < .2) SCC.selectWeapon(1); G.cam.yaw += R()*2-1; }
        if (G.me.hp < 50 && R() < .9) G.me.hp = 100; SCC.frame(i%97 === 0 ? .1 : 1/30);
        for (const o of [...G.cars, ...G.peds]) { if (![o.x, o.y, o.z, o.vx, o.vz, o.h].every(Number.isFinite)) bad.push('nan'); if (Math.abs(o.x) > 893 || Math.abs(o.z) > 893 || o.y < -.5 || o.y > 40) bad.push('off map'); if (!o.dead && W.colliders.some(c => o.y < c.h && o.x > c.x0+.3 && o.x < c.x1-.3 && o.z > c.z0+.3 && o.z < c.z1-.3)) bad.push('in wall '+(o.type || o.kind)); }
        const p = G.camera.position; if (W.colliders.some(c => p.y < c.h && p.x > c.x0+.05 && p.x < c.x1-.05 && p.z > c.z0+.05 && p.z < c.z1-.05)) bad.push('camera in wall');
        if (G.me.car && (G.me.car.gone || G.me.car.wreck)) bad.push('ghost car'); if (G.me.dead && G.me.deadT > 1) SCC.respawn(); }
      return bad; }""", seed)
    assert bad == []


def test_getting_out_beside_any_wall(page):
    r = page.evaluate("() => {" + LOOP + """ let n = 0, bad = 0; for (const c of W.colliders.filter((_, i) => i%23 === 0)) for (const h of [0, Math.PI]) {
      const v = SCC.newCar('mule', c.x1+1.15, (c.z0+c.z1)/2, h), m = G.me; m.car = v; v.driver = 'me'; f(2); input.use = true; f(4); n++;
      if (m.car || W.colliders.some(q => m.x > q.x0 && m.x < q.x1 && m.z > q.z0 && m.z < q.z1) || Math.abs((m.x-v.x)*Math.sin(v.h)+(m.z-v.z)*Math.cos(v.h)) < v.s.len/2-.05 && Math.abs((m.x-v.x)*Math.cos(v.h)-(m.z-v.z)*Math.sin(v.h)) < v.s.wid/2-.05) bad++;
      m.car = null; v.gone = true; G.scene.remove(v.m.root); G.cars = G.cars.filter(q => q !== v); } return [n, bad]; }""")
    assert r[0] > 100 and r[1] == 0


def test_boxed_in_player_climbs_out_of_the_roof(page):
    r = page.evaluate("() => {" + LOOP + """ const x = -310, z = -248, v = SCC.newCar('mule', x, z, 0); for (const s of [-1, 1]) SCC.newCar('apc', x+s*2.45, z, 0).parked = true; for (const s of [-1, 1]) SCC.newCar('apc', x, z+s*4.1, Math.PI/2).parked = true;
      G.me.car = v; v.driver = 'me'; input.use = true; f(2); const up = G.me.y; f(60, () => { input.f = 1; }); return [up, !!G.me.car, Number.isFinite(G.me.x)]; }""")
    assert r[0] > 1 and r[1:] == [False, True]


def test_restart_gives_an_identical_clean_start(page):
    runs = page.evaluate("() => {" + LOOP + """ const out = []; for (let k = 0; k < 6; k++) { SCC.crime(700); SCC.give('rocket', 5); SCC.selectWeapon(0, 5); G.cash = 9999;
      f(90, i => { input.fire = input.fireP = i%30 === 0; input.f = 1; if (i === 10) input.use = true; }); SCC.restart(); SCC.render();
      out.push([G.cars.length, G.peds.length, G.shots.length, G.level, G.cash, G.mayhem, G.me.w, !!G.heli, !!G.contract, G.me.x, G.me.z, G.scene.children.length].join()); } return out; }""")
    assert len(set(runs)) == 1


def test_respawn_drops_live_ordnance(page):
    assert page.evaluate("() => {" + LOOP + " SCC.give('grenade', 9); SCC.selectWeapon(0, 4); f(50, () => { input.fire = input.fireP = true; }); const n = G.shots.length; SCC.respawn(); return [n > 0, G.shots.length, G.hurtT]; }") == [True, 0, 0]


def test_graphics_memory_levels_off(page):
    r = page.evaluate("() => {" + LOOP + " const go = () => { for (let k = 0; k < 10; k++) { for (const t of ['cash', 'health', 'smg']) SCC.drop(t, G.me.x+3, G.me.z, 1); SCC.crime(700); f(12); SCC.explode(G.me.x+12, 0, G.me.z, 8, 400, G.me); f(8); SCC.render(); SCC.respawn(); } return SCC.info.memory.geometries; }; go(); go(); const a = go(); go(); return [a, go()]; }")
    assert r[1] - r[0] < 25


def test_menu_buttons_restart_quit_continue_and_over(page):
    page.evaluate("SCC.Cd.S.look = { ...SCC.Cd.DEFAULT_LOOK }; SCC.G.cash = 5000; SCC.G.mayhem = 77; SCC.pause()")
    page.click("#quit")
    assert page.inner_text("#play") == "Continue"
    page.click("#play")
    assert page.evaluate("[SCC.G.state, SCC.G.cash]") == ["play", 5000]
    page.evaluate("SCC.pause()")
    page.click("#restart")
    assert page.evaluate("[SCC.G.state, SCC.G.cash, SCC.G.mayhem, SCC.G.best]") == ["play", 5000, 0, 77]
    page.evaluate("SCC.G.me.safe = 0; SCC.explode(SCC.G.me.x, 0, SCC.G.me.z, 8, 900, null)")
    page.click("#tomenu", timeout=8000)
    page.click("#play")
    assert page.evaluate("[SCC.G.state, SCC.G.me.dead, SCC.G.me.hp]") == ["play", False, 100]


@pytest.mark.parametrize("key,value", [("settings", '"x"'), ("settings", '{"sound":"abc","gfx":9,"sens":null}'), ("settings", "{bad"), ("scores", '{"a":1}'), ("scores", "[null,5]"), ("best", '"lol"'), ("save", "{bad"), ("save", '{"v":1,"cards":{"nope":1,"snubnose":null},"cars":[null,{"type":"mule","parts":"x"}],"cash":"lots","market":{"list":[{}]},"look":{"skin":7}}')])
def test_damaged_saves_do_not_break_the_game(browser, base, key, value):
    p = open_game(browser, base)
    p.route("**/api/scores", lambda r: r.fulfill(status=404, body=""))
    p.evaluate("([k, v]) => localStorage.setItem('scc.'+k, v)", [key, value])
    p.reload()
    p.wait_for_function("window.SCC")
    p.click("#menu [data-panel=scores]")
    p.wait_for_function("document.getElementById('board').textContent.includes('No scores')")
    p.click("#scores .back")
    p.click("#play")
    if p.is_visible("#creator"):
        p.click("#cr-done")
    assert p.evaluate("SCC.frame(.03); Number.isFinite(SCC.G.best) && Number.isFinite(SCC.G.cash)")
    assert [e for e in p.errors if "404" not in e] == []
    p.context.close()


def test_survives_losing_the_graphics_context(page):
    r = page.evaluate("async () => {" + LOOP + """ const cv = SCC.renderer.domElement, gl = SCC.renderer.getContext(), x = gl.getExtension('WEBGL_lose_context');
      const ev = n => new Promise((ok, no) => { cv.addEventListener(n, () => setTimeout(ok, 0), { once: true }); setTimeout(() => no(new Error('no '+n)), 10000); });
      f(3); SCC.render(); const before = SCC.info.render.calls; let w = ev('webglcontextlost'); x.loseContext(); await w; f(3); SCC.render();
      w = ev('webglcontextrestored'); x.restoreContext(); await w; f(3); SCC.render(); return [gl.isContextLost(), before, SCC.info.render.calls, gl.getError()]; }""")
    assert r[0] is False and r[1] > 50 and r[2] > 50 and r[3] == 0


def test_file_versions_match_the_changelog():
    html = (ROOT / "index.html").read_text()
    latest = json.loads((ROOT / "changelog.json").read_text())[0]["version"]
    versions = re.findall(r"\?v=([\d.]+)", html)
    assert len(versions) == 1 + len(list((ROOT / "js").glob("*.js"))) and set(versions) == {latest}


# ---------------------------------------------------------- cards and garage
def test_creator_saves_and_survives_reload(browser, base):
    p = open_game(browser, base)
    p.click("#play")
    p.fill("#cr-name", "Frosty")
    for o in ("body:f", "hs:long", "hair:#3fb6c9", "eyes:#4f7d4a", "fh:none"):
        p.click(f'[data-o="{o}"]')
        assert p.get_attribute(f'[data-o="{o}"]', "aria-pressed") == "true"
    p.click("#cr-done")
    assert p.evaluate("SCC.G.state") == "play"
    p.reload()
    p.wait_for_function("window.SCC")
    assert p.evaluate("(({ name, body, hs, hair }) => [name, body, hs, hair])(SCC.Cd.S.look)") == ["Frosty", "f", "long", "#3fb6c9"]
    p.click("#play")
    assert not p.is_visible("#creator") and p.evaluate("SCC.G.state") == "play"
    assert p.errors == []
    p.context.close()


def test_copies_and_cash_level_a_card(page):
    r = page.evaluate("""() => { const C = SCC.Cd, id = 'fur_hat', out = []; C.S.cash = 100; out.push(C.addCard(id), C.addCard(id)); out.push(C.levelUp(id)); C.addCard(id); const a = C.cardFx(id).hp; out.push(C.levelUp(id)); const s = C.S.cards[id]; out.push(s.lv, s.n, C.S.cash, C.cardFx(id).hp > a, C.levelUp(id));
      C.S.cash = 1e6; C.addCard(id, 999); while (C.levelUp(id)); out.push(C.S.cards[id].lv, C.need(id)); return out; }""")
    assert r == [True, False, False, True, 2, 0, 0, True, False, 10, None]


def test_stats_never_pass_their_caps(page):
    assert page.evaluate("""() => { const C = SCC.Cd; for (const id of C.IDS) { C.addCard(id); C.S.cards[id].lv = 10; } const g = C.sum(C.IDS); return Object.keys(C.STATS).filter(s => g[s] > C.STATS[s].max+1e-9); }""") == []


def test_gear_changes_the_player(page):
    r = page.evaluate("""() => { const C = SCC.Cd, m = SCC.G.me, a = m.max; C.addCard('yeti_coat'); C.wear('yeti_coat'); const b = m.max; C.takeOff('coat'); return [a, b > a, m.max === a, m.hp <= m.max]; }""")
    assert r == [100, True, True, True]


def test_jacked_car_kept_fitted_moved_and_lost(page):
    r = page.evaluate("() => {" + LOOP + """ const C = SCC.Cd, g = W.places.garage[0], out = {}; C.S.cash = 5000; const v = SCC.newCar('hauler', g[0], g[1], 0); G.me.x = g[0]+3; G.me.z = g[1]; G.me.car = v; v.driver = 'me'; f(2);
      out.kept = SCC.keepCar(); out.paid = 5000-C.S.cash; const rec = C.S.cars[0], top = v.s.acc; C.addCard('angry_six'); C.fitPart(rec, 0, 'angry_six'); out.faster = v.s.acc > top;
      const two = C.addCar('firstcar', '#c4553f'); C.fitPart(two, 0, 'angry_six'); out.moved = [rec.parts[0], two.parts[0]]; out.back = v.s.acc === top; C.fitPart(rec, 0, 'angry_six');
      v.hp = -1; v.burn = .01; G.me.car = null; G.me.x += 40; f(3); out.lost = !C.S.cars.includes(rec); out.card = !!C.S.cards.angry_six; out.free = !C.carOf('angry_six'); return out; }""")
    assert r == {"kept": True, "paid": 1200, "faster": True, "moved": [None, "angry_six"], "back": True, "lost": True, "card": True, "free": True}


def test_garage_refuses_police_cars(page):
    assert page.evaluate("() => { const { G, W } = SCC, g = W.places.garage[0], v = SCC.newCar('cruiser', g[0], g[1], 0); SCC.Cd.S.cash = 99999; G.me.car = v; v.driver = 'me'; return [SCC.keepCar(), SCC.Cd.S.cars.length]; }") == [False, 0]


def test_job_pays_cards_and_street_guns_are_cards(page):
    r = page.run(6, "if (i === 0) { G.n0 = Object.values(S.Cd.S.cards).reduce((a, c) => a+c.n+1, 0); G.contract = { kind: 'courier', npc: 'sprocket', title: 'T', text: '', n: 1, time: 30, pay: 400, x: G.me.x, z: G.me.z }; } if (i === 20) return [Object.values(S.Cd.S.cards).reduce((a, c) => a+c.n+1, 0) > G.n0, S.Cd.S.npc.sprocket]")
    assert r == [True, 1]
    r = page.run(2, "if (i === 0) S.drop('smg', G.me.x, G.me.z, 30, false, 'chatterbox'); if (i === 20) return [!!S.Cd.S.cards.chatterbox, S.Cd.S.fit.long, S.Cd.S.ammo.smg > 0]")
    assert r == [True, "chatterbox", True]


def test_dying_costs_cash_but_never_cards(page):
    r = page.run(4, "if (i === 0) { S.Cd.addCard('last_word'); G.cash = 1000; G.me.safe = 0; S.explode(G.me.x, 0, G.me.z, 8, 900, null); } if (i === 60) { S.respawn(); return [G.cash, !!S.Cd.S.cards.last_word, S.Cd.S.fit.sidearm]; }")
    assert r == [900, True, "snubnose"]


def test_card_screens_by_hand(page):
    page.evaluate("() => { const C = SCC.Cd; C.S.cash = 9000; C.addCard('fur_hat', 5); C.addCard('getaway_sneakers'); C.addCar('hauler', '#e0b14e'); C.addCard('tired_four', 3); SCC.frame(.03); }")
    page.keyboard.press("g")
    assert page.evaluate("[SCC.G.state, !!document.pointerLockElement]") == ["cards", False]
    page.click("[data-slot=head]")
    page.click("#cbody .tile[data-id=fur_hat]")
    assert page.evaluate("SCC.Cd.S.fit.head") == "fur_hat"
    page.click("[data-tab=garage]")
    page.click("[data-part=engine]")
    page.click("#cbody .tile[data-id=tired_four]")
    assert page.evaluate("SCC.Cd.S.cars[0].parts[0]") == "tired_four"
    page.click("[data-tab=dex]")
    page.click("#cbody .tile[data-id=fur_hat]")
    page.click("#levelup")
    assert page.evaluate("SCC.Cd.S.cards.fur_hat.lv") == 2
    page.click("#sheet .x")
    unknown = page.locator("#cbody .tile.unk").first
    assert "???" in unknown.inner_text()
    page.click("[data-tab=market]")
    page.evaluate("SCC.Cd.S.market.list[0].price = 50")
    page.click("[data-tab=market]")
    page.locator("#cbody .deal .go").first.click()
    assert page.evaluate("SCC.Cd.S.cash") < 9000
    page.locator("#cbody .deal button", has_text="List for").first.click()
    assert page.evaluate("SCC.Cd.S.sells.length") == 1
    page.keyboard.press("Escape")
    assert page.evaluate("SCC.G.state") == "play"


def test_buying_a_car_at_the_lot(page):
    page.evaluate("() => { const { G, W } = SCC, l = W.places.lot[0]; G.cash = 2000; G.me.x = l[0]; G.me.z = l[1]; SCC.frame(.02); SCC.input.use = true; SCC.frame(.02); }")
    page.click("[data-buy=mule]")
    assert page.evaluate("[SCC.G.cash, SCC.Cd.S.cars.length, SCC.G.me.car.own.type, SCC.G.state]") == [800, 1, "mule", "play"]


def test_nitro_boosts(page):
    r = page.evaluate("() => {" + LOOP + """ const C = SCC.Cd, go = nitro => { const rec = C.addCar('shiv', '#c4553f'); if (nitro) { C.addCard('angry_nitro'); C.fitPart(rec, 3, 'angry_nitro'); } SCC.driveOut(rec, [-310, -244.7]); G.me.car.h = Math.PI/2; input.f = 1; input.sprint = true; f(30); return Math.hypot(G.me.vx, G.me.vz); }; return [go(false), go(true)]; }""")
    assert r[1] > r[0]+3


# ------------------------------------------------- points in the air, beacons
def test_points_fly_off_and_add_up_to_the_score(page):
    r = page.evaluate("() => {" + LOOP + """ const seen = {}, c = SCC.newCar('hauler', G.me.x+3, G.me.z, 0); c.driver = 'civ'; input.use = true; SCC.frame(.02);
      const p = G.pops.find(q => q.label === 'CARJACKED'), el = document.querySelector('#pops .on'); const out = [!!p, p && p.n === G.mayhem, el && el.textContent];
      f(60); out.push(G.pops.length, document.querySelectorAll('#pops .on').length); return out; }""")
    assert r == [True, True, "+50CARJACKED", 0, 0]


def test_points_survive_a_pile_up_and_clear_on_restart(page):
    r = page.evaluate("() => {" + LOOP + """ for (let i = 0; i < 30; i++) { const v = SCC.newCar('mule', G.me.x+40+i%6*5, G.me.z+Math.floor(i/6)*6, 0); v.by = G.me; v.hp = -1; v.burn = .01; }
      f(4); const n = G.pops.length, bad = [...document.querySelectorAll('#pops .on')].some(e => /NaN|undefined/.test(e.style.transform+e.textContent)); SCC.restart(); SCC.frame(.02); return [n > 0 && n <= 16, bad, G.pops.length, G.mayhem]; }""")
    assert r == [True, False, 0, 0]


def test_beacons_mark_jobs_then_the_goal(page):
    r = page.evaluate("() => {" + LOOP + """ const q = G.phones.find(p => p.npc); G.me.x = q.x; G.me.z = q.z+1; f(2); const out = [q.beacon.root.visible, SCC.goal.root.visible];
      G.contract = { kind: 'courier', npc: q.npc, title: 'T', text: '', n: 3, time: 60, pay: 100, x: q.x+400, z: q.z }; f(2); const g = SCC.goal.root; out.push(g.visible, Math.round(g.position.x-q.x), G.phones.some(p => p.beacon.root.visible)); G.contract = null; f(1); out.push(g.visible, q.beacon.root.visible); return out; }""")
    assert r == [True, False, True, 400, False, False, True]


def test_people_can_drop_any_card(page):
    r = page.evaluate("() => {" + LOOP + """ const { Cd, LOOT } = SCC, total = () => Object.values(Cd.S.cards).reduce((a, c) => a+c.n+1, 0), kill = () => { for (const p of G.peds) if (p !== G.me) { p.x = G.me.x+2; p.z = G.me.z; } SCC.explode(G.me.x+2, 0, G.me.z, 6, 900, null); };
      const cards = () => G.pickups.filter(p => p.kind === 'card'), out = []; G.me.safe = 1e9; f(20); Object.assign(LOOT, { civ: 0, law: 0, gang: 0 }); kill(); out.push(cards().length); f(60);
      Object.assign(LOOT, { civ: 1, law: 1, gang: 1 }); kill(); const n = cards().length, t = total(); out.push(n > 0, cards().every(p => Cd.CARDS[p.card])); const q = cards()[0]; G.me.x = q.x; G.me.z = q.z; f(2); out.push(total() > t, cards().length < n); return out; }""")
    assert r == [0, True, True, True, True]


# ------------------------------------------------------------ camera, iOS taps
CAM_WALK = """(seed)=>{let q=seed;Math.random=()=>(q=(q*16807)%2147483647)/2147483647;const{G,W,input}=SCC,cam=G.camera,P=cam.position;SCC.start();let big=0,n=0,inW=0,jump=0,hid=0,worst=0,tight=0,flick=0,lv=true;
 const cs=W.colliders.filter(c=>c.h>5&&c.x1-c.x0>6&&Math.abs(c.x0)<700&&Math.abs(c.z0)<700);
 for(let k=0;k<40;k++){const c=cs[Math.floor(Math.random()*cs.length)];G.me.car=null;G.me.x=c.x0-.6;G.me.z=c.z0-.6;G.cam.yaw=Math.random()*6.28;G.cam.pitch=-.12;for(const v of G.cars)v.gone||(Math.hypot(v.x-G.me.x,v.z-G.me.z)<9&&(v.x+=40));
  let t=0,px,pz,py,mx,mz;for(let i=0;i<150;i++){G.state='play';G.me.hp=100;G.level=G.heat=0;input.f=i%50<35?1:0;input.s=i%70<20?1:i%70>50?-1:0;if(i%60<25)SCC.look((k%2?1:-1)*.05,0);SCC.frame(1/60);
   if(i>20){const d=Math.max(0,Math.hypot(P.x-px,P.y-py,P.z-pz)-Math.hypot(G.me.x-mx,G.me.z-mz));n++;if(d>.45){jump++;if(d>1.5)big++;}worst=Math.max(worst,d);if(W.colliders.some(c=>P.y<c.h&&P.x>c.x0-.02&&P.x<c.x1+.02&&P.z>c.z0-.02&&P.z<c.z1+.02))inW++;else if(W.colliders.some(c=>P.y<c.h&&P.x>c.x0-.2&&P.x<c.x1+.2&&P.z>c.z0-.2&&P.z<c.z1+.2))tight++;const vis=G.me.m.root.visible;if(!vis)hid++;if(vis!==lv)flick++;lv=vis}
   px=P.x;py=P.y;pz=P.z;mx=G.me.x;mz=G.me.z}}
 return{frames:n,inWall:inW,within20cm:tight,jumps:jump,worst:+worst.toFixed(2),hidden:hid,flicker:flick,big}}"""
CAM_DRIVE = """()=>{const{G,W,input}=SCC,P=G.camera.position;SCC.restart();let n=0,big=0,inW=0;const cs=W.colliders.filter(c=>c.h>5&&c.x1-c.x0>6&&Math.abs(c.x0)<700&&Math.abs(c.z0)<700);let q=5;Math.random=()=>(q=(q*16807)%2147483647)/2147483647;
 for(let k=0;k<16;k++){const c=cs[Math.floor(Math.random()*cs.length)];for(const v of G.cars)if(v!==G.me.car)v.x+=60;const v=SCC.newCar('mule',c.x0-3,c.z0-3,Math.random()*6.28);G.me.car=v;v.driver='me';let px,py,pz,mx,mz;for(let i=0;i<200;i++){G.state='play';G.me.hp=100;v.hp=500;G.level=G.heat=0;input.f=i%80<60?1:-1;input.s=i%50<25?1:-1;SCC.frame(1/60);if(G.me.car!==v)break;
  if(i>20){const d=Math.max(0,Math.hypot(P.x-px,P.y-py,P.z-pz)-Math.hypot(G.me.x-mx,G.me.z-mz));n++;if(d>1.5)big++;if(W.colliders.some(c=>P.y<c.h&&P.x>c.x0&&P.x<c.x1&&P.z>c.z0&&P.z<c.z1))inW++}px=P.x;py=P.y;pz=P.z;mx=G.me.x;mz=G.me.z}G.me.car=null;v.driver=null}return{drive:n,big,inW}}"""


def test_camera_beside_walls_and_corners(page):
    r = page.evaluate(CAM_WALK, 222)
    assert r["inWall"] == 0
    assert r["big"] <= r["frames"]*.002, r
    assert r["hidden"] <= r["frames"]*.01, r


def test_camera_in_a_car_among_buildings(page):
    r = page.evaluate(CAM_DRIVE)
    assert r["drive"] > 1000 and r["inW"] == 0 and r["big"] <= 6, r


def test_crosshair_stays_true_with_back_to_a_wall(page):
    assert page.evaluate("() => {" + LOOP + """ const c = W.colliders.find(c => c.h > 9 && c.x1-c.x0 > 8 && c.z1-c.z0 > 8 && Math.abs(c.x0) < 600 && Math.abs(c.z0) < 600), V = G.camera.position.clone();
      f(40, () => { G.me.x = c.x0-.6; G.me.z = (c.z0+c.z1)/2; G.cam.yaw = -Math.PI/2; G.cam.pitch = 0; G.me.aimT = 1; }); G.camera.getWorldDirection(V); return Math.abs(V.y) < .02; }""")


def test_taps_on_the_game_never_reach_the_browser(browser, base):
    p = open_game(browser, base, viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    p.evaluate("SCC.Cd.S.look = { ...SCC.Cd.DEFAULT_LOOK }")
    r = p.evaluate("""() => { SCC.start(); const hit = (s, t) => !document.querySelector(s).dispatchEvent(new Event(t, { bubbles: true, cancelable: true }));
      const ta = s => getComputedStyle(document.querySelector(s)).touchAction; return [hit('.t-fire', 'touchstart'), hit('.t-fire', 'touchend'), hit('#look', 'touchend'), hit('#stick', 'touchstart'), hit('#play', 'touchend'), hit('#play', 'gesturestart'), ta('.t-fire'), ta('#play'), ta('#cbody')]; }""")
    assert r == [True, True, True, True, False, True, "none", "manipulation", "pan-y"]
    p.tap(".t-sprint")
    assert p.evaluate("SCC.input.sprint")
    p.context.close()


def test_sound_recovers_from_an_interruption(browser, base):
    ctx = browser.new_context()
    ctx.add_init_script("""const A = window.AudioContext; window.made = []; window.AudioContext = class extends A { constructor() { super(); made.push(this); } get state() { return this.stuck || super.state; } resume() { return this.stuck ? Promise.reject(new Error('no')) : super.resume(); } };""")
    p = ctx.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(base + "/?debug=manual")
    p.wait_for_function("window.SCC")
    p.evaluate("SCC.Cd.S.look = { ...SCC.Cd.DEFAULT_LOOK }")
    p.click("#play")
    p.wait_for_function("made[0].state === 'running'")
    p.evaluate("made[0].stuck = 'interrupted'; dispatchEvent(new Event('focus'))")
    p.wait_for_timeout(100)
    assert p.evaluate("made.length") == 1  # no tap yet, so no new context
    p.keyboard.press("h")
    p.wait_for_function("made.length === 2 && made[1].state === 'running'")
    p.evaluate("SCC.pause()")
    p.wait_for_function("made[1].state === 'suspended'")
    p.keyboard.press("h")
    p.wait_for_timeout(200)
    assert p.evaluate("[made.length, made[1].state]") == [2, "suspended"]  # paused on purpose stays quiet
    p.click("#resume")
    p.wait_for_function("made[1].state === 'running'")
    assert errors == []
    ctx.close()


def test_home_screen_files_are_served(page, base):
    r = page.evaluate("""async () => { const u = new URL(document.querySelector('link[rel=manifest]').href), m = await (await fetch(u)).json(), out = [new URL(m.start_url, u).pathname, m.orientation];
      for (const i of [...m.icons.map(i => new URL(i.src, u)), document.querySelector('link[rel=apple-touch-icon]').href]) { const b = await createImageBitmap(await (await fetch(i)).blob()); out.push(b.width); } return out; }""")
    assert r == ["/", "landscape", 180, 512, 180]


# ------------------------------------------------------------------- shooting
# an empty park, one target straight ahead and off by `a` radians, at distance d
RANGE = LOOP + """ const clear = () => { for (const p of G.peds) if (p !== G.me) p.x += 500; for (const c of G.cars) c.x += 500; }, stage = (kind, a, d, assist) => { SCC.restart(); SCC.give('pistol', 99); SCC.selectWeapon(0, 1); G.assist = assist; G.contract = null; f(8, clear); G.cam.yaw = 2.6; G.cam.pitch = 0; f(40, clear);
  const c = SCC.newPed(kind, G.me.x+Math.sin(2.6+a)*d, G.me.z+Math.cos(2.6+a)*d, 'stand'); c.hp = c.hp0 = 1e6; return c; }, hold = (c, a, d) => { c.x = G.me.x+Math.sin(2.6+a)*d; c.z = G.me.z+Math.cos(2.6+a)*d; c.vx = c.vz = 0; G.level = 1; G.heat = 30; G.heli = null; };"""


def test_dot_is_where_the_shot_lands(page):
    r = page.evaluate("() => {" + RANGE + """ const out = {}; stage('cop', 0, 900, 0); for (const [k, i] of [['rocket', 5], ['grenade', 4]]) { SCC.give(k, 5); SCC.selectWeapon(0, i); G.cam.pitch = -.12; f(45, clear); const a = { ...G.aim }; input.fire = input.fireP = true; SCC.frame(1/60); input.fire = false; let last; for (let n = 0; n < 200 && G.shots.length; n++) { clear(); const s = G.shots[0]; last = [s.x, s.y, s.z]; SCC.frame(1/60); }
      out[k] = Math.hypot(last[0]-a.x, last[2]-a.z); } return out; }""")
    assert r["rocket"] < 1.5 and r["grenade"] < 1.5, r


def test_aim_assist_bends_near_misses_only_when_on(page):
    r = page.evaluate("() => {" + RANGE + """ const go = (kind, a, assist, lvl = 1) => { const c = stage(kind, a, 18, assist); for (let n = 0; n < 20; n++) { hold(c, a, 18); G.level = lvl; if (!lvl) G.heat = 0; G.cam.yaw = 2.6; G.cam.pitch = 0; clearOthers(c); SCC.frame(1/60); } return [G.aim.o === c, G.aim.hot]; };
      const clearOthers = c => { for (const p of G.peds) if (p !== G.me && p !== c) p.x += 500; for (const v of G.cars) v.x += 500; };
      return [go('cop', .1, 2), go('cop', .1, 1), go('cop', .02, 1), go('cop', .02, 0), go('civ1', .06, 2)]; }""")
    assert r == [[True, True], [False, False], [True, True], [False, False], [False, False]], r


def test_holding_fire_turns_toward_a_threat(page):
    r = page.evaluate("() => {" + RANGE + """ const go = assist => { const c = stage('cop', .35, 18, assist); for (let n = 0; n < 60; n++) { hold(c, .35, 18); for (const p of G.peds) if (p !== G.me && p !== c) p.x += 500; for (const v of G.cars) v.x += 500; input.fire = input.fireP = true; SCC.frame(1/60); } input.fire = false; return [+(G.cam.yaw-2.6).toFixed(2), c.hp < c.hp0]; }; return [go(2), go(0)]; }""")
    assert r[0][0] > .25 and r[0][1] is True
    assert abs(r[1][0]) < .02 and r[1][1] is False


def test_dot_shows_with_a_gun_but_not_while_driving(page):
    r = page.evaluate("() => {" + LOOP + """ const on = () => document.querySelector('#dot').classList.contains('on'); SCC.selectWeapon(0, 0); f(2); const out = [on()]; SCC.give('smg', 50); SCC.selectWeapon(0, 2); f(2); out.push(on()); const t = SCC.newCar('tank', G.me.x+6, G.me.z, 0); G.me.car = t; t.driver = 'me'; G.cam.yaw = 0; f(30); out.push(on(), getComputedStyle(document.querySelector('#cross')).display); t.driver = null; G.me.car = null; f(2); out.push(on()); return out; }""")
    assert r == [False, True, False, "none", True]


def test_weapon_toggle(browser, base):
    p = open_game(browser, base, viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    p.evaluate("SCC.Cd.S.look = { ...SCC.Cd.DEFAULT_LOOK }; SCC.start(); for (const g of ['pistol', 'smg', 'rocket']) SCC.give(g, 50); SCC.selectWeapon(0, 1); SCC.selectWeapon(0, 2); SCC.frame(.03)")
    w = "SCC.frame(.03); SCC.G.me.w"
    p.tap(".t-other")
    assert p.evaluate(w) == 1
    p.tap(".t-other")
    assert p.evaluate(w) == 2
    # the last one runs dry: offer the best of the rest instead
    assert p.evaluate("SCC.Cd.S.ammo.pistol = 0; SCC.frame(.03); SCC.otherWeapon()") == 5
    # nothing but fists: nowhere to switch to
    assert p.evaluate("for (const k in SCC.Cd.S.ammo) SCC.Cd.S.ammo[k] = 0; SCC.selectWeapon(0, 0); SCC.frame(.03); [SCC.otherWeapon(), document.querySelector('.t-other').hidden]") == [-1, True]
    p.evaluate("SCC.give('smg', 50); SCC.frame(.03)")
    over = p.evaluate("""() => { const b = [...document.querySelectorAll('#touch button')].filter(e => !e.hidden).map(e => { const r = e.getBoundingClientRect(); return [e.className, r.x+r.width/2, r.y+r.height/2, r.width/2, r.bottom]; });
      const out = []; b.forEach((a, i) => b.slice(i+1).forEach(c => { if (Math.hypot(a[1]-c[1], a[2]-c[2]) < a[3]+c[3]) out.push(a[0]+'/'+c[0]); })); b.forEach(a => { if (a[4] > innerHeight) out.push(a[0]); }); return out; }""")
    assert over == []
    assert p.errors == []
    p.context.close()


def test_q_goes_back_to_the_last_weapon(page):
    page.evaluate("SCC.give('pistol', 50); SCC.give('shotgun', 9); SCC.selectWeapon(0, 1); SCC.selectWeapon(0, 3); SCC.frame(.03)")
    page.keyboard.press("q")
    assert page.evaluate("SCC.frame(.03); [SCC.G.me.w, document.querySelector('#other').textContent]") == [1, "Q  DOORKNOCKER"]


# ---------------------------------------------------------------- readable text
SMALL = """()=>{const o={};const w=document.createTreeWalker(document.body,4);let n;while(n=w.nextNode()){const t=n.textContent.trim(),e=n.parentElement;if(!t||!e.checkVisibility({opacityProperty:true,visibilityProperty:true})||/SCRIPT|STYLE|OPTION/.test(e.tagName))continue;const z=parseFloat(getComputedStyle(e).fontSize);if(z>=16)continue;const c=e.closest('[id]')?.id+' '+e.tagName.toLowerCase()+'.'+e.className;(o[c+' '+z.toFixed(1)]??=t.slice(0,28))}return o}"""
FILL = """()=>{const C=SCC.Cd; C.IDS.forEach((id,i)=>{if(i%4!==3)C.addCard(id,1+i%5*3)}); C.S.cash=42000; for(const k of C.SLOTS){const id=C.IDS.filter(i=>C.S.cards[i]&&C.CARDS[i].kind===k).pop(); if(id)C.wear(id)} const a=C.addCar('trustfund','#4f8f9c'); C.addCar('schoolrun','#e0b14e');C.addCar('divorce','#c4553f'); ['overcompensator','angry_six','spiked_set','bank_door','fizzy_nitro'].forEach(id=>{C.CHASSIS[a.type].slots.forEach((s,i)=>{if(!a.parts[i]&&C.S.cards[id]&&!C.carOf(id)&&C.CARDS[id].kind===s)C.fitPart(a,i,id)})}); ['hearse','shiv','mule','firstcar','influencer'].forEach(C.sawCar)}"""


@pytest.mark.parametrize("size", [{"viewport": {"width": 844, "height": 390}, "has_touch": True, "is_mobile": True}, {"viewport": {"width": 667, "height": 375}, "has_touch": True, "is_mobile": True}, {"viewport": {"width": 1280, "height": 720}}], ids=["phone", "small-phone", "desktop"])
def test_no_text_under_16px_and_menu_fits(browser, base, size):
    p = open_game(browser, base, **size)
    small = {}
    def look(name):
        small.update({f"{name}: {k}": v for k, v in p.evaluate(SMALL).items()})
    look("menu")
    over = p.evaluate("[...document.querySelectorAll('#menu h1, #menu button, #status')].filter(e => { const r = e.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight; }).map(e => e.textContent)")
    assert over == []
    for x in ("news", "settings", "controls", "scores"):
        p.evaluate(f"document.querySelector('[data-panel={x}]').click()")
        look(x)
        p.evaluate("document.querySelector('.panel:not([hidden]) .back').click()")
    p.click("#play")
    look("creator")
    p.click("#cr-done")
    p.evaluate(FILL)
    p.evaluate("""() => { const { G } = SCC; SCC.give('smg', 99); SCC.selectWeapon(0, 2); for (let i = 0; i < 130; i++) SCC.frame(1/30);
      G.contract = { kind: 'courier', npc: 'frost', title: 'COLD CALL', text: 'Hit every drop before time runs out', n: 4, time: 48, pay: 400, x: G.me.x+60, z: G.me.z }; SCC.gain('peace_offering'); SCC.newCar('hauler', G.me.x+3, G.me.z, 0).driver = 'civ'; SCC.input.use = true; for (let i = 0; i < 12; i++) SCC.frame(.03); }""")
    job = p.evaluate("[...document.querySelectorAll('#job > *')].map(e => [e.textContent, parseFloat(getComputedStyle(e).fontSize)])")
    assert job[1][0] == "COLD CALL" and job[2][0].startswith("4 left. Hit every drop") and min(j[1] for j in job) >= 18
    look("play")
    p.evaluate("SCC.openUI('gear')")
    for x in ("gear", "garage", "dex", "market"):
        p.evaluate(f"document.querySelector('[data-tab={x}]').click()")
        look(x)
    assert small == {}
    assert p.errors == []
    p.context.close()


# ------------------------------------------------- found by review, 1.5.0
def test_reselling_a_stolen_car_never_pays(page):
    assert page.evaluate("Object.keys(SCC.Cd.CHASSIS).filter(t => SCC.Cd.resale({ type: t }) >= SCC.Cd.feeFor(t))") == []


def test_an_idle_tab_never_overwrites_a_newer_save(browser, base):
    ctx = browser.new_context()
    a, b = ctx.new_page(), ctx.new_page()
    for p in (a, b):
        p.goto(base + "/?debug=manual")
        p.wait_for_function("window.SCC", timeout=60000)
    a.evaluate("() => { SCC.G.cash = 7777; SCC.Cd.saveNow(); }")
    b.wait_for_function("SCC.Cd.stale")
    b.evaluate("() => { SCC.G.cash = 5; SCC.Cd.saveNow(); }")
    b.close(run_before_unload=False)
    a.reload()
    a.wait_for_function("window.SCC")
    assert a.evaluate("SCC.G.cash") == 7777
    ctx.close()


def test_a_save_from_another_version_is_backed_up(browser, base):
    p = open_game(browser, base)
    p.evaluate("""() => { SCC.Cd.wipe(); localStorage.setItem('scc.save', '{"v":2,"cash":9}'); }""")
    p.reload()
    p.wait_for_function("window.SCC")
    assert p.evaluate("localStorage.getItem('scc.save.bak')") == '{"v":2,"cash":9}'
    p.wait_for_function("document.getElementById('status').textContent.includes('backup')")
    p.context.close()


def test_a_click_shorter_than_a_frame_still_fires(page):
    assert page.run(1, "if (i === 0) { S.selectWeapon(0, 1); input.fireP = true; G.a0 = G.me.weapons.pistol; } if (i === 3) return G.a0-G.me.weapons.pistol") == 1


def test_walls_are_remembered_per_person(page):
    r = page.evaluate("() => {" + LOOP + """ G.level = 1; const w = W.colliders.filter(c => c.x1-c.x0 > 8 && c.z1-c.z0 > 8)[3], a = SCC.newPed('cop', w.x0-.2, (w.z0+w.z1)/2, 'hunt'), b = SCC.newPed('cop', (w.x0+w.x1)/2, w.z0-.2, 'hunt'); G.me.x = (w.x0+w.x1)/2; G.me.z = w.z1+30; G.me.x += 20; f(1); return a.wall && b.wall ? a.wall !== b.wall : 'no wall'; }""")
    assert r is True


def test_a_parked_car_does_not_stop_an_arrest(page):
    r = page.run(9, "if (i === 0) { G.me.x = -310; G.me.z = -244; S.newCar('mule', -310, -242, Math.PI/2); G.cop = S.newPed('cop', -310, -239.6, 'hunt'); S.crime(25); } G.level = 1; G.heat = 25; G.seen = G.clock; if (G.me.dead) return G.how")
    assert r == "busted"


def test_bail_out_works_at_a_garage(page):
    r = page.run(1, "if (i === 0) { const g = S.W.places.garage[0], c = S.newCar('mule', g[0], g[1], 0); G.me.x = c.x; G.me.z = c.z; G.me.car = c; c.driver = 'me'; c.burn = 3; input.use = true; } if (i === 2) return [!G.me.car, G.state]")
    assert r == [True, "play"]


def test_heat_holds_in_the_menu_and_peak_is_reported(page):
    r = page.evaluate("""() => { const { G } = SCC; SCC.crime(400); const l = G.level; G.state = 'menu'; for (let i = 0; i < 900; i++) SCC.frame(.1); G.state = 'play'; SCC.frame(.02); const held = G.level === l; SCC.cool(true); G.me.safe = 0; SCC.explode(G.me.x, 0, G.me.z, 8, 900, null); return [held, G.run.level === l]; }""")
    assert r == [True, True]


def test_keyboard_in_the_card_screens_and_menus(browser, base):
    p = open_game(browser, base)
    p.click("#m-cards")
    for _ in range(6):
        p.keyboard.press("Tab")
    assert p.is_visible("#cards")
    p.focus("[data-slot=head]")
    p.keyboard.press("Enter")
    assert p.evaluate("document.activeElement.dataset.slot") == "head"
    p.focus("#cbody .tile")
    p.keyboard.press("Enter")
    assert p.is_visible("#sheet") and p.evaluate("document.getElementById('sheet').contains(document.activeElement)")
    p.keyboard.press("Escape")
    assert not p.is_visible("#sheet") and p.is_visible("#cards")
    p.keyboard.press("Escape")
    assert p.evaluate("SCC.G.state") == "menu"
    p.click("#menu [data-panel=settings]")
    p.keyboard.press("Escape")
    assert not p.is_visible("#settings")
    p.evaluate("SCC.start()")
    p.evaluate("SCC.pause()")
    p.wait_for_timeout(450)
    p.keyboard.press("Escape")
    assert p.evaluate("SCC.G.state") == "play"
    assert p.errors == []
    p.context.close()


def test_turning_the_phone_upright_pauses(browser, base):
    p = open_game(browser, base, viewport={"width": 667, "height": 375}, has_touch=True, is_mobile=True)
    p.evaluate("() => { document.documentElement.requestFullscreen = undefined; SCC.start(); }")
    for tab in ("gear", "garage"):
        p.evaluate(f"SCC.openUI('{tab}')")
        assert p.evaluate("(() => { const e = document.getElementById('cbody'); return e.scrollWidth-e.clientWidth; })()") <= 0
        p.evaluate("SCC.closeUI()")
    p.set_viewport_size({"width": 375, "height": 667})
    p.wait_for_function("SCC.G.state === 'pause'")
    p.context.close()


def test_a_trackpad_swipe_changes_weapon_once(page):
    page.evaluate("() => { SCC.give('smg', 50); SCC.give('rocket', 5); SCC.selectWeapon(0, 1); for (let i = 0; i < 12; i++) dispatchEvent(new WheelEvent('wheel', { deltaY: 4 })); }")
    assert page.evaluate("SCC.G.me.w") == 2
    for step in ("{ deltaY: -4 }", "{ deltaX: -120, shiftKey: true }"):  # a slow notch on a Mac, and a notch while sprinting
        page.evaluate("SCC.selectWeapon(0, 2)")
        page.wait_for_timeout(350)
        page.evaluate(f"dispatchEvent(new WheelEvent('wheel', {step}))")
        assert page.evaluate("SCC.G.me.w") == 1


def test_no_code_is_lost_behind_a_comment():
    for f in (ROOT / "js").glob("*.js"):
        for n, line in enumerate(f.read_text().splitlines(), 1):
            tail = re.search(r"(?<![:'\"])// (.*)$", line)
            assert not (tail and re.search(r"\)\s*;|=>|\w = \w|;\s*\}|(^|\s)(function|const|let|import|export) \S+.*[({=]|(for|if) \(", tail[1])), f"{f.name}:{n}"


def touch_game(browser, base, **size):
    p = open_game(browser, base, viewport=size or {"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    p.evaluate("() => { document.documentElement.requestFullscreen = undefined; SCC.start(); }")
    return p


def test_dragging_looks_and_titles_clear(browser, base):
    p = touch_game(browser, base)
    cdp = p.context.new_cdp_session(p)
    yaw = p.evaluate("SCC.G.cam.yaw")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 420, "y": 250}]})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": 520, "y": 250}]})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    assert abs(p.evaluate("SCC.G.cam.yaw") - yaw) > .3
    assert p.evaluate("document.getElementById('big').classList.contains('on')")
    p.evaluate("() => { SCC.gain('hard_hat'); for (let i = 0; i < 150; i++) { SCC.G.me.hp = 100; SCC.frame(1/30); } }")
    assert p.evaluate("[document.getElementById('big').classList.contains('on'), SCC.G.got.length]") == [False, 0]
    p.context.close()


def test_dying_costs_the_same_if_you_reload(page):
    assert page.evaluate("() => { const { G } = SCC; G.cash = 1000; G.me.safe = 0; SCC.explode(G.me.x, 0, G.me.z, 8, 900, null); const a = G.cash; SCC.respawn(); return [a, G.cash]; }") == [900, 900]


def test_wrecks_do_not_pile_up(page):
    assert page.evaluate("() => {" + LOOP + " for (let i = 0; i < 30; i++) { const c = SCC.newCar('mule', G.me.x+(i%6)*5-12, G.me.z+8+Math.floor(i/6)*5, 0); c.burn = .01; c.hp = -1; } f(60); return G.cars.filter(c => c.wreck).length; }") <= 12


def test_job_markers_are_where_they_should_be(page):
    r = page.evaluate("""() => { const { G, input } = SCC, out = []; for (let k = 0; k < 160; k++) { const p = G.phones[k%G.phones.length]; G.state = 'play'; G.me.hp = 100; G.me.x = p.x; G.me.z = p.z; G.me.car = null; G.contract = null; input.use = true; SCC.frame(.02); const c = G.contract; if (c && c.x !== null) out.push(Math.round(Math.hypot(c.x-p.x, c.z-p.z))); G.cars = G.cars.filter(q => { if (q.parked) SCC.G.scene.remove(q.m.root); return !q.parked; }); } return out; }""")
    assert len(r) > 60 and max(r) < 260


def test_police_stand_down_when_the_heat_is_gone(page):
    assert page.run(6, "if (i === 0) { G.c = S.newPed('cop', G.me.x+8, G.me.z, 'hunt'); S.crime(100); G.c.angry = true; } if (i === 20) { S.cool(true); } if (i === 25) G.h0 = G.me.hp; if (i === 170) return [G.level, G.c.angry, G.c.tg === G.me]") == [0, False, False]


def test_gang_job_counts_kills_anywhere_and_spawns_out_of_sight(page):
    r = page.run(20, """if (i === 0) { G.contract = { kind: 'gang', npc: 'frost', title: 'T', text: '', n: 4, g: 'magpie', time: 150, pay: 400, x: G.me.x, z: G.me.z }; }
      const t = G.peds.find(p => p.job === G.contract); if (t) { t.x = G.me.x+90; t.z = G.me.z; const n = G.contract.n; t.hp = 1; S.explode(t.x, 0, t.z, 3, 50, G.me); return [n, G.contract.n]; }""")
    assert r == [4, 3]


def test_level_ups_always_show_a_gain(page):
    assert page.evaluate("""() => { const C = SCC.Cd; return C.IDS.filter(id => { const a = C.cardFx(id, 1), b = C.cardFx(id, 2); return !Object.keys(a).some(s => b[s]-a[s] > .0035); }); }""") == []


def test_restart_is_not_a_free_escape(page):
    r = page.evaluate("""() => { const { G, Cd } = { ...SCC, Cd: SCC.Cd }, click = () => { SCC.pause(); document.getElementById('restart').click(); }; G.cash = 1000; click(); const calm = G.cash;
      const rec = Cd.addCar('mule', '#c4553f'); SCC.driveOut(rec); G.own.burn = 3; SCC.crime(200); click(); return [calm, G.cash, G.level, Cd.S.cars.length]; }""")
    assert r == [1000, 800, 0, 0]


def test_bumping_cars_does_not_build_the_combo(page):
    r = page.run(12, CAR % "plow" + "if (i > 2) { if (i%30 === 3) S.newCar('mule', G.me.x+Math.sin(G.me.h)*9, G.me.z+Math.cos(G.me.h)*9, 0, { driver: 'civ' }); input.f = 1; G.me.hp = 100; if (G.me.car) G.me.car.hp = 300; } const p = G.pops.find(q => q.label === 'CRASH'); if (p) G.hit = G.combo; if (i === 350) return G.hit")
    assert r is not None and r < 3
