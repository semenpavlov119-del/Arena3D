import os
import re
import secrets
from pathlib import Path

from aiohttp import WSMsgType, web


ROOT = Path(__file__).resolve().parent
PUBLIC = set("""index.html game.js enemy-ai.js surface-textures.js campaign-story.js player-model.js exotrooper-model.js player-animation-data.js player-animation.js first-person-anim.js enemy-model.js enemy-model-data.js textures/hero/hero.js textures/hero/mix-hero.js touch.css touch.js Достижения.txt music/backstage-ambient.ogg
music/doppelganger-battle.ogg achievements.js indoor-arenas.js lower-rooms.js
forest.js shifting-maze.js powerplant.js terrain-sites.js roofs.js factory.js city.js castle.js
ruins.js skyscraper.js equipment-models.js mimic-models.js kamikaze-model.js
special-enemy-models.js backstage.js level.json assets/enemies/enemy_soldier.glb Alien.fbx Explosion.fbx Muzic.mp3 menu-music.mp3
Pistol_1.fbx Shotgun_2.fbx AssaultRifle2_1.fbx MachineGun_MDR.fbx Plasma_SciFi_Rifle.fbx
RocketLauncher_RPG.fbx Flamethrower_TF2.fbx Minigun_Gatling.fbx
SubmachineGun_2.fbx SniperRifle_3.fbx plasma_power_gun.fbx railgun_coilgun.fbx
grenade_frag_west.fbx""".split())
rooms = {}


async def assets(request):
    name = request.match_info.get("name") or "index.html"
    parts = name.split("/")
    if name not in PUBLIC and parts[0] not in {"vendor", "textures", "map-previews"} and not re.fullmatch(r"sfx/[a-z0-9-]+\.mp3", name):
        raise web.HTTPNotFound()
    if any(not p or p.startswith(".") or "\\" in p or ":" in p for p in parts):
        raise web.HTTPNotFound()
    path = (ROOT / name).resolve()
    if not path.is_relative_to(ROOT) or not path.is_file():
        raise web.HTTPNotFound()
    return web.FileResponse(path)


async def multiplayer(request):
    ws = web.WebSocketResponse(heartbeat=25, max_msg_size=8192)
    await ws.prepare(request)
    code = request.query.get("join")
    if code is None:
        if len(rooms) >= 1024:
            await ws.close(code=1013, message=b"busy")
            return ws
        while True:
            code = secrets.token_hex(4).upper()
            if code not in rooms:
                break
        players = rooms[code] = [ws]
    else:
        players = rooms.get(code)
        if players is None or len(players) != 1:
            await ws.close(code=1008, message=b"unavailable")
            return ws
        players.append(ws)
    try:
        if players[0] is ws:
            await ws.send_json({"room": code})
        else:
            for player in players:
                await player.send_json({"paired": True})
        async for message in ws:
            if message.type == WSMsgType.TEXT and len(players) == 2:
                other = players[1] if ws is players[0] else players[0]
                # Wrap gameplay separately from room control messages.
                await other.send_json({"game": message.data})
    finally:
        if rooms.get(code) is players:
            del rooms[code]
        await ws.close()
        for other in players:
            if other is not ws and not other.closed:
                await other.close()
    return ws


app = web.Application()
app.router.add_get("/multiplayer", multiplayer)
app.router.add_get("/{name:.*}", assets)

if __name__ == "__main__":
    web.run_app(app, host="0.0.0.0", port=int(os.environ.get("PORT", "8080")))
