# Stone Cold Crazy

Modern mayhem in your browser. A low-poly, open-world action game set in Basalt Bay, a frozen volcanic harbour town. Run, drive and shoot, and see how long you last once the heat starts rising.

**Play: https://thoracle.github.io/stonecoldcrazy/**

Vanilla JavaScript and [three.js](https://threejs.org/). No build step, and no Node. All the models, textures, sound effects and radio music are original and generated in code.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Move / drive |
| Mouse | Look, left button shoots, right button aims |
| Shift / Space | Sprint / jump, or handbrake |
| E | Get in or out, take a job, use a garage or dealer |
| G or Tab | Cards, gear, garage, collection, market |
| 1 to 6, wheel | Change weapon |
| Q | Back to your last weapon |
| R / H | Radio / horn |
| Esc or P | Pause |

Phones and tablets get touch controls, in landscape.

## Cards and cars

Guns, clothes and car parts are all cards. Jobs pay in cards, armed people drop gun cards, and anyone has a small chance of dropping any card (`LOOT` in `js/game.js`). Copies of a card stack, and a stack plus cash buys levels 1 to 10. Ammo, health and armour are plain pickups.

A car you own is a set of slots. Buy one from a car lot or showroom, or drive a stolen one into a garage and pay for the paperwork. Cards move freely between cars. A wrecked car is gone for good, but its cards come back to you.

The market is a mock-up with simulated traders. Progress is saved in the browser. Settings has Start fresh.

## Run it locally

```
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python server.py
```

Then open http://127.0.0.1:5000. The Flask server adds a shared leaderboard stored in SQLite. GitHub Pages only serves static files, so the public version keeps high scores in each player's browser.

The leaderboard trusts the scores that browsers send, so treat it as a bit of fun among friends.

## Tests

```
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/playwright install chromium
.venv/bin/pytest tests
```

## What's new

Add releases to the top of `changelog.json`, with `new` and `fixed` lists. The main menu shows them and marks unread ones. Change the `?v=` numbers in `index.html` to the same version, so browsers never mix old and new files. A test checks this.

## Layout

- `js/world.js` city plan, collision, day and night, weather
- `js/models.js` people, vehicles and props
- `js/game.js` simulation: player, traffic, police, gangs, heat, contracts
- `js/cards.js` card and chassis data, levelling, the save, the mock market
- `js/ui.js` gear, garage, collection, market, dealer and character screens
- `js/preview.js` card art and the turning 3D previews
- `js/audio.js` synthesised sound and radio
- `js/fx.js` particles and explosions
- `js/main.js` input, HUD, menus, frame loop

## Licence

[MIT](LICENSE). three.js is also MIT, see `vendor/THREE-LICENSE`.
