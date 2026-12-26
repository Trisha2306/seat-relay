import { seedFor } from '../shared/services.js'

export function memory() {
  const trips = new Map()
  const read = service => trips.get(service.id) ?? seedFor(service)
  return {
    read,
    find(token) {
      for (const [id, trip] of trips) {
        if (trip.reservations.some(r => r.token === token)) return id
      }
    },
    replace(service, revision, next) {
      if (revision !== read(service).revision) return false
      trips.set(service.id, next)
      return true
    }
  }
}
