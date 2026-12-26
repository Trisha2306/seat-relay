import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { MongoClient } from 'mongodb'
import { seats, initialTrip, holdMs, change, inventory, suggest, routeFor, fareFor, lightingFor, schedule, layout } from '../shared/trip.js'
import { createApp } from '../server/app.js'
import { openTrip } from '../server/store.js'

const hold = { type: 'hold', token: randomUUID(), plan: [14, 12], consent: true }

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
  assert.throws(() => change(trip, { ...hold, consent: false }, 0), /Confirm/)
  for (const plan of [[null, null], [14], [14, 51], [14, '12'], [14, 14], [14, 0]]) {
    assert.throws(() => change(trip, { ...hold, plan }, 0))
  }
  assert.deepEqual(trip, initialTrip())
})

test('single-leg bookings reserve only the requested stretch and restore its endpoints', () => {
  const trip = { ...initialTrip(), free: [[14], [14]] }
  const first = suggest(trip.free, 0, 1)
  const second = suggest(trip.free, 1, 2)
  assert.deepEqual(first, [14, null])
  assert.deepEqual(second, [null, 14])
  const held = change(trip, { ...hold, plan: first, consent: false }, 0)
  assert.deepEqual(inventory(held, 1), [[], [14]])
  const both = change(held, { ...hold, token: randomUUID(), plan: second, consent: false }, 1)
  assert.deepEqual(inventory(both, 2), [[], []])
  assert.equal(routeFor(both.reservations[0].plan).destination, 'Tuni')
  assert.equal(routeFor(both.reservations[1].plan).origin, 'Tuni')
  assert.equal(routeFor(hold.plan).destination, 'Rajahmundry')
  assert.throws(() => change(held, { ...hold, token: randomUUID(), plan: [14, 14] }, 2), /taken/)
})

test('the ticket uses the selected fare and validates the passenger name', () => {
  assert.equal(fareFor([14, null]), 220)
  assert.equal(fareFor([null, 12]), 190)
  assert.equal(fareFor(hold.plan), 410)
  const trip = change(initialTrip(), hold, 0)
  const confirm = { type: 'confirm', token: hold.token }
  for (const passenger of [' ', 'A', '1234', 'a'.repeat(61), null]) {
    assert.throws(() => change(trip, { ...confirm, passenger }, 1), /passenger name/)
  }
  const booked = change(trip, { ...confirm, passenger: '  N.  Rao  ' }, 1)
  assert.equal(booked.reservations[0].passenger, 'N. Rao')
  assert.equal(trip.reservations[0].confirmed, false)
})

test('hold expires at the exact deadline and both seats reopen', () => {
  const trip = change(initialTrip(), hold, 0)
  assert.equal(inventory(trip, holdMs - 1)[0].includes(14), false)
  assert.deepEqual(inventory(trip, holdMs), trip.free)
  assert.throws(() => change(trip, { ...hold, type: 'confirm' }, holdMs), /expired/)
})

test('confirmation survives expiry and repeated requests are idempotent', () => {
  const trip = change(initialTrip(), hold, 0)
  assert.equal(change(trip, hold, 1), trip)
  const confirm = { type: 'confirm', token: hold.token }
  const booked = change(trip, confirm, holdMs - 1)
  assert.equal(change(booked, confirm, holdMs), booked)
  assert.equal(inventory(booked, holdMs)[1].includes(12), false)
  assert.throws(() => change(booked, { ...confirm, type: 'release' }, holdMs))
})

test('release restores both legs', () => {
  const trip = change(initialTrip(), hold, 0)
  const released = change(trip, { type: 'release', token: hold.token }, 1)
  assert.deepEqual(inventory(released, 1), trip.free)
})

function memory() {
  let data = initialTrip()
  return {
    read: () => data,
    replace(revision, next) {
      if (revision !== data.revision) return false
      data = next
      return true
    }
  }
}

async function checkRace(t, store) {
  const server = createApp(store).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/api/trip'
  const send = plan => fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...hold, token: randomUUID(), plan })
  })
  const [a, b] = await Promise.all([send([14, 12]), send([14, 18])])
  assert.deepEqual([a.status, b.status].sort(), [200, 409])
  const trip = await store.read()
  assert.equal(trip.reservations.length, 1)
  const loser = a.status === 409 ? 12 : 18
  const publicView = await (await fetch(url)).json()
  assert.equal(publicView.own, undefined)
  assert.equal(publicView.free[1].includes(loser), true)
  const [c, d] = await Promise.all([send([1, 4]), send([8, 26])])
  assert.deepEqual([c.status, d.status], [200, 200])
  assert.equal((await store.read()).reservations.length, 3)
}

test('HTTP races reject overlapping plans and accept disjoint plans', t => checkRace(t, memory()))

test('MongoDB conditional writes and persistence', { skip: !process.env.TEST_MONGODB_URI }, async t => {
  const client = new MongoClient(process.env.TEST_MONGODB_URI)
  const db = client.db('relay_test_' + randomUUID())
  t.after(async () => {
    try { await db.dropDatabase() } finally { await client.close() }
  })
  const store = await openTrip(db)
  await checkRace(t, store)
  assert.deepEqual(await (await openTrip(db)).read(), await store.read())
})
