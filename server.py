"""Optional Flask host for Stone Cold Crazy: serves the game and a shared leaderboard.

The public GitHub Pages build is static and keeps scores in the browser. Run this
locally (or on any Python host) to get one leaderboard for everybody who connects.
"""
import os
import sqlite3
from contextlib import closing
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_from_directory

ROOT = Path(__file__).resolve().parent
MAX_SCORE = 50_000_000


def create_app(db_path=None):
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = 2048
    db = str(db_path or os.environ.get("SCC_DB", ROOT / "scores.db"))

    def connect():
        return closing(sqlite3.connect(db))

    with connect() as con, con:
        con.execute("CREATE TABLE IF NOT EXISTS scores (name TEXT NOT NULL, score INTEGER NOT NULL, at TEXT DEFAULT CURRENT_TIMESTAMP)")

    @app.get("/")
    def index():
        return send_from_directory(ROOT, "index.html")

    # Only these are public, so .git, the database and this file never get served.
    @app.get("/<any('style.css', 'changelog.json', 'index.html'):name>")
    def top_level(name):
        return send_from_directory(ROOT, name)

    @app.get("/<any(js, vendor, assets):folder>/<path:name>")
    def assets(folder, name):
        return send_from_directory(ROOT / folder, name)

    @app.get("/api/scores")
    def scores():
        with connect() as con:
            rows = con.execute("SELECT name, score FROM scores ORDER BY score DESC LIMIT 10").fetchall()
        return jsonify([{"name": n, "score": s} for n, s in rows])

    @app.post("/api/scores")
    def add_score():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            abort(400)
        name, score = data.get("name"), data.get("score")
        if not isinstance(name, str) or type(score) is not int or not 0 < score <= MAX_SCORE:
            abort(400)
        name = "".join(c for c in name if c.isprintable()).strip()[:12] or "COLE"
        with connect() as con, con:
            con.execute("INSERT INTO scores (name, score) VALUES (?, ?)", (name, score))
        return jsonify(ok=True), 201

    return app


if __name__ == "__main__":
    create_app().run(host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", "5000")))
