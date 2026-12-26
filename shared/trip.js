export const stops = ['Visakhapatnam', 'Tuni', 'Rajahmundry']
export const schedule = [
  { time: '06:40', point: 'Visakhapatnam RTC Complex', fare: 220 },
  { time: '09:10', point: 'Tuni bus station', fare: 190 },
  { time: '11:25', point: 'Rajahmundry bus station' }
]

export function fareFor(plan) {
  return plan.reduce((total, id, leg) => id === null ? total : total + schedule[leg].fare, 0)
}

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
  const used = trip.reservations.filter(r => r.confirmed || r.expires > now)
  return trip.free.map((pool, leg) => pool.filter(id => !used.some(r => r.plan[leg] === id)))
}

// A null entry means the passenger is off the bus on that leg.
export function routeFor(plan) {
  const from = plan[0] === null ? 1 : 0
  const to = plan[1] === null ? 1 : 2
  return { from, to, origin: stops[from], destination: stops[to] }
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

export function change(trip, action, now) {
  const { type, token, plan, consent } = action ?? {}
  if (typeof token !== 'string' || !/^[a-f0-9-]{36}$/i.test(token)) {
    throw new BookingError('Invalid booking reference.', 400)
  }
  const reservations = trip.reservations.filter(r => r.confirmed || r.expires > now)
  const existing = reservations.find(r => r.token === token)
  if (type === 'hold') {
    if (!Array.isArray(plan) || plan.length !== 2 || plan.every(id => id === null) ||
      !plan.every(id => id === null || (Number.isInteger(id) && seats[id - 1]))) {
      throw new BookingError('Choose one seat for each stretch you travel.', 400)
    }
    if (!plan.includes(null) && plan[0] !== plan[1] && consent !== true) {
      throw new BookingError('Confirm the change at Tuni first.', 400)
    }
    if (existing) {
      if (existing.plan.every((id, i) => id === plan[i])) return trip
      throw new BookingError('This reference is already in use.')
    }
    const free = inventory(trip, now)
    if (!plan.every((id, i) => id === null || free[i].includes(id))) {
      throw new BookingError('A seat was taken. Choose a new journey.')
    }
    reservations.push({ token, plan, expires: now + holdMs, confirmed: false })
  } else if (type === 'confirm') {
    if (!existing) throw new BookingError('Your hold expired. Choose again.')
    if (existing.confirmed) return trip
    const passenger = passengerName(action.passenger)
    if (action.passenger !== undefined && !passenger) {
      throw new BookingError('Enter a valid passenger name.', 400)
    }
    reservations[reservations.indexOf(existing)] = {
      ...existing, confirmed: true, ...(passenger && { passenger })
    }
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
