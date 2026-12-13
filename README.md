# ASTRALIS Observatory

A zero-login, real-time 3D view of the observable universe. Five scales — Earth orbit, the Solar System, the stellar neighbourhood, the Milky Way and the cosmic web — rendered with Three.js, computed from JPL ephemerides, and wrapped in a NASA/JPL-style editorial interface.

Pure HTML, CSS and ES modules. No framework, no bundler, no build step, no tracking.

## What is real in here

- **The terminator.** Earth's day–night line is recomputed every frame from the true subsolar point for the current UTC instant, not baked into a texture. Click the globe to resolve any latitude and longitude.
- **The ephemeris.** Planet and Moon positions come from JPL's approximate J2000 Keplerian elements solved in the browser. Satellite orbits use live ISS telemetry when the feed is healthy and a physical fallback propagation when it is not.
- **The catalogue.** Planets, moons, the ISS, Hubble, JWST, GPS, Starlink, Voyager, all six Apollo landing sites, Chandrayaan-3, twelve Moonwalkers, nearby stars, exoplanets, nebulae, galaxies, superclusters and the Boötes Void.
- **The live layer.** ISS latitude/longitude/altitude/velocity, NOAA SWPC Kp and solar-wind speed, crew currently in space, and Spaceflight News headlines, cached for 60 seconds at the edge.
- **The AI briefing.** Gemini 2.5 Flash with Google Search grounding, and an NVIDIA NIM fallback. The API key stays on the server, and the prompt is injected with the server's real UTC instant, subsolar point and lunar phase.

## Run locally

Node.js 20 or newer. There are no npm dependencies.

```powershell
npm run dev
```

Open <http://127.0.0.1:3000>. The telemetry and NASA photo feeds work with no keys. To enable AI briefings, copy `.env.example` to `.env` and set either provider:

```ini
GEMINI_API_KEY=
NVIDIA_API_KEY=
NVIDIA_MODEL=meta/llama-3.3-70b-instruct
```

With neither key the observatory still runs; the AI bar returns a clean offline notice.

```powershell
npm run check
```

runs `node --check` over every shipped module.

## Deploy to Vercel

Import the repository and keep the framework preset on **Other** with empty build and output settings. Vercel serves the static files from its CDN and deploys `api/live-space.js` and `api/nasa-media.js` as Node serverless functions. There is deliberately no root `server.js`, `index.js` or `start` script, so no stale start command can shadow the static deployment.

Add `GEMINI_API_KEY`, `NVIDIA_API_KEY` and optionally `NVIDIA_MODEL` in **Project → Settings → Environment Variables**. Nothing secret is exposed to the browser.

Routes:

- `GET /api/live-space?mode=telemetry` — ISS, crew-in-space, NOAA space weather and news (60s edge cache).
- `POST /api/live-space` — `{ query, targetName, telemetry }` returns a grounded briefing, grounded in the server's UTC/subsolar context.
- `GET /api/live-space?mode=health` — provider availability, never key values.
- `GET /api/nasa-media?q=Saturn` — four public-domain NASA Image Library stills for a dossier.

`vercel.json` only sets an immutable cache header on `/textures/*`.

## Controls

- Drag to orbit, scroll or pinch to zoom, click any object or label to open its dossier.
- `⌘K` / `Ctrl+K` or `/` opens the catalogue search.
- `1`–`5` switch scales. `←` `→` step through them.
- `V` enters flight mode: `W`/`S` throttle, `A`/`D` yaw, mouse look, `Q`/`E` roll, `Shift` boost, `R` autopilot. Mobile gets a throttle slider and autopilot button.
- `F` fullscreen, `H` zen mode, `Esc` closes the open panel or drawer.

## Project layout

```
index.html              observatory shell, labels layer and all overlays
main.js                 application wiring, live telemetry and progressive boot
style.css               editorial interface and responsive layouts
engine/quality.js       AUTO/LOW/MED/HIGH/ULTRA budgets and GPU detection
engine/texture-manager.js progressive, tier-sized texture streaming
engine/engine.js        renderer, composer, picking, focus, flight camera
engine/labels.js        DOM label field with collision rejection
engine/spaceship.js     procedural ship and arcade flight model
cosmos/ephemeris.js     J2000 Keplerian math and the stable catalogue surface
cosmos/encyclopedia.js  satellites, lunar sites, Moonwalkers, questions
cosmos/deep-sky.js      stars, exoplanets, nebulae, galaxies, structures
cosmos/layers/          one factory per scale
cosmos/shaders.js       guarded GLSL for Earth, Sun, nebulae, galaxies, jets
api/live-space.js       telemetry + Gemini/NVIDIA handler
api/nasa-media.js       NASA Image Library proxy
scripts/dev-server.js   zero-dependency static server and API bridge
scripts/check.js        node --check gate for every module
textures/               planetary and sky imagery, unchanged and preserved
```

## Data and imagery

Planetary positions use JPL's *Keplerian Elements for Approximate Positions of the Major Planets*. Deep-sky coordinates are J2000 RA/Dec with published distances. Live telemetry comes from wheretheiss.at, NOAA SWPC and Spaceflight News; crew data from the public Open Notify mirror; photography from the NASA Image and Video Library. Planetary textures are from the Solar System Scope / Three.js example sets. ASTRALIS is an independent interface and is not affiliated with NASA.
