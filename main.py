import asyncio
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

import decky


PLUGIN_DIR = Path(__file__).resolve().parent
SOURCES_FILE = PLUGIN_DIR / "sources" / "sources.json"
# Change this default when the DeckLoad website's final Pages project URL is known.
REGISTRY_URL = os.environ.get(
    "DECKLOAD_REGISTRY_URL",
    "https://deckload.pages.dev/sources/sources.json",
)
USER_AGENT = "DeckLoad/0.2.0 (SteamOS Decky plugin)"


def _http_json(url: str, timeout: int = 10):
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def _load_local_registry():
    return json.loads(SOURCES_FILE.read_text(encoding="utf-8"))


def _load_registry():
    """Prefer the website registry; retain the bundled copy as an offline fallback."""
    try:
        payload = _http_json(REGISTRY_URL, timeout=8)
        if not isinstance(payload, dict) or not isinstance(payload.get("sources"), list):
            raise ValueError("Invalid source registry schema")
        if payload.get("schema_version") != 1:
            raise ValueError("Unsupported source registry schema")
        return payload, "remote", None
    except Exception as error:
        decky.logger.warning(f"Remote registry unavailable; using bundled fallback: {error}")
        try:
            payload = _load_local_registry()
            return payload, "local_fallback", "Website registry unavailable; using the bundled fallback."
        except (OSError, json.JSONDecodeError) as local_error:
            decky.logger.error(f"Could not read source registry: {local_error}")
            return {}, "unavailable", "Source registry could not be loaded."


def _steam_roots():
    home = Path.home()
    candidates = [
        home / ".local/share/Steam",
        home / ".steam/steam",
        home / ".var/app/com.valvesoftware.Steam/.local/share/Steam",
    ]
    roots = []
    for candidate in candidates:
        if candidate.exists() and candidate not in roots:
            roots.append(candidate)
    return roots


def _read_library_paths():
    libraries = []
    for root in _steam_roots():
        steamapps = root / "steamapps"
        if steamapps.exists():
            libraries.append(steamapps)

        vdf = steamapps / "libraryfolders.vdf"
        if not vdf.exists():
            continue

        try:
            content = vdf.read_text(encoding="utf-8", errors="ignore")
            for raw_path in re.findall(r'"path"\\s+"([^"]+)"', content):
                expanded = Path(os.path.expanduser(raw_path)) / "steamapps"
                if expanded.exists() and expanded not in libraries:
                    libraries.append(expanded)
        except OSError:
            continue
    return libraries


def _installed_games():
    games = []
    seen = set()
    for steamapps in _read_library_paths():
        for manifest in steamapps.glob("appmanifest_*.acf"):
            try:
                content = manifest.read_text(encoding="utf-8", errors="ignore")
                app_id_match = re.search(r'"appid"\\s+"(\\d+)"', content)
                name_match = re.search(r'"name"\\s+"([^"]+)"', content)
                if not app_id_match or not name_match:
                    continue
                app_id = int(app_id_match.group(1))
                if app_id in seen:
                    continue
                seen.add(app_id)
                games.append({
                    "app_id": app_id,
                    "name": name_match.group(1),
                    "installed": True,
                    "manifest": str(manifest),
                })
            except (OSError, ValueError):
                continue
    return sorted(games, key=lambda item: item["name"].casefold())


class Plugin:
    async def _main(self):
        decky.logger.info("DeckLoad backend started")

    async def _unload(self):
        decky.logger.info("DeckLoad backend stopped")

    async def get_sources(self):
        payload, registry_status, warning = await asyncio.to_thread(_load_registry)
        sources = payload.get("sources", [])
        return {
            "ok": registry_status != "unavailable",
            "sources": sources,
            "games": payload.get("games", []),
            "discovery": payload.get("discovery", {}),
            "registry": {
                "status": registry_status,
                "url": REGISTRY_URL,
                "version": payload.get("schema_version"),
                "warning": warning,
            },
        }

    async def search_registry_games(self, query: str):
        query = (query or "").strip().casefold()
        if len(query) < 2:
            return {"ok": True, "games": [], "message": "Enter at least 2 characters."}
        payload, status, warning = await asyncio.to_thread(_load_registry)
        matches = []
        for game in payload.get("games", []):
            names = [game.get("name", ""), *game.get("aliases", [])]
            if any(query in str(name).casefold() for name in names):
                matches.append(game)
        return {
            "ok": status != "unavailable",
            "games": matches[:30],
            "registry_status": status,
            "warning": warning,
        }

    async def search_steam(self, query: str):
        query = (query or "").strip()
        if len(query) < 2:
            return {"ok": True, "games": [], "message": "Enter at least 2 characters."}
        if len(query) > 100:
            query = query[:100]

        encoded = urllib.parse.urlencode({
            "term": query,
            "l": "english",
            "cc": "US",
        })
        url = f"https://store.steampowered.com/api/storesearch/?{encoded}"
        try:
            payload = await asyncio.to_thread(_http_json, url)
            games = []
            for item in payload.get("items", [])[:20]:
                if item.get("type") != "app":
                    continue
                games.append({
                    "app_id": int(item["id"]),
                    "name": item.get("name", "Unknown game"),
                    "image": item.get("tiny_image"),
                    "store_url": f"https://store.steampowered.com/app/{int(item['id'])}/",
                    "source": "steam",
                })
            return {"ok": True, "games": games}
        except Exception as error:
            decky.logger.error(f"Steam search failed: {error}")
            return {"ok": False, "games": [], "error": "Steam search is temporarily unavailable."}

    async def get_game_details(self, app_id: int):
        try:
            app_id = int(app_id)
            if app_id <= 0:
                raise ValueError("Invalid App ID")
            payload = await asyncio.to_thread(
                _http_json,
                f"https://store.steampowered.com/api/appdetails?appids={app_id}&l=english&cc=US",
            )
            entry = payload.get(str(app_id), {})
            if not entry.get("success"):
                return {"ok": True, "exists": False, "app_id": app_id}

            details = entry.get("data", {})
            installed = next(
                (game for game in _installed_games() if game["app_id"] == app_id),
                None,
            )
            return {
                "ok": True,
                "exists": True,
                "app_id": app_id,
                "name": details.get("name"),
                "type": details.get("type"),
                "is_free": details.get("is_free", False),
                "header_image": details.get("header_image"),
                "platforms": details.get("platforms", {}),
                "developers": details.get("developers", []),
                "store_url": f"https://store.steampowered.com/app/{app_id}/",
                "installed": installed is not None,
                "setup": {
                    "exists": None,
                    "filename": None,
                    "type": None,
                    "status": "unknown",
                    "note": "Steam manages its own installation; standalone setup files are not exposed by the store API.",
                },
            }
        except Exception as error:
            decky.logger.error(f"Game lookup failed: {error}")
            return {"ok": False, "error": "Could not retrieve game details."}

    async def scan_installed_games(self):
        try:
            games = await asyncio.to_thread(_installed_games)
            return {"ok": True, "games": games, "count": len(games)}
        except Exception as error:
            decky.logger.error(f"Installed game scan failed: {error}")
            return {"ok": False, "games": [], "count": 0, "error": "Could not scan Steam libraries."}
