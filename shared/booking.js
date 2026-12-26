import { BookingError, change, inventory, view, validToken } from './trip.js'
import { groupPlan, price, searchFor, serviceFor } from './services.js'

export async function search(store, query, now) {
  const { departures, from, to, count } = searchFor(query, now)
  return Promise.all(departures.map(async service => {
    const free = inventory(await store.read(service), now)
    const plans = groupPlan(free, from, to, count)
    const direct = free[0].filter(id => free[1].includes(id)).length
    return {
      service, from, to, plans, direct,
      available: Math.min(...free.slice(from, to).map(pool => pool.length)),
      fare: plans && price(plans, service)
    }
  }))
}

export async function ticket(store, token, now) {
  if (!validToken(token)) {
    throw new BookingError('Enter the full booking code.', 400)
  }
  const id = await store.find(token)
  if (!id) throw new BookingError('Booking not found. Check your code.', 404)
  const service = serviceFor(id, now, true)
  const { own } = view(await store.read(service), token, now)
  if (!own?.confirmed) throw new BookingError('Booking not found. Check your code.', 404)
  return { service, own, now }
}

export async function reserve(store, id, action, clock = Date.now) {
  const service = serviceFor(id, clock(), action.type === 'cancel')
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await store.read(service)
    const now = clock()
    const next = change(current, action, now, service)
    if (next === current || await store.replace(service, current.revision, next)) {
      return { ...view(next, action.token, now), service }
    }
  }
  throw new BookingError('Availability changed. Please review your seats.')
}
