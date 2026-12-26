import { BookingError, initialTrip, points, stops, suggest } from './trip.js'

const departures = [
  { code: '01', name: 'Coastal Express', times: ['06:40', '09:10', '11:25'], fares: [220, 190] },
  { code: '02', name: 'Godavari', times: ['12:30', '15:00', '17:15'], fares: [240, 210] },
  { code: '03', name: 'Coromandel', times: ['18:45', '21:15', '23:30'], fares: [260, 230] }
]

export function travelDate(now, offset = 0) {
  return new Date(now + 19800000 + offset * 86400000).toISOString().slice(0, 10)
}

export function dateLabel(date) {
  return new Date(date).toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  })
}

export function services(date, reverse) {
  const cities = reverse ? [...stops].reverse() : stops
  const prefix = reverse ? 'W' : 'E'
  return departures.map(({ code, name, times, fares }) => ({
    id: date + '-' + prefix + code, code: prefix + code, name, date,
    schedule: cities.map((city, index) => ({
      city, point: points[stops.indexOf(city)], time: times[index],
      fare: fares[index], at: Date.parse(date + 'T' + times[index] + ':00+05:30')
    }))
  }))
}

export function serviceFor(id, now, allowPast = false) {
  const match = typeof id === 'string' && /^(\d{4}-\d{2}-\d{2})-([EW])0[1-3]$/.exec(id)
  if (!match || (!allowPast && match[1] < travelDate(now)) || match[1] > travelDate(now, 30) ||
      !Number.isFinite(Date.parse(match[1])) || travelDate(Date.parse(match[1])) !== match[1]) {
    throw new BookingError('Choose a valid departure in the next 30 days.', 400)
  }
  return services(match[1], match[2] === 'W').find(item => item.id === id)
}

export function searchFor(query, now) {
  const { date, origin, destination, count } = query
  const start = stops.indexOf(origin)
  const end = stops.indexOf(destination)
  if (start < 0 || end < 0 || start === end || !Number.isInteger(count) || count < 1 || count > 4) {
    throw new BookingError('Choose different stops and 1 to 4 passengers.', 400)
  }
  if (typeof date !== 'string') throw new BookingError('Choose a travel date.', 400)
  const reverse = start > end
  serviceFor(date + (reverse ? '-W01' : '-E01'), now)
  const from = reverse ? 2 - start : start
  const to = reverse ? 2 - end : end
  return { from, to, count, departures: services(date, reverse).filter(s => s.schedule[from].at > now) }
}

export function seedFor(service) {
  if (service.code.endsWith('01')) return initialTrip()
  const ids = Array.from({ length: 50 }, (_, i) => i + 1)
  return {
    revision: 0, reservations: [],
    free: service.code.endsWith('02')
      ? [ids.filter(id => id % 3), ids.filter(id => id % 4)]
      : [ids, ids]
  }
}

export function groupPlan(free, from, to, count) {
  const pools = free.map(pool => [...pool])
  const plans = []
  for (let i = 0; i < count; i++) {
    const plan = suggest(pools, from, to)
    if (!plan) return null
    plans.push(plan)
    pools.forEach((pool, leg) => {
      if (plan[leg] !== null) pool.splice(pool.indexOf(plan[leg]), 1)
    })
  }
  return plans
}

export function price(plans, service) {
  return plans.reduce((sum, plan) => sum + plan.reduce((fare, id, i) =>
    fare + (id === null ? 0 : service.schedule[i].fare), 0), 0)
}
