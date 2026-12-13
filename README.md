# ASTRALIS Observatory

A living, real-time 3D observatory that spans the Solar System, the stellar neighbourhood, the Milky Way and the observable cosmic web. Built with zero frontend build tooling: HTML, CSS and ES modules running Three.js from a jsDelivr import map.

## What it does

- **Four scales in one scene** — Solar System, interstellar neighbourhood, Milky Way and cosmic web, with an animated camera rig, object search and true-scale interpolation.
- **Living cosmos** — solar granulation and looping prominences, a 6,000-particle solar wind, Halley's coma and anti-solar ion/dust tails, Earth's 8K day/night maps, cloud shell, aurora shader and live ISS ground track, drifting nebulae, Oort haze, differential galaxy rotation, H-II nurseries, Sgr A* accretion disk and polar jets, and flowing cosmic-web filaments.
- **Floating instrument UI** — auto-height target inspector, 42 px transport pill, screen-space label decluttering, orbital-path fading near a locked planet, and a collapsible live feed.
- **Live space intelligence** — ISS position, NOAA SWPC solar wind and Kp index, Spaceflight News headlines, and grounded AI briefings through Gemini 2.5 Flash with an NVIDIA NIM fallback.
- **Server-side keys only** — the browser never receives `GEMINI_API_KEY` or `NVIDIA_API_KEY`; all AI traffic goes through `/api/live-space`.

## Run locally

Requires Node.js 22.x. There are no npm dependencies.

```powershell
npm run dev
```

Open <http://127.0.0.1:3000>. The telemetry feed works with no keys. To enable AI briefings, copy `.env.example` to `.env` and fill in either key:

```ini
GEMINI_API_KEY=
NVIDIA_API_KEY=
NVIDIA_MODEL=meta/llama-3.3-70b-instruct
```

With neither key present, AI requests return a clean offline notice instead of failing.

## Deploy to Vercel

Import the repository into Vercel. Vercel serves the frontend statically from its CDN and deploys `api/live-space.js` as a serverless function with a 30-second budget. `scripts/dev-server.js` is local-only and is never used as a deployment entrypoint. Add `GEMINI_API_KEY`, `NVIDIA_API_KEY` and optionally `NVIDIA_MODEL` in **Project → Settings → Environment Variables**, then redeploy.

If the project was imported before this layout change, open **Settings → Build & Development Settings**, set **Framework Preset** to **Other**, leave **Build Command** and **Output Directory** empty, clear any **Start Command** override, and redeploy. The root `server.js` no longer exists, so a stale start command is the usual cause of a 500 `FUNCTION_INVOCATION_FAILED` on the deployment URL.

The handler exposes:

- `GET /api/live-space?mode=telemetry` — cached ISS, NOAA space-weather and news payloads (60-second edge cache).
- `POST /api/live-space` — `{ "query": "...", "targetName": "...", "telemetry": { ... } }` returns a grounded briefing or the offline notice.
- `GET /api/live-space?mode=health` — provider availability without exposing key values.

## Controls

- Drag to orbit, scroll to zoom, click a body or label to inspect it.
- `[ TRACK ]` follows the selected object; `[ MEASURE ]` resolves the distance between two targets.
- Transport pill: pause/resume, real time, 1 day/s, 30 days/s, 1 year/s, reverse and jump to now.
- `LIVE` opens the ISS / space-weather / news slide-over; `[ LOCATE ISS ON EARTH ]` frames the station above Earth.

## Project layout

```
index.html            observatory shell and overlays
main.js               UI orchestration, telemetry, transport, feed
style.css             instrument styling and responsive layout
engine.js             renderer, camera rig, picking, capture, resolution governor
shaders.js            29 GLSL materials and effects
ephemeris.js          J2000 Keplerian elements and catalogue
cosmos/               solar, stellar, galactic and cosmic-web layers
engine/               labels, camera rig and procedural audio
api/live-space.js     Vercel serverless handler
scripts/dev-server.js zero-dependency local server and API bridge
textures/             cached planetary and sky imagery
```

## Texture provenance

Planetary and sky textures are downloaded by `download-textures.ps1` from [Solar System Scope](https://www.solarsystemscope.com/textures/) and the Three.js example texture set. Refer to that script for the exact source of each file. All ephemeris positions derive from the JPL J2000 Keplerian solution.
