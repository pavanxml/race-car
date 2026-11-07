# APEX Formula

A playable Formula-style browser racing game with original constructors, detailed procedural open-wheel cars, three Grand Prix environments, and SQLite-backed progression.

## Start locally

Requires Node.js 24 (22.13+ supported) and npm.

1. Run `npm install`.
2. Run `npm run build` to create the local Worker configuration.
3. On a fresh checkout, initialize the local SQLite database once:

   `node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_fast_sphinx.sql`

4. Run `npm run dev` and open the printed local URL, normally http://127.0.0.1:5173/.
5. Choose the driver profile and sign in. Local preview simulates a development identity; hosted sign-in uses the platform's authenticated account.

The database is already initialized in the delivered workspace. Guest Grand Prix and time attack work without sign-in; saved progression requires an account. Do not replay an applied migration.

## Play

- W / up: throttle; S / down: brake.
- A / D or left / right: steer.
- Shift: deploy ERS; braking and coasting recover energy.
- Space: handbrake / drift recovery.
- C: cycle chase, halo cockpit, and elevated cameras.
- R: recover the car to the circuit. Escape: pause an offline race.
- Touch steering, throttle, brake, drift, and ERS controls appear on mobile. Landscape offers more track visibility.

Choose Graphics quality and audio volume from Settings. High includes a reflective garage floor and dynamic shadows. Balanced and Performance reduce GPU demand.

## Implemented

- Six original Formula constructors with open wheels, slick tires, suspension wishbones, front and rear wings, carbon floor and diffuser, halo, driver helmet, steering wheel, race numbers, and team graphics.
- A rotating 3D showroom with paint preview, saved liveries, car purchasing and selection, power-unit upgrades, aero upgrades, and ERS upgrades. Car collection thumbnails are rendered from the real 3D models.
- Three distinct closed circuits: Azure Bay GP, Marina Night GP, and Sakhir Dunes GP. Circuit geometry is original and inspired by coastal, city-night, and desert settings.
- Pit buildings, hospitality windows, race-control tower, tiered grandstands and spectators, safety barriers and catch fencing, braking boards, sponsors, floodlights, terrain, trees, coastal architecture, and marina boats.
- Fixed-step vehicle dynamics: speed-sensitive steering, lateral tire grip, speed-dependent downforce approximation, drag, braking, drift slip, ERS recovery/deployment, boundaries, and AI collision response.
- Five AI drivers with curvature-dependent speeds, lateral racing lines, three difficulties, and modest pace adaptation.
- Six championship chapters, podium unlocks, credit rewards, experience, six achievements, solo time attack, lap records, and race history.
- Five-light starts, live timing, positions, sector progress, track map, eight-speed display, RPM lights, ERS meter, pause and results screens.
- Procedural hybrid-engine sound, gear-frequency changes, tire/air effects, mute and volume controls.
- Multiplayer room codes, up to six authenticated drivers, host-controlled synchronized starts, interpolated opponent positions, and shared finish progress. The same site must be accessible to every participant.

## SQLite and server

Cloudflare D1 is the hosted SQLite database. The local preview persists SQLite under `.wrangler/state/v3/d1`; runtime data is ignored by Git and is never included in deployment archives.

`db/schema.ts` and `drizzle/0000_fast_sphinx.sql` define accounts, profiles, cars, races, achievements, rooms, and members. Account ownership is enforced on server requests. Purchases and upgrades debit credits in atomic D1 batches; repeated result submissions cannot duplicate rewards. Career gates, room membership, host permissions, and basic result plausibility are checked server-side.

The private deployment uses platform authentication. Keep the current sharing policy when deploying. Multiplayer with additional people requires those people to have access to the site.

## Architecture

- `app/ui/Apex.tsx`: responsive paddock, garage, championship, lobbies, timing board, dialogs and racing HUD.
- `app/game/scene.ts`: renderer, showroom, track construction, cameras, AI, audio and fixed-step race loop.
- `app/game/formula.ts`: detailed Formula car geometry and liveries.
- `app/game/circuit.ts`: terrain and circuit infrastructure.
- `app/game/physics.ts`: independently testable vehicle dynamics and ordered-sector lap validation.
- `app/game/optimize.ts`: material-based static geometry batching.
- `app/game/map.ts`: circuit-consistent map path sampling.
- `app/api/game/route.ts`: profile, garage and progression API.
- `app/api/rooms/route.ts`: authenticated multiplayer room and state API.

Three.js rendering is dynamically loaded, static geometry is batched, repeated objects are instanced, pixel density is capped, and renderer resources are disposed when views change. The showroom renders at up to 30 fps and stops rendering when its document is hidden. Gameplay rendering remains frame driven, with physics integrated at 120 Hz.

## Validation

- `npx tsc --noEmit`
- `node --test tests/physics.test.mjs tests/circuits.test.mjs` — eight checks, including physics-driven completion of all three circuits.
- `npm run build`
- `npm start -- --port 8787`, then `node tests/api.integration.mjs` — 23 checks using disposable local accounts, including purchases, result idempotency, achievements, career gates, and two-driver room synchronization. Never aim these identity-simulation tests at a hosted service. The test handles a transient local Wrangler 503 after a rejected cross-origin request.
- Browser QA covered the desktop paddock, 3D garage, race setup and rendering, keyboard driving, and a 390-pixel mobile layout and touch HUD. Real phone hardware, wide-area network races, and long-duration endurance/performance testing remain to be measured.

## Current engineering limits

The driving model is a planar bicycle model with approximate grip and downforce. Full suspension dynamics, tire heat/wear, weather simulation, pit-stop strategy, and damage deformation are not implemented. The game uses original Formula-style cars and circuits, without official Formula 1 teams or licensed circuit replicas.

Multiplayer uses HTTP state updates approximately four times per second with interpolation and SQLite room storage. Position simulation and finish positions are client reported; this transport and validation are suited to casual rooms, not authoritative competitive racing or anti-cheat. Offline pausing stops the local race; online race timing continues when its menu is open.

Circuit-selection images are generated concept artwork, not screenshots of gameplay. `ASSET_PROMPTS.json` records the exact prompts and built-in image generation tool used. Final project assets are `public/circuits/coast.webp`, `public/circuits/neon.webp`, and `public/circuits/canyon.webp`.
