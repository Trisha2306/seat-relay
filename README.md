# Seat Relay

[Interactive coach](https://trisha2306.github.io/seat-relay/) · [Automated checks](https://github.com/Trisha2306/seat-relay/actions)

A bus can have an empty seat on every stretch of a route and still have no single seat available for the whole journey. Seat Relay offers a single booking with a seat change at an intermediate stop. A passenger can inspect both seats in a navigable 3D coach before deciding.

## Book a trip

1. Search between Visakhapatnam, Tuni and Rajahmundry in either direction. Pick a date within the next 30 days and a party of one to four people. The timetable uses Indian Standard Time. The initial results show tomorrow's departures.
2. Compare the fare for the whole group, the boarding and arrival times, and whether anyone needs to change seats. Try the 06:40 Coastal Express for a change at Tuni or the evening Coromandel for a through seat.
3. Select a passenger and a stretch. Tap a seat in the map or the 3D cabin. Drag to look around, walk the 57 cm aisle and inspect the seat. The route sign, clock and lighting follow the chosen bus. The seat map works without WebGL 2.
4. Review the boarding point, drop-off, seats and fare. If anyone changes seats, accept the change. Hold the whole booking for up to two minutes, enter a name for each passenger and a contact mobile number, then confirm. The fare is due on boarding.
5. Print the ticket or copy the private booking code. **My bookings** lists tickets saved on this browser. In the full app you can retrieve a booking on another device with the full code. Cancel before boarding to release all the seats.

The [interactive site](https://trisha2306.github.io/seat-relay/) runs the entire flow in one browser using local storage. Use test names and a test mobile number such as 9000000000. The Node application below uses MongoDB for shared availability and ticket retrieval across browsers.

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

- React renders search results, the 50-seat selection, checkout and ticket. Three.js loads the Blender cockpit on demand. Shared seat coordinates keep the map and 3D cabin aligned. The renderer uses instanced road and landscape geometry, a planar mirror, bloom and tone mapping.
- `shared/services.js` creates three departures per direction per day. Each date, direction and departure has its own inventory. The planner prioritises a common seat and then minimises row changes, with a half-row penalty for crossing the aisle. It assigns each passenger a distinct seat on each requested stretch.
- Express validates the journey, seat plan, seat-change consent, passenger names and contact number. The browser cannot supply a fare. The server calculates prices from the published timetable and refuses a hold after the passenger's boarding time.
- MongoDB stores a document per departure. A conditional replacement writes the whole group once. If another client wins, the service reads the latest revision and checks every requested seat again. An overlapping plan receives HTTP 409. Expired holds and cancelled tickets release their seats. The ticket keeps its cancellation status.
- The full random booking code is sent in the `X-Booking-Key` header. The short reference printed on the ticket cannot retrieve or cancel a booking. The browser stores codes locally for quick access.

| Route | Purpose |
| --- | --- |
| `GET /api/calendar` | Today's date in India |
| `GET /api/departures?origin=Visakhapatnam&destination=Rajahmundry&date=YYYY-MM-DD&count=2` | Departures, available seats, suggested plans and total fares |
| `GET /api/trips/:id` | Current availability and the caller's own reservation |
| `POST /api/trips/:id` | Hold, confirm, release or cancel a group |
| `GET /api/ticket` | Retrieve one confirmed or cancelled booking using the private code |

## Tests

```sh
npm test
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test
npx playwright install chromium
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm run test:browser
```

The local tests cover geometry, availability, expiry, consent, retries and overlapping requests. The MongoDB integration check requires the environment variable. The browser test uses a 390 px viewport and checks search, the cabin, group checkout, ticket retrieval in a second browser context and cancellation. Both database tests use isolated temporary databases.

## Code0 review

During assisted development, the Code0 VS Code extension reviewed three Seat Relay excerpts pasted into a new chat. The extension was still pointing at a different workspace. The tests in `test/trip.test.js` verify the findings independently.

| Task | Code0 feedback | Verification and outcome |
| --- | --- | --- |
| Seat matching | Check empty stretches and direct matches. | The function returns null for an empty stretch, and a direct match repeats the same ID. Tests confirmed both behaviours. |
| Hold expiry | Clarify the exact deadline and check that confirmation persists. | A hold expires at the deadline, so the strict comparison is intentional. The full function returns the updated reservations array. Tests cover exact expiry, confirmation and replay. |
| Concurrent booking | A trip-wide revision can reject unrelated requests. | Added bounded retries with fresh validation. Tests show one winner for a shared seat, both winners for disjoint pairs and no partial reservation. |

## Limits

The timetable, boarding points, initial occupancy and fares are illustrative. There is no live operator feed, online payment, SMS service, account login or identity verification. The booking code grants access to the ticket, so keep it private. The public practice site saves data locally and cannot share availability across devices. The full app refreshes availability every two seconds and revalidates at checkout. The simulated coach travels at 40 km/h. Its 104 cm row spacing is measured between corresponding points on consecutive seats.
