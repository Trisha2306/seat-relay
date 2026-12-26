import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { MongoClient } from 'mongodb'
import { seats, initialTrip, holdMs, change, inventory, suggest, routeFor, lightingFor, layout, price, stretches } from '../shared/trip.js'
import { createApp } from '../server/app.js'
import { openTrips } from '../server/store.js'
import { memory } from './memory.js'
import { cities, destinations } from '../shared/network.js'
import { serviceFor, groupPlan, travelDate, searchFor, seedFor } from '../shared/services.js'
import { reserve, ticket, search } from '../shared/booking.js'

const firstBus = serviceFor('2026-12-28-E01', Date.parse('2026-12-27'), true)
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
  const first = groupPlan(trip.free, 0, 1, 1)[0]
  const second = groupPlan(trip.free, 1, 2, 1)[0]
  assert.deepEqual(first, [14, null])
  assert.deepEqual(second, [null, 14])
  const held = update(trip, { ...hold, plans: [first], consent: false }, 0)
  assert.deepEqual(inventory(held, 1), [[], [14]])
  const both = update(held, { ...hold, token: randomUUID(), plans: [second], consent: false }, 1)
  assert.deepEqual(inventory(both, 2), [[], []])
  assert.equal(routeFor(both.reservations[0].plans[0], schedule).destination, 'Tuni')
  assert.equal(routeFor(both.reservations[1].plans[0], schedule).origin, 'Tuni')
  assert.equal(routeFor(hold.plans[0], schedule).destination, 'Rajahmundry')
  assert.throws(() => update(held, { ...hold, token: randomUUID(), plans: [[14, 14]] }, 2), /taken/)
})

test('the ticket uses the selected fare and validates the passenger name', () => {
  assert.equal(price([[14, null]], firstBus), 220)
  assert.equal(price([[null, 12]], firstBus), 190)
  assert.equal(price(hold.plans, firstBus), 410)
  const trip = update(initialTrip(), hold, 0)
  const confirm = { type: 'confirm', token: hold.token, names: ['Test Passenger'], mobile: '9000000000', method: 'UPI' }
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
  const confirm = { type: 'confirm', token: hold.token, names: ['Test Passenger'], mobile: '9000000000', method: 'UPI' }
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
  const service = serviceFor(travelDate(Date.now(), 1) + '-AE1', Date.now())
  const url = 'http://127.0.0.1:' + server.address().port + '/api/trips/' + service.id
  const send = plan => fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Booking-Key': randomUUID() },
    body: JSON.stringify({ type: 'hold', consent: true, plans: [[plan[0], plan[0], plan[1], null, null]] })
  })
  const [a, b] = await Promise.all([send([14, 12]), send([14, 18])])
  assert.deepEqual([a.status, b.status].sort(), [200, 409])
  const trip = await store.read(service)
  assert.equal(trip.reservations.length, 1)
  const loser = a.status === 409 ? 12 : 18
  const publicView = await (await fetch(url)).json()
  assert.equal(publicView.own, undefined)
  assert.equal(publicView.free[2].includes(loser), true)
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
  const service = serviceFor(travelDate(Date.now(), 1) + '-AE1', Date.now())
  assert.deepEqual(await (await openTrips(db)).read(service), await store.read(service))
})

test('search uses Indian dates, boarding time and the correct direction', () => {
  const now = Date.parse('2026-12-27T08:00:00+05:30')
  const query = { date: travelDate(now), origin: 'Rajahmundry', destination: 'Visakhapatnam', count: 2 }
  const result = searchFor(query, now)
  assert.ok(result.length > 0)
  assert.ok(result.every(item => item.service.schedule[item.from].at > now))
  assert.equal(result[0].service.schedule[result[0].from].city, 'Rajahmundry')
  assert.ok(searchFor({ ...query, origin: 'Tuni' }, now).length > 0)
  assert.throws(() => searchFor({ ...query, date: '2026-02-30' }, now))
  assert.throws(() => searchFor({ ...query, count: 5 }, now))
  assert.throws(() => searchFor({ ...query, destination: query.origin }, now))
  assert.throws(() => searchFor({ ...query, date: travelDate(now, 31) }, now))
})

test('group holds reserve all stretches together and cancellation restores all seats', async () => {
  const now = Date.now()
  const clock = () => now
  const store = memory()
  const first = serviceFor(travelDate(now, 1) + '-AE1', now)
  const second = serviceFor(travelDate(now, 1) + '-AE2', now)
  const plans = groupPlan(seedFor(first).free, 0, 3, 2, true)
  const token = randomUUID()
  const action = { type: 'hold', plans, token, consent: true }
  assert.equal(price(plans, first), 840)
  assert.equal(groupPlan([[1, 2], [2]], 0, 2, 2), null)
  assert.throws(() => change(seedFor(first), { ...action, plans: [plans[0], plans[0]] }, now, first), /different seat/)
  assert.throws(() => change(seedFor(first), { ...action, plans: [plans[0], [1, null, null, null, null]] }, now, first), /continuous/)
  const held = await reserve(store, first.id, action, clock)
  assert.deepEqual(held.free.slice(0, 3).map(pool => pool.length), [6, 6, 6])
  assert.equal((await store.read(second)).reservations.length, 0)
  await assert.rejects(ticket(store, token, now), /not found/)
  const confirm = { type: 'confirm', token, names: ['Ravi', 'Asha'], mobile: '9000000000', method: 'UPI' }
  await assert.rejects(reserve(store, first.id, { ...confirm, mobile: '1' }, clock), /mobile/)
  await assert.rejects(reserve(store, first.id, { ...confirm, names: ['Ravi'] }, clock), /passenger/)
  const booked = await reserve(store, first.id, confirm, clock)
  assert.deepEqual((await ticket(store, token, now)).own, booked.own)
  const cancel = { type: 'cancel', token }
  await assert.rejects(reserve(store, first.id, cancel, () => first.schedule[0].at), /departure/)
  const cancelled = await reserve(store, first.id, cancel, clock)
  assert.deepEqual(cancelled.free, seedFor(first).free)
  assert.equal((await ticket(store, token, now)).own.cancelled, now)
  assert.deepEqual(await reserve(store, first.id, cancel, clock), cancelled)
})


test('every city has a valid bookable route, including overnight departures', async () => {
  const now = Date.now()
  const date = travelDate(now, 1)
  assert.ok(cities.length >= 50)
  for (const origin of cities) {
    const destination = destinations(origin)[0]
    const results = await search(memory(), { origin, destination, date, count: 4 }, now)
    assert.ok(results.some(item => item.plans && !item.change))
    for (const item of results) {
      assert.equal(item.service.schedule[item.from].date, date)
      assert.equal(item.service.schedule[item.to].city, destination)
      assert.deepEqual(serviceFor(item.service.id, now), item.service)
    }
  }
})

test('through seats take priority, test payments use the server fare and replay only once', async () => {
  const now = Date.now()
  const store = memory()
  const service = serviceFor(travelDate(now, 1) + '-FE2', now)
  const free = seedFor(service).free
  const plans = groupPlan(free, 0, free.length, 2)
  const token = randomUUID()
  const hold = { type: 'hold', plans, token, board: 1, drop: 1 }
  assert.equal(stretches(plans[0]).length, 1)
  await assert.rejects(reserve(store, service.id, { ...hold, board: 99 }), /boarding/)
  await assert.rejects(reserve(store, service.id, { ...hold, consent: true,
    plans: [[1, 2, 2, 2, 2]] }), /Through seats/)
  await reserve(store, service.id, hold)
  const action = { type: 'confirm', token, names: ['Asha', 'Kavya'], mobile: '9000000000', amount: 1 }
  await assert.rejects(reserve(store, service.id, action), /UPI/)
  const { own } = await reserve(store, service.id, { ...action, method: 'Card' })
  assert.equal(own.payment.amount, price(plans, service))
  assert.equal(own.payment.status, 'success')
  const duplicate = await reserve(store, service.id, { ...action, method: 'UPI' })
  assert.deepEqual(duplicate.own.payment, own.payment)
})
