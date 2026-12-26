import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { MongoClient } from 'mongodb'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { createApp } from './server/app.js'
import { openTrip } from './server/store.js'

const client = new MongoClient(process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017')
const db = client.db('relay_browser_' + randomUUID())
let server, browser
try {
  server = createApp(await openTrip(db)).listen(0, '127.0.0.1')
  await once(server, 'listening')
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(10000)
  await page.goto('http://127.0.0.1:' + server.address().port)
  const button = name => page.getByRole('button', { name })
  await page.locator('canvas').waitFor()
  await button('Cabin overview').click()
  await button('Walk toward rear').click()
  await button('Seat view').click()
  assert.equal(await button(/Start ride|Pause ride|Day|Evening|Night|Dashboard|Front view|^Window$/).count(), 0)
  await button(/Seat map/).click()
  assert.equal(await page.locator('.seat').count(), 50)
  await button('Seat 8, Aisle').click()
  await button(/Seat 12 Tuni/).click()
  await button('Seat details').click()
  await button('Review journey').click()
  assert.equal(await button('Hold my seats').isDisabled(), true)
  await page.getByRole('checkbox').check()
  await button('Hold my seats').click()
  await page.getByLabel('Passenger name').fill('Test Passenger')
  await button('Confirm booking').click()
  await page.getByText('Print ticket').waitFor()
  await button('Close').click()
  await page.getByText('Journey confirmed').waitFor()
  await page.reload()
  await page.getByText('Journey confirmed').waitFor()
  await button('View ticket').click()
  await page.getByText('Test Passenger').waitFor()
  await button('Close').click()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
} finally {
  await browser?.close()
  server?.close()
  try { await db.dropDatabase() } finally { await client.close() }
}
