import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { MongoClient } from 'mongodb'
import { seats, initialTrip, holdMs, change, inventory, suggest, routeFor, lightingFor, layout } from '../shared/trip.js'
import { createApp } from '../server/app.js'
import { openTrips } from '../server/store.js'
import { memory } from './memory.js'
import { services, groupPlan, price, travelDate, searchFor } from '../shared/services.js'
import { reserve, ticket } from '../shared/booking.js'

const firstBus = services('2026-12-28', false)[0]
const { schedule } = firstBus
const hold = { type: 'hold', token: randomUUID(), plans: [[14, 12]], consent: true }
const update = (trip, action, now) => change(trip, action, now, firstBus)

test('50 unique positions, with two front seats and twelve full rows', () => {
  assert.equal(seats.length, 50)
  assert.equal(new Set(seats.map(s => [s.x, s.z].join())).size, 50)
  assert.equal(seats.filter(s => s.row === 0).length, 2)
  assert.equal(seats[13].position, 'Window')
  assert.equal(seats[11].position, 'Aisle')
})

test('lighting follows the scheduled departure and changes at time boundaries', () => {
  assert.equal(lightingFor(schedule[0].time), 'Morning')
  assert.equal(lightingFor(schedule[1].time), 'Day')
  assert.equal(lightingFor('17:00'), 'Evening')
  assert.equal(lightingFor('19:00'), 'Night')
  assert.equal(lightingFor('05:29'), 'Night')
})

test('the aisle and row spacing match the seat positions', () => {
  assert.equal(Math.round((seats[0].x-seats[3].x-2*layout.armOffset-.047)*100), 57)
  assert.equal(Math.round((seats[4].z-seats[0].z)*100), 104)
  assert.ok(seats.at(-1).z + .38 < layout.end)
})

test('prefer a through seat, otherwise the shortest walk. Empty legs return null', () => {
  assert.deepEqual(suggest([[2, 4], [4, 8]]), [4, 4])
  assert.deepEqual(suggest([[1, 14], [12, 49]]), [14, 12])
  assert.equal(suggest([[], [2]]), null)
  assert.equal(suggest([[1], []]), null)
})

test('invalid plans, missing consent and unavailable seats leave the trip intact', () => {
  const trip = initialTrip()
  assert.throws(() => update(trip, { ...hold, consent: false }, 0), /Confirm/)
  for (const plan of [[null, null], [14], [14, 51], [14, '12'], [14, 14], [14, 0]]) {
    assert.throws(() => update(trip, { ...hold, plans: [plan] }, 0))
  }
  assert.deepEqual(trip, initialTrip())
})

test('single-leg bookings reserve only the requested stretch and restore its endpoints', () => {
  const trip = { ...initialTrip(), free: [[14], [14]] }
  const first = suggest(trip.free, 0, 1)
  const second = suggest(trip.free, 1, 2)
  assert.deepEqual(first, [14, null])
  assert.deepEqual(second, [null, 14])
  const held = update(trip, { ...hold, plans: [first], consent: false }, 0)
  assert.deepEqual(inventory(held, 1), [[], [14]])
  const both = update(held, { ...hold, token: randomUUID(), plans: [second], consent: false }, 1)
  assert.deepEqual(inventory(both, 2), [[], []])
  assert.equal(routeFor(both.reservations[0].plans[0]).destination, 'Tuni')
  assert.equal(routeFor(both.reservations[1].plans[0]).origin, 'Tuni')
  assert.equal(routeFor(hold.plans[0]).destination, 'Rajahmundry')
  assert.throws(() => update(held, { ...hold, token: randomUUID(), plans: [[14, 14]] }, 2), /taken/)
})

test('the ticket uses the selected fare and validates the passenger name', () => {
  assert.equal(price([[14, null]], firstBus), 220)
  assert.equal(price([[null, 12]], firstBus), 190)
  assert.equal(price(hold.plans, firstBus), 410)
  const trip = update(initialTrip(), hold, 0)
  const confirm = { type: 'confirm', token: hold.token, names: ['Test Passenger'], mobile: '9000000000' }
  for (const passenger of [' ', 'A', '1234', 'a'.repeat(61), null]) {
    assert.throws(() => update(trip, { ...confirm, names: [passenger] }, 1), /passenger name/)
  }
  const booked = update(trip, { ...confirm, names: ['  N.  Rao  '] }, 1)
  assert.equal(booked.reservations[0].names[0], 'N. Rao')
  assert.equal(trip.reservations[0].confirmed, false)
})

test('hold expires at the exact deadline and both seats reopen', () => {
  const trip = update(initialTrip(), hold, 0)
  assert.equal(inventory(trip, holdMs - 1)[0].includes(14), false)
  assert.deepEqual(inventory(trip, holdMs), trip.free)
  assert.throws(() => update(trip, { ...hold, type: 'confirm' }, holdMs), /expired/)
})

test('confirmation survives expiry and repeated requests are idempotent', () => {
  const trip = update(initialTrip(), hold, 0)
  assert.equal(update(trip, hold, 1), trip)
  const confirm = { type: 'confirm', token: hold.token, names: ['Test Passenger'], mobile: '9000000000' }
  const booked = update(trip, confirm, holdMs - 1)
  assert.equal(update(booked, confirm, holdMs), booked)
  assert.equal(inventory(booked, holdMs)[1].includes(12), false)
  assert.throws(() => update(booked, { ...confirm, type: 'release' }, holdMs))
})

test('release restores both legs', () => {
  const trip = update(initialTrip(), hold, 0)
  const released = update(trip, { type: 'release', token: hold.token }, 1)
  assert.deepEqual(inventory(released, 1), trip.free)
})

async function checkRace(t, store) {
  const server = createApp(store).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const service = services(travelDate(Date.now(), 1), false)[0]
  const url = 'http://127.0.0.1:' + server.address().port + '/api/trips/' + service.id
  const send = plan => fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Booking-Key': randomUUID() },
    body: JSON.stringify({ type: 'hold', consent: true, plans: [plan] })
  })
  const [a, b] = await Promise.all([send([14, 12]), send([14, 18])])
  assert.deepEqual([a.status, b.status].sort(), [200, 409])
  const trip = await store.read(service)
  assert.equal(trip.reservations.length, 1)
  const loser = a.status === 409 ? 12 : 18
  const publicView = await (await fetch(url)).json()
  assert.equal(publicView.own, undefined)
  assert.equal(publicView.free[1].includes(loser), true)
  const [c, d] = await Promise.all([send([1, 4]), send([8, 26])])
  assert.deepEqual([c.status, d.status], [200, 200])
  assert.equal((await store.read(service)).reservations.length, 3)
}

test('HTTP races reject overlapping plans and accept disjoint plans', t => checkRace(t, memory()))

test('MongoDB conditional writes and persistence', { skip: !process.env.TEST_MONGODB_URI }, async t => {
  const client = new MongoClient(process.env.TEST_MONGODB_URI)
  const db = client.db('relay_test_' + randomUUID())
  t.after(async () => {
    try { await db.dropDatabase() } finally { await client.close() }
  })
  const store = await openTrips(db)
  await checkRace(t, store)
  const service = services(travelDate(Date.now(), 1), false)[0]
  assert.deepEqual(await (await openTrips(db)).read(service), await store.read(service))
})

test('search uses Indian dates, boarding time and the correct direction', () => {
  const now = Date.parse('2026-12-27T08:00:00+05:30')
  const query = { date: travelDate(now), origin: 'Rajahmundry', destination: 'Visakhapatnam', count: 2 }
  const result = searchFor(query, now)
  assert.equal(result.departures.length, 2)
  assert.equal(result.departures[0].schedule[0].city, 'Rajahmundry')
  assert.equal(searchFor({ ...query, origin: 'Tuni' }, now).departures.length, 3)
  assert.throws(() => searchFor({ ...query, date: '2026-02-30' }, now))
  assert.throws(() => searchFor({ ...query, count: 5 }, now))
  assert.throws(() => searchFor({ ...query, destination: query.origin }, now))
  assert.throws(() => searchFor({ ...query, date: travelDate(now, 31) }, now))
})

test('group holds reserve all stretches together and cancellation restores all seats', async () => {
  const now = Date.now()
  const clock = () => now
  const store = memory()
  const [first, second] = services(travelDate(now, 1), false)
  const plans = groupPlan(initialTrip().free, 0, 2, 2)
  const token = randomUUID()
  const action = { type: 'hold', plans, token, consent: true }
  assert.equal(price(plans, first), 820)
  assert.equal(groupPlan([[1, 2], [2]], 0, 2, 2), null)
  assert.throws(() => update(initialTrip(), { ...action, plans: [plans[0], plans[0]] }, now))
  assert.throws(() => update(initialTrip(), { ...action, plans: [plans[0], [1, null]] }, now))
  const held = await reserve(store, first.id, action, clock)
  assert.deepEqual(held.free.map(pool => pool.length), [6, 6])
  assert.equal((await store.read(second)).reservations.length, 0)
  await assert.rejects(ticket(store, token, now), /not found/)
  const confirm = { type: 'confirm', token, names: ['Ravi', 'Asha'], mobile: '9000000000' }
  await assert.rejects(reserve(store, first.id, { ...confirm, mobile: '1' }, clock), /mobile/)
  await assert.rejects(reserve(store, first.id, { ...confirm, names: ['Ravi'] }, clock), /passenger/)
  const booked = await reserve(store, first.id, confirm, clock)
  assert.deepEqual((await ticket(store, token, now)).own, booked.own)
  const cancel = { type: 'cancel', token }
  await assert.rejects(reserve(store, first.id, cancel, () => first.schedule[0].at), /departure/)
  const cancelled = await reserve(store, first.id, cancel, clock)
  assert.deepEqual(cancelled.free, initialTrip().free)
  assert.equal((await ticket(store, token, now)).own.cancelled, now)
  assert.deepEqual(await reserve(store, first.id, cancel, clock), cancelled)
})
