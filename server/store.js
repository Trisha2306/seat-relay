import { initialTrip } from '../shared/trip.js'

export async function openTrip(db) {
  const trips = db.collection('trips')
  const key = { _id: 'east-coast' }
  await trips.updateOne(key, { $setOnInsert: initialTrip() }, { upsert: true })
  return {
    read: () => trips.findOne(key, { projection: { _id: 0 } }),
    async replace(revision, data) {
      const result = await trips.replaceOne({ ...key, revision }, data)
      return result.matchedCount === 1
    }
  }
}
