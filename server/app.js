import express from 'express'
import { BookingError, view } from '../shared/trip.js'
import { serviceFor, travelDate } from '../shared/services.js'
import { reserve, search, ticket } from '../shared/booking.js'

export function createApp(store) {
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', express.json({ limit: '2kb' }))
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  const endpoint = handler => async (req, res, next) => {
    try {
      if (req.method === 'POST' && !req.is('application/json')) {
        throw new BookingError('Expected JSON.', 415)
      }
      res.json(await handler(req))
    } catch (error) {
      next(error)
    }
  }
  app.get('/api/calendar', endpoint(() => ({ today: travelDate(Date.now()) })))
  app.get('/api/departures', endpoint(req => search(store, {
    ...req.query, count: Number(req.query.count)
  }, Date.now())))
  app.get('/api/trips/:id', endpoint(async req => {
    const now = Date.now()
    const service = serviceFor(req.params.id, now)
    return { ...view(await store.read(service), req.get('X-Booking-Key'), now), service }
  }))
  app.post('/api/trips/:id', endpoint(req => reserve(store, req.params.id, {
    ...req.body, token: req.get('X-Booking-Key')
  })))
  app.get('/api/ticket', endpoint(req => ticket(store, req.get('X-Booking-Key'), Date.now())))
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown endpoint.' }))
  app.use(express.static('dist'))
  app.use((error, req, res, next) => {
    if (error instanceof BookingError) return res.status(error.status).json({ error: error.message })
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' })
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' })
    if (error.code === 11000) return res.status(409).json({ error: 'This booking code is already in use.' })
    console.error(error.name)
    res.status(503).json({ error: 'Booking service unavailable. Check your reservation before retrying.' })
  })
  return app
}
