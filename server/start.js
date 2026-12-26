import { MongoClient } from 'mongodb'
import { createApp } from './app.js'
import { openTrips } from './store.js'

const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  { serverSelectionTimeoutMS: 5000 })
try {
  await client.connect()
  const store = await openTrips(client.db('seat_relay'))
  const port = Number(process.env.PORT || 3048)
  const host = process.env.HOST || '127.0.0.1'
  const server = createApp(store).listen(port, host, () => console.log('Seat Relay started'))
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
