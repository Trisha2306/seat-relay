# Seat Relay

[Interactive coach](https://trisha2306.github.io/seat-relay/) · [Automated checks](https://github.com/Trisha2306/seat-relay/actions)

A bus can have an empty seat on every stretch of a route and still have no single seat available for the whole journey. Seat Relay offers a single booking with a seat change at an intermediate stop. A passenger can inspect both seats in a navigable 3D coach before deciding.

## Try the journey

1. Select the boarding stop and destination. Walk toward the driver to see the selected journey on the sign above the windshield and the destination on the dashboard. For the full Visakhapatnam–Rajahmundry departure, eight seats are available on each stretch. The two sets have no common seat.
2. Drag inside the cabin to look around. Use the arrows to walk the 57 cm aisle, switch on the reading light or look out the rear window. From **Cabin overview**, press the down arrow to turn around at the back of the coach. The scenery moves automatically. Lighting and the clock follow the selected stretch, starting at 06:40 or 09:10. Select a seat on the map or tap an available seat in the cabin. The seat map and camera share the same 50 positions.
3. Switch from **Seat 14** to **Seat 12** in the journey bar. The first is a right window seat and the second a left aisle seat in the same row. The change happens at Tuni.
4. Review both seats and the fare. Accept the change, hold the reservation for two minutes and enter a passenger name. Confirm to open a printable ticket, or release the hold to change seats.
5. In the hosted demonstration, the circular arrow restores the departure. The demo saves bookings in the current browser. The full app uses MongoDB and shares inventory across clients.

## Setup

Install Node.js 22.12+ and Docker, or use an existing MongoDB 8 instance.

```sh
npm ci
docker compose up -d mongo
npm run build
npm start
```

Open http://127.0.0.1:3048. Set `MONGODB_URI` to use another MongoDB host. For development, run `npm run dev:api` and `npm run dev` in separate terminals. The static demo can be rebuilt with `npm run build:demo` and served from `docs/`.

## Implementation

- React renders the map, journey controls and checkout. Three.js loads the Blender cockpit from a GLB file, builds the passenger area from shared seat coordinates and animates a camera between positions. Instanced geometry builds the road, houses, palms, grass and roadside lights. The rear window, exit markings and safety fittings are part of the cabin model. The sky and upholstery are generated in code. The renderer uses a planar rear-view mirror, depth-based light scattering, bloom and tone mapping on supported GPUs. A 2D map remains usable without WebGL 2.
- `shared/trip.js` tracks two sets of available seats. A null entry in a plan means the passenger does not travel on that stretch. For a full journey it prioritises a common seat. If none exists, it minimises row changes and uses a half-row penalty for crossing the aisle. Empty stretches return no plan.
- Express exposes `GET /api/trip` for availability and `POST /api/trip` for hold, confirm and release. A random per-session key identifies a reservation. The client refreshes availability every two seconds.
- MongoDB stores one trip document. A conditional replacement checks the revision and saves the whole plan once. In a race the API rereads the trip and validates all requested seats again, up to three attempts. A conflict returns HTTP 409. The API rejects invalid requests with 400 and reports storage failures with 503.

## Tests

```sh
npm test
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test
npx playwright install chromium
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm run test:browser
```

The local tests cover geometry, availability, expiry, consent, retries and overlapping requests. The MongoDB integration check requires the environment variable. The browser test uses a 390 px viewport and verifies the ticket survives reload. Both database tests use isolated temporary databases.

## Code0 review

During assisted development, the Code0 VS Code extension reviewed three Seat Relay excerpts pasted into a new chat. The extension was still pointing at a different workspace. The tests in `test/trip.test.js` verify the findings independently.

| Task | Code0 feedback | Verification and outcome |
| --- | --- | --- |
| Seat matching | Check empty stretches and direct matches. | The function returns null for an empty stretch, and a direct match repeats the same ID. Tests confirmed both behaviours. |
| Hold expiry | Clarify the exact deadline and check that confirmation persists. | A hold expires at the deadline, so the strict comparison is intentional. The full function returns the updated reservations array. Tests cover exact expiry, confirmation and replay. |
| Concurrent booking | A trip-wide revision can reject unrelated requests. | Added bounded retries with fresh validation. Tests show one winner for a shared seat, both winners for disjoint pairs and no partial reservation. |

## Limits

This is one fixed departure for one passenger per booking. Times, boarding points and fares are illustrative. Use a test name in the public demo. The 3D scenery and instruments simulate a coach at 40 km/h. The 104 cm row spacing is measured between corresponding points on successive seats. It has no external operator integration, payment, user accounts or passenger identity verification. Seat positions are illustrative. The shared document suits a small coach, and the two-second refresh can briefly show stale availability. The server checks availability again before committing a hold.
