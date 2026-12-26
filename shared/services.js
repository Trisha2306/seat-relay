import { BookingError, initialTrip, seats, suggest } from './trip.js'
import { lines, pointsFor } from './network.js'

const day = 86400000
const departures = [400, 750, 1125]
export function travelDate(now, offset = 0) {
  return new Date(now + 19800000 + offset * day).toISOString().slice(0, 10)
}

export function dateLabel(date) {
  return new Date(date).toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  })
}

function timetable(date, code, name, cities, minutes, start, fares) {
  let at = Date.parse(date + 'T00:00:00+05:30') + start * 60000
  const schedule = cities.map((city, i) => {
    const time = new Date(at + 19800000).toISOString().slice(11, 16)
    const stop = { city, time, at, date: travelDate(at), points: pointsFor(city) }
    if (i < minutes.length) {
      stop.fare = fares[i]
      at += minutes[i] * 60000
    }
    return stop
  })
  return { id: date + '-' + code, code, name, date, schedule }
}

function run(date, line, reverse, index) {
  const cities = reverse ? [...line.cities].reverse() : line.cities
  const times = reverse ? [...line.minutes].reverse() : line.minutes
  const minutes = times.map(n => n + [0, 10, -5][index])
  const fare = minutes.map(n => Math.round(n * [0.15, 0.17, 0.19][index]) * 10)
  const code = line.code + (reverse ? 'W' : 'E') + (index + 1)
  return timetable(date, code, line.name + ' Express', cities, minutes, departures[index], fare)
}

// Tickets issued before the network expansion retain their original route and price.
function previousService(date, code) {
  const cities = ['Visakhapatnam', 'Tuni', 'Rajahmundry']
  if (code.startsWith('W')) cities.reverse()
  const index = Number(code.at(-1)) - 1
  return timetable(date, code, ['Coastal Express', 'Godavari', 'Coromandel'][index],
    cities, [150, 135], departures[index], [220 + index * 20, 190 + index * 20])
}

function checkDate(date, now, past = false) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) || travelDate(Date.parse(date)) !== date ||
    (!past && date < travelDate(now)) || date > travelDate(now, 30)) {
    throw new BookingError('Choose a valid travel date within 30 days.', 400)
  }
}

export function serviceFor(id, now, allowPast = false) {
  const match = typeof id === 'string' && /^(\d{4}-\d{2}-\d{2})-([A-Z][EW][1-3]|[EW]0[1-3])$/.exec(id)
  const invalid = new BookingError('Unknown departure.', 400)
  if (!match) throw invalid
  const [, date, code] = match
  checkDate(date, now, true)
  if (/^[EW]0[1-3]$/.test(code)) {
    if (!allowPast) throw invalid
    return previousService(date, code)
  }
  const line = lines.find(item => item.code === code[0])
  if (!line) throw invalid
  const service = run(date, line, code[1] === 'W', Number(code[2]) - 1)
  if (!allowPast && service.schedule.at(-1).at <= now) throw new BookingError('This bus has departed.')
  return service
}

export function searchFor({ date, origin, destination, count }, now) {
  checkDate(date, now)
  if (origin === destination || !Number.isInteger(count) || count < 1 || count > 4) {
    throw new BookingError('Choose different cities and 1 to 4 passengers.', 400)
  }
  const results = []
  for (const line of lines) {
    const start = line.cities.indexOf(origin)
    const end = line.cities.indexOf(destination)
    if (start < 0 || end < 0) continue
    const reverse = start > end
    const from = reverse ? line.cities.length - start - 1 : start
    const to = reverse ? line.cities.length - end - 1 : end
    for (let index = 0; index < departures.length; index++) {
      // The coach may have started the previous day. Search by boarding date.
      const first = run(date, line, reverse, index)
      const offset = Math.floor((first.schedule[from].at - Date.parse(date + 'T00:00:00+05:30')) / day)
      const service = offset ? run(travelDate(Date.parse(date), -offset), line, reverse, index) : first
      if (service.schedule[from].at > now) results.push({ service, from, to })
    }
  }
  return results.sort((a, b) => a.service.schedule[a.from].at - b.service.schedule[b.from].at)
}

export function seedFor(service) {
  const { code, schedule } = service
  if (code[1] === '0') return initialTrip()
  const free = schedule.slice(1).map((_, leg) =>
    seats.filter(({ id }) => id <= 12 || (id + leg * 3 + code.charCodeAt(0)) % (Number(code[2]) + 3) !== 0)
      .map(seat => seat.id))
  // One busy coastal departure illustrates the optional Tuni change.
  if (code === 'AE1') {
    const [before, after] = initialTrip().free
    free[0] = free[1] = before
    free[2] = after
  }
  return { revision: 0, reservations: [], free }
}

export function throughSeats(free, from, to) {
  return free[from].filter(id => free.slice(from, to).every(pool => pool.includes(id)))
}

export function groupPlan(free, from, to, count, allowChange = false) {
  const pool = throughSeats(free, from, to)
  if (pool.length >= count) {
    const together = pool.find(id => {
      const row = seats[id - 1].row
      return Array.from({ length: count }, (_, i) => id + i)
        .every(next => pool.includes(next) && seats[next - 1].row === row)
    })
    const ids = together ? Array.from({ length: count }, (_, i) => together + i) : pool.slice(0, count)
    return ids.map(id => free.map((_, i) => i >= from && i < to ? id : null))
  }
  if (!allowChange) return null
  let best = null
  for (let split = from + 1; split < to; split++) {
    const left = throughSeats(free, from, split)
    const right = throughSeats(free, split, to)
    if (left.length < count || right.length < count) continue
    const plans = []
    let distance = 0
    for (let n = 0; n < count; n++) {
      const [a, b] = suggest([left, right])
      left.splice(left.indexOf(a), 1)
      right.splice(right.indexOf(b), 1)
      distance += Math.abs(seats[a - 1].row - seats[b - 1].row)
      plans.push(free.map((_, i) => i < from || i >= to ? null : i < split ? a : b))
    }
    if (!best || distance < best.distance) best = { plans, distance }
  }
  return best?.plans ?? null
}
