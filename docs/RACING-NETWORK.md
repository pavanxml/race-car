# Live room movement and competitive AI

The original room loop waited for an HTTP reply before sending the next position.
With updates delivered 800 ms late, fast braking and steering could leave prediction tens
of metres from the owner's car. Improving the map did not fix this delivery delay.

Room members now establish a WebRTC data channel and send movement every 50 ms,
independently of room polling. Channels are unordered with no retransmission;
congested channels drop obsolete updates instead of accumulating a queue.
Monotonic ping/pong timing aligns the two clients' clocks. Live movement uses a
15 ms presentation delay and the actual simulated frame timestamp. Sequence
numbers prevent an older HTTP snapshot from overwriting newer live movement.

HTTP still owns membership, start lights, tyre/state fallback and classification.
Offers, answers and ICE candidates use the existing member JSON, so no database
migration is needed. The server bounds signalling data and returns it only to
its intended room member. Completed connections clear their stored handshake.
Healthy direct connections reduce HTTP polling to twice per second. When live
updates stop, polling returns to its normal cadence; failed connections retry.
Room exit closes the channels and timers.

Both participants need the updated app **and the room server must be deployed**.
Pushing this repository or uploading installers does not deploy the Sites server.
Older apps and servers remain compatible through HTTP. STUN helps establish
direct paths, but networks that require a TURN relay will still use HTTP; no
TURN credentials or paid relay service have been configured. Physical Android
devices and two separate internet connections must be checked before promising
direct connectivity on a particular network.

Protocol references: [WebRTC data-channel options](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createDataChannel)
and [Cloudflare's STUN endpoint](https://developers.cloudflare.com/realtime/turn/).

## Paddock opponents

AI no longer uses a roughly 44 m/s ceiling or slows down based on the player's
race position. A per-circuit speed plan uses corner curvature and braking
distance, including across the start/finish seam. Rookie, Challenger, Expert and
Legend have progressively faster straight-line pace, braking and cornering.
Chassis speed limits, tyre wear and punctures still apply.

Opponents choose a clear passing lane when closing on slower traffic. Lane changes
are gradual, preserve a committed target, and wait for adjacent or rapidly
approaching cars. The existing full-body collision solver remains active.

Each AI driver has seeded reaction times, tyre choices, pit thresholds and pace
variation. Occasional lock-ups or wide exits temporarily cost speed and increase
slip; drivers recover to their intended line. Tyre wear now uses their actual
braking and cornering, reduces grip, and can cause a puncture when exhausted.
Pit decisions forecast wear until the next opportunity, including on the final
lap when a puncture needs repair. Different compounds and thresholds stagger
stops; there is no command to send the whole grid into the pits together.

All drivers use the same 3.6-second PitStop service. AI cars have separate bays,
remain stationary during service, and display the same wheel removal/refitting
stages as the player. Nearby AI cars and the standings show a pit countdown.
Car-to-car impacts deflect cars sideways and can create a short suspension hop;
they do not directly damage tyres. AI retains the sideways impulse as it recovers.
Stopped AI cars also retain backward impact momentum. For 0.7 seconds after a
shove, steering yields to the impact and braking is gentler, allowing the car to
roll or slide aside before its driver resumes. A pushed finisher keeps its recorded
result and settles again; pit service remains stationary for the full timer.

Every driver records their final crossing once. Finish order is based on crossing
time, not subsequent travel. AI pulls aside and stops after the line while drivers
with laps remaining continue; the player's velocity and timer stop at the finish.
Following and passing share one clearance width, and signed circuit distances
prevent mutual following deadlocks on bends.

Online hosts can choose all 24 circuits regardless of career progress, including
new guests and installed-app profiles. The room API still rejects unknown track
IDs. Offline Grand Prix and career retain their existing progression locks.

## Validation

```sh
npm run typecheck
npm test
node scripts/test-peer-motion.mjs
```

The browser test uses two isolated hidden Electron/Chromium windows, real WebRTC,
the actual car assets and chase camera, and delayed signalling. It checks both
directions, packet loss/recovery, rendered models, and saves local screenshots in
`.sites-runtime`. It is a component driving test on a simple road, not a complete
installed-app or physical-phone race. On Linux it requires a display/Xvfb.

`tests/rooms.integration.mjs` exercises a local built Worker on port 8787 with
independent cookie jars, including twelve drivers and private signalling.
Motion regression tests include hard braking, changing steering direction,
packet jitter and stale HTTP replies. AI tests cover braking plans on all 24
circuits, difficulty progression, a completed pass and blocked lane changes.
The engine regression tests run the production fixed-step method without a GPU:
19-car races on Melbourne and Singapore, staggered stops, all 19 service bays at
60/120 Hz, final-lap puncture repairs, post-finish stopping and collision deflection
without tyre damage. Browser smoke testing additionally verifies the real grid
loads and renders. These tests do not replace the user's installed-app road test.

No new installer version is produced by these changes. Build and publish a new
version only after the source and server update are ready and the release is
requested.
