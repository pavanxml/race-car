# APEX Formula

A Formula-style browser racing game built with React, Three.js, Vinext and a Cloudflare Worker with D1 storage.

## Windows and Android apps

The installed apps bundle the same game engine and assets for offline solo racing, with device-local saves and online rooms connected to the hosted website. Download versioned Windows x64 installers and signed Android APKs from [GitHub Releases](https://github.com/pavanxml/race-car/releases). Read each release's validation notes before distributing it.

See [installation and controls](docs/INSTALL.md) and [build, signing and WSL release instructions](docs/BUILDING.md). Native app source is in `native/`; packaging and release commands are in `scripts/`. Installers are release assets and are excluded from the Git source history.

## Racing

- Six original teams, configurable liveries, full-size Formula models and animated drivers.
- A 24-round circuit progression, Grand Prix races against 19 AI drivers, and solo time attack.
- Guest-friendly online rooms for 2–12 drivers, shared starts, player names, live positions and race results.
- Throttle, braking and reverse, ERS, steering sensitivity, four cameras, tyre wear, punctures and pit-stop tyre changes.
- Keyboard and touch controls, optional tilt steering, fullscreen recovery and adaptive graphics.
- Full-body car contact, AI braking for occupied lanes, and separation of overlapping multiplayer predictions.

Opponent rendering combines surfaces, uses lighter distant models and reduces detail earlier in crowded packs. Multiplayer ignores old updates, predicts short gaps and eases position corrections over multiple frames. Actual frame rate depends on the device, browser and scene. Multiplayer uses HTTP polling and client-reported simulation; it is intended for casual racing rather than authoritative competitive racing.

Online races keep the circuit map visible in compact layouts. Each racer has a
numbered map badge and name; clustered badges separate with lines to their actual
positions. The nearby-car radar shows traffic within 45 metres, including cars
behind and alongside you. Motion prediction accounts for reply transit time and
update cadence, so delayed HTTP replies do not immediately brake an overtaking
car. Repeated packets still expire, and disconnected cars ease to a stop.

## Run locally (Windows, Linux or WSL)

Use Node.js 24 and npm. Install dependencies inside the OS that will run the game; do not reuse Windows `node_modules` from WSL.

```sh
npm ci
npm run build
```

On a fresh checkout, initialize the local database once:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_fast_sphinx.sql
npm run dev
```

Open the Local URL printed by the server, normally `http://127.0.0.1:5173/`. Guest races work without signing in. Local account sign-in uses a development identity. Do not replay the migration against an already initialized database.

For a built Worker preview, stop the dev server, then run:

```sh
npm start -- --port 8787
```

Run only one local server against the same `.wrangler/state` database at a time. Each multiplayer participant needs access to the same server URL; `localhost` on a different computer is a different server.

## Controls

| Control | Action |
| --- | --- |
| W / Up | GAS |
| S / Down | Brake; keep held at a standstill to reverse |
| A / D / Left / Right | Steer |
| Shift | ERS boost |
| Space | Drift |
| C | Change camera |
| R | Reset to track |
| P | Request pit stop |
| Escape | Pause an offline race / leave fullscreen |

The fullscreen button remains available in the compact layout. The pause and steering setup screens also provide a way back into fullscreen. Online races continue while the race menu is open.

## Checks

```sh
npx tsc --noEmit
node --test tests/*.test.mjs
npm run build
```

With the built local Worker running on port 8787:

```sh
node tests/rooms.integration.mjs
```

The room checks use independent local guest sessions, including a twelve-driver grid and movement delivery from every driver to every other driver. Motion tests cover 400–1,200 ms HTTP delays, duplicated and reordered packets, clock corrections, turns, long gaps, resets and large corrections. Map tests check twelve overlapping badges and relative left/right/ahead/behind positions. Integration tests target local previews, not the published service; they can also run against `npm run dev -- --port 8787` with an initialized local database.

## Project layout

- `app/ui/`: menus, multiplayer lobby, HUD, controls and fullscreen handling.
- `app/game/scene.ts`: race loop, AI, rendering and remote cars.
- `app/game/racing-model.ts`: opponent batching and distance detail.
- `app/game/remote-car.ts`: timestamped multiplayer motion and correction smoothing.
- `app/game/physics.ts`, `race-systems.ts`: driving, tyres and pit stops.
- `app/game/car-contact.ts`: oriented car collision bodies, contact response and traffic braking.
- `app/api/`: game, championship and room endpoints.
- `db/`, `drizzle/`: database schema and initial migration.
- `public/`: locally served models, textures, decoders, fonts and asset credits.

The existing Sites deployment is configured by `.openai/hosting.json`. A GitHub push stores the source; it does not itself deploy the site. Local databases, credentials, dependencies and generated build output are excluded from Git.

## Assets

Keep the asset credits and licenses when copying or publishing the repository. Formula model information is in `public/models/formula/README.txt`; texture and HDR sources are in `public/materials/credits.json`. Fonts and model assets include their own license files. Circuit-selection artwork is a preview illustration rather than an in-game screenshot. The game does not use official Formula 1 team branding.
