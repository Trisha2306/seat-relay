import { seedFor } from '../shared/services.js'

export async function openTrips(db) {
  const trips = db.collection('trips')
  await trips.createIndex({ 'reservations.token': 1 }, { unique: true, sparse: true })
  return {
    async read(service) {
      return await trips.findOne({ _id: service.id }, { projection: { _id: 0 } }) ?? seedFor(service)
    },
    async find(token) {
      const result = await trips.findOne({ 'reservations.token': token }, { projection: { _id: 1 } })
      return result?._id
    },
    async replace(service, revision, data) {
      // Only the first writer can create a particular departure.
      try {
        const result = await trips.replaceOne({ _id: service.id, revision }, data, { upsert: revision === 0 })
        return result.matchedCount === 1 || result.upsertedCount === 1
      } catch (error) {
        if (error.code === 11000 && error.keyPattern?._id) return false
        throw error
      }
    }
  }
}
