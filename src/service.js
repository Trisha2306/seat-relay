import { reserve, search, ticket } from '../shared/booking.js'
import { seedFor, serviceFor, travelDate } from '../shared/services.js'
import { view, routeFor } from '../shared/trip.js'

export const demo = import.meta.env.MODE === 'demo'
const prefix = 'seat-relay.departure.'
const historyKey = 'seat-relay.tickets'
export const saved = () => JSON.parse(localStorage.getItem(historyKey) || '[]')

export function remember(service, own) {
  const entry = { id: service.id, date: service.schedule[routeFor(own.plans[0]).from].date, name: service.name, token: own.token }
  localStorage.setItem(historyKey, JSON.stringify([entry, ...saved().filter(t => t.token !== own.token)]))
}

const local = {
  read: service => JSON.parse(localStorage.getItem(prefix + service.id)) ?? seedFor(service),
  find(token) {
    const keys = Object.keys(localStorage).filter(key => key.startsWith(prefix))
    return keys.find(key => JSON.parse(localStorage.getItem(key)).reservations.some(r => r.token === token))
      ?.slice(prefix.length)
  },
  replace(service, revision, data) {
    if (local.read(service).revision !== revision) return false
    localStorage.setItem(prefix + service.id, JSON.stringify(data))
    return true
  }
}

async function api(path, token, action) {
  const response = await fetch('/api/' + path, {
    method: action ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { 'X-Booking-Key': token }) },
    body: action && JSON.stringify(action)
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

export async function calendar() {
  return demo ? travelDate(Date.now()) : (await api('calendar')).today
}

export function departures(query) {
  return demo ? search(local, query, Date.now()) : api('departures?' + new URLSearchParams(query))
}

export function lookup(token) {
  return demo ? ticket(local, token, Date.now()) : api('ticket', token)
}

export async function request(id, token, action) {
  if (!demo) return api('trips/' + id, token, action)
  if (!action) {
    const now = Date.now()
    const service = serviceFor(id, now)
    return { ...view(local.read(service), token, now), service }
  }
  const update = () => reserve(local, id, { ...action, token })
  return navigator.locks ? navigator.locks.request(prefix + id, update) : update()
}
