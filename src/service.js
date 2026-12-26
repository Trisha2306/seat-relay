import { initialTrip, change, view } from '../shared/trip.js'

export const demo = import.meta.env.MODE === 'demo'
const key = 'seat-relay.trip.v2'
const token = sessionStorage.getItem('seat-relay.key') || crypto.randomUUID()
sessionStorage.setItem('seat-relay.key', token)

export async function request(action) {
  if (demo) {
    const update = () => {
      const now = Date.now()
      let trip = JSON.parse(localStorage.getItem(key)) || initialTrip()
      if (action) {
        trip = change(trip, { ...action, token }, now)
        localStorage.setItem(key, JSON.stringify(trip))
      }
      return view(trip, token, now)
    }
    return navigator.locks ? navigator.locks.request(key, update) : update()
  }
  const response = await fetch('/api/trip', {
    method: action ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Booking-Key': token },
    body: action ? JSON.stringify({ ...action, token }) : undefined
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

export function reset() {
  if (demo) localStorage.removeItem(key)
}
