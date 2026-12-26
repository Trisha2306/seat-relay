import { MongoClient } from 'mongodb'
import { createApp } from './app.js'
import { openTrip } from './store.js'

const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  { serverSelectionTimeoutMS: 5000 })
try {
  await client.connect()
  const store = await openTrip(client.db('seat_relay'))
  const server = createApp(store).listen(3048, '127.0.0.1', () => console.log('http://127.0.0.1:3048'))
  server.on('error', async error => {
    console.error(error.message)
    await client.close()
    process.exitCode = 1
  })
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => server.close(() => client.close()))
  }
} catch (error) {
  console.error('Unable to start the booking service:', error.name)
  await client.close()
  process.exitCode = 1
}
