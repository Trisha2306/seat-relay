import express from 'express'
import { BookingError, change, view } from '../shared/trip.js'

export function createApp(store) {
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', express.json({ limit: '2kb' }))
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.get('/api/trip', async (req, res, next) => {
    try {
      res.json(view(await store.read(), req.get('X-Booking-Key'), Date.now()))
    } catch (error) {
      next(error)
    }
  })
  app.post('/api/trip', async (req, res, next) => {
    try {
      if (!req.is('application/json')) return res.status(415).json({ error: 'Expected JSON.' })
      // Revalidate against the winning write before retrying an unrelated conflict.
      for (let attempt = 0; attempt < 3; attempt++) {
        const current = await store.read()
        const updated = change(current, req.body, Date.now())
        if (current === updated || await store.replace(current.revision, updated)) {
          return res.json(view(updated, req.body.token, Date.now()))
        }
      }
      throw new BookingError('Availability changed. Please review your seats.')
    } catch (error) {
      next(error)
    }
  })
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown endpoint.' }))
  app.use(express.static('dist'))
  app.use((error, req, res, next) => {
    if (error instanceof BookingError) return res.status(error.status).json({ error: error.message })
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' })
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' })
    console.error(error.name)
    res.status(503).json({ error: 'Booking service unavailable. Check your reservation before retrying.' })
  })
  return app
}
