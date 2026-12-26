import { BookingError, change, inventory, view, validToken, price, routeFor, stretches, seats } from './trip.js'
import { groupPlan, throughSeats, searchFor, serviceFor, travelDate } from './services.js'

export async function search(store, query, now) {
  const results = searchFor(query, now)
  return Promise.all(results.map(async ({ service, from, to }) => {
    const free = inventory(await store.read(service), now)
    const available = throughSeats(free, from, to)
    const plans = groupPlan(free, from, to, query.count, true)
    const change = plans?.some(plan => stretches(plan).length > 1)
    return {
      service, from, to, plans, change,
      windowPlans: groupPlan(free.map(pool => pool.filter(id =>
        seats[id - 1].position === 'Window')), from, to, query.count),
      available: available.length, windows: available.filter(id => seats[id - 1].position === 'Window').length,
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
  const service = serviceFor(id, clock(), action.type !== 'hold')
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await store.read(service)
    const now = clock()
    const next = change(current, action, now, service)
    if (action.type === 'hold' && next !== current) {
      const { from, to } = routeFor(action.plans[0])
      const date = service.schedule[from].date
      if (date > travelDate(now, 30)) throw new BookingError('Choose a date within 30 days.', 400)
      const free = inventory(current, now)
      if (action.plans.some(plan => stretches(plan).length > 1) &&
        throughSeats(free, from, to).length >= action.plans.length) {
        throw new BookingError('Through seats are available. Choose one seat for the whole journey.')
      }
    }
    if (next === current || await store.replace(service, current.revision, next)) {
      return { ...view(next, action.token, now), service }
    }
  }
  throw new BookingError('Availability changed. Please review your seats.')
}
