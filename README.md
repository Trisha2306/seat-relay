# Seat Relay

[Interactive coach](https://trisha2306.github.io/seat-relay/) · [Automated checks](https://github.com/Trisha2306/seat-relay/actions)

Seat Relay is a MERN bus booking app with 70 cities, 15 bidirectional corridors and a navigable 50-seat coach. Each passenger can inspect their seat before booking. The planner gives priority to a single seat for the entire ride.

## Book a trip

1. Search cities by name or alias, such as Vizag or Bangalore. The destination list shows cities served from the origin. Choose a date within 30 days and up to four passengers. All times are in Indian Standard Time.
2. Compare times, fares and through seats. Filter for window seats, sort by price or open the route timeline. A +1 beside arrival means the next day.
3. Choose boarding and drop-off points. Select a passenger and a seat on the map or in the 3D cabin. Drag to look around and use the arrows to walk the aisle. Select another seat to compare the two.
4. Review the fare, hold the seats for up to two minutes and enter passenger details. Use a test number such as 9000000000. Choose UPI or card. Both test methods always succeed for a valid active reservation. No bank data is requested and no money moves.
5. Print the ticket, check the reporting time or open the boarding point in Maps. Use **My bookings** to reopen a ticket, or cancel before boarding to release the seats.

Try Hyderabad to Bengaluru for a through seat on an overnight service. For the optional seat-change flow, search Visakhapatnam to Rajahmundry and choose **View seat change** on Coastal Express AE1. The coach has no through seats for that trip. The passenger can accept a change at Tuni or book another departure.

The [interactive site](https://trisha2306.github.io/seat-relay/) stores practice bookings in the current browser. The Node app below uses MongoDB for shared availability and ticket lookup across devices.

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
- `shared/services.js` generates three departures per direction per corridor per day, including overnight services. The cities and timings are defined in `shared/network.js`. Each date, direction and departure has its own inventory. The planner intersects availability across every requested stretch and prefers adjacent seats for groups. If there are too few through seats, it checks each possible intermediate stop for a single optional change. It assigns each passenger a distinct seat on each requested stretch.
- Express validates the journey, seat plan, seat-change consent, passenger names and contact number. The browser cannot set the fare or payment status. The server records the simulated payment reference and reservation in the same write. The server calculates prices from the published timetable and refuses a hold after the passenger's boarding time.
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

The local tests cover geometry, availability, expiry, consent, retries and overlapping requests. The MongoDB integration check requires the environment variable. The browser test uses a 390 px viewport and checks city aliases, boarding points, cabin navigation, both payment methods, ticket retrieval in a second browser context and cancellation. Both database tests use isolated temporary databases.

## Code0 review

During assisted development, the Code0 VS Code extension reviewed three Seat Relay excerpts pasted into a new chat. The extension was still pointing at a different workspace. The tests in `test/trip.test.js` verify the findings independently.

| Task | Code0 feedback | Verification and outcome |
| --- | --- | --- |
| Seat matching | Check empty stretches and direct matches. | The function returns null for an empty stretch, and a direct match repeats the same ID. Tests confirmed both behaviours. |
| Hold expiry | Clarify the exact deadline and check that confirmation persists. | A hold expires at the deadline, so the strict comparison is intentional. The full function returns the updated reservations array. Tests cover exact expiry, confirmation and replay. |
| Concurrent booking | A trip-wide revision can reject unrelated requests. | Added bounded retries with fresh validation. Tests show one winner for a shared seat, both winners for disjoint pairs and no partial reservation. |

## Limits

The timetable, boarding points, initial occupancy and fares are illustrative. The UPI and card flows are local simulations. There is no live operator feed, payment provider, SMS service, account login or identity verification. The booking code grants access to the ticket, so keep it private. The public practice site saves data locally and cannot share availability across devices. The full app refreshes availability every two seconds and revalidates at checkout. The simulated coach travels at 40 km/h. Its 104 cm row spacing is measured between corresponding points on consecutive seats.
