export const stops = ['Visakhapatnam', 'Tuni', 'Rajahmundry']
export const points = ['Visakhapatnam RTC Complex', 'Tuni bus station', 'Rajahmundry bus station']

export function passengerName(value) {
  if (typeof value !== 'string' || value.length > 60) return null
  const name = value.trim().replace(/ +/g, ' ')
  return /^[\p{L}\p{M} .’'-]+$/u.test(name) && name.match(/\p{L}/gu)?.length >= 2 ? name : null
}

export const layout = {
  pitch: 1.04, aisle: .57, armOffset: .22, firstRow: -6.17, end: 7.35, cockpitOffset: -.6
}

export function lightingFor(time) {
  const [hour, minute] = time.split(':').map(Number)
  const value = hour * 60 + minute
  if (value < 330 || value >= 1140) return 'Night'
  if (value < 480) return 'Morning'
  return value < 1020 ? 'Day' : 'Evening'
}

export const holdMs = 120000
export const seats = Array.from({ length: 50 }, (_, index) => {
  const row = Math.floor((index + 2) / 4)
  const column = (index + 2) % 4
  return {
    id: index + 1, row, column,
    x: [-1.015, -.53, .53, 1.015][column],
    z: layout.firstRow + row * layout.pitch,
    side: column < 2 ? 'Left' : 'Right',
    position: column === 0 || column === 3 ? 'Window' : 'Aisle'
  }
})

export function initialTrip() {
  // A busy departure with no through seat but several possible changes.
  const free = [[1, 8, 14, 21, 28, 33, 40, 45], [4, 12, 18, 26, 32, 37, 44, 50]]
  return { revision: 0, free, reservations: [] }
}

export function inventory(trip, now) {
  const occupied = [new Set(), new Set()]
  for (const r of trip.reservations) {
    if (r.cancelled || (!r.confirmed && r.expires <= now)) continue
    for (const plan of r.plans) plan.forEach((id, leg) => occupied[leg].add(id))
  }
  return trip.free.map((pool, leg) => pool.filter(id => !occupied[leg].has(id)))
}

// A null entry means the passenger is off the bus on that leg.
export function routeFor(plan, cities = stops) {
  const from = plan[0] === null ? 1 : 0
  const to = plan[1] === null ? 1 : 2
  return { from, to, origin: cities[from], destination: cities[to] }
}

export function suggest(free, from = 0, to = 2) {
  if (to - from === 1) {
    const id = free[from][0]
    if (!id) return null
    return from === 0 ? [id, null] : [null, id]
  }
  const direct = free[0].find(id => free[1].includes(id))
  if (direct) return [direct, direct]
  let best = null
  let distance = Infinity
  for (const a of free[0]) {
    for (const b of free[1]) {
      const first = seats[a - 1]
      const next = seats[b - 1]
      const cost = Math.abs(first.row - next.row) + (first.side !== next.side ? 0.5 : 0)
      if (cost < distance) {
        best = [a, b]
        distance = cost
      }
    }
  }
  return best
}

export class BookingError extends Error {
  constructor(message, status = 409) {
    super(message)
    this.status = status
  }
}

function validatePlans(plans, consent) {
  if (!Array.isArray(plans) || !plans.length || plans.length > 4) {
    throw new BookingError('Choose seats for 1 to 4 passengers.', 400)
  }
  const used = [new Set(), new Set()]
  for (const plan of plans) {
    if (!Array.isArray(plan) || plan.length !== 2 || plan.every(id => id === null) ||
        !plan.every((id, i) => (id === null) === (plans[0][i] === null) &&
          (id === null || (Number.isInteger(id) && seats[id - 1])))) {
      throw new BookingError('Choose one seat for each stretch you travel.', 400)
    }
    if (!plan.includes(null) && plan[0] !== plan[1] && consent !== true) {
      throw new BookingError('Confirm the change at Tuni first.', 400)
    }
    plan.forEach((id, i) => {
      if (id === null) return
      if (used[i].has(id)) throw new BookingError('Choose a different seat for each passenger.', 400)
      used[i].add(id)
    })
  }
}

export function validToken(token) {
  return typeof token === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(token)
}

export function change(trip, action, now, service) {
  const { type, token, consent } = action ?? {}
  if (!validToken(token)) {
    throw new BookingError('Invalid booking reference.', 400)
  }
  const reservations = trip.reservations.filter(r => r.confirmed || r.expires > now)
  const existing = reservations.find(r => r.token === token)
  if (type === 'hold') {
    const { plans } = action
    validatePlans(plans, consent)
    if (existing) {
      if (!existing.cancelled && existing.plans.length === plans.length &&
          existing.plans.every((plan, i) => plan.every((id, leg) => plans[i][leg] === id))) return trip
      throw new BookingError('This reference is already in use.')
    }
    const free = inventory(trip, now)
    if (!plans.every(plan => plan.every((id, i) => id === null || free[i].includes(id)))) {
      throw new BookingError('A seat was taken. Choose a new journey.')
    }
    const departure = service.schedule[routeFor(plans[0]).from].at
    if (departure <= now) throw new BookingError('This bus has departed. Search again.')
    reservations.push({ token, plans, expires: Math.min(now + holdMs, departure), confirmed: false })
  } else if (type === 'confirm') {
    if (!existing) throw new BookingError('Your hold expired. Choose again.')
    if (existing.cancelled) throw new BookingError('This booking is cancelled.')
    if (existing.confirmed) return trip
    const { names, mobile } = action
    if (!Array.isArray(names) || names.length !== existing.plans.length || !names.every(passengerName)) {
      throw new BookingError('Enter a valid passenger name for each seat.', 400)
    }
    if (typeof mobile !== 'string' || !/^[6-9]\d{9}$/.test(mobile)) {
      throw new BookingError('Enter a valid 10-digit Indian mobile number.', 400)
    }
    reservations[reservations.indexOf(existing)] = {
      ...existing, confirmed: true, names: names.map(passengerName), mobile, bookedAt: now
    }
  } else if (type === 'cancel') {
    if (!existing?.confirmed) throw new BookingError('Booking not found.', 404)
    if (existing.cancelled) return trip
    if (now >= service.schedule[routeFor(existing.plans[0]).from].at) {
      throw new BookingError('Cancellation closes at departure.')
    }
    reservations[reservations.indexOf(existing)] = { ...existing, cancelled: now }
  } else if (type === 'release') {
    if (existing?.confirmed) throw new BookingError('This journey is already confirmed.')
    if (!existing) return trip
    reservations.splice(reservations.indexOf(existing), 1)
  } else {
    throw new BookingError('Unknown action.', 400)
  }
  return { ...trip, revision: trip.revision + 1, reservations }
}

export function view(trip, token, now) {
  const own = trip.reservations.find(r => r.token === token && (r.confirmed || r.expires > now))
  return { free: inventory(trip, now), own, now }
}
