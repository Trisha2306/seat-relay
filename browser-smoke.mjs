import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { MongoClient } from 'mongodb'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { createApp } from './server/app.js'
import { openTrips } from './server/store.js'

const client = new MongoClient(process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017')
const db = client.db('relay_browser_' + randomUUID())
let server, browser
try {
  server = createApp(await openTrips(db)).listen(0, '127.0.0.1')
  await once(server, 'listening')
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(15000)
  const url = 'http://127.0.0.1:' + server.address().port
  await page.goto(url)
  const button = name => page.getByRole('button', { name })
  const search = async () => {
    await button('Search buses').click()
    await page.locator('.departure').first().waitFor()
  }
  const checkWidth = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.getByLabel('Passengers').selectOption('2')
  await search()
  await checkWidth()
  await button('Choose seats').first().click()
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
  await checkWidth()
  await button('Review journey').click()
  assert.equal(await button('Hold seats').isDisabled(), true)
  await page.getByRole('checkbox').check()
  await button('Hold seats').click()
  await page.getByLabel('Passenger 1 name').fill('Test Passenger')
  await page.getByLabel('Passenger 2 name').fill('Asha Rao')
  await page.getByLabel('Contact mobile number').fill('9000000000')
  await button('Confirm booking').click()
  await page.getByText('Print ticket').waitFor()
  await checkWidth()
  const code = await page.locator('code').textContent()
  await page.reload()
  await button('My bookings').click()
  await page.locator('.saved').click()
  await page.getByText('Test Passenger').waitFor()
  const other = await browser.newPage()
  await other.goto(url)
  await other.getByRole('button', { name: 'My bookings' }).click()
  await other.getByLabel('Private booking code').fill(code)
  await other.getByRole('button', { name: 'Find booking' }).click()
  await other.getByText('Asha Rao').waitFor()
  await other.getByRole('button', { name: 'Cancel booking' }).click()
  await other.getByRole('button', { name: 'Confirm cancellation' }).click()
  await other.getByText('Booking cancelled').waitFor()
  await page.reload()
  await search()
  await page.getByText('8 available', { exact: true }).waitFor()
} finally {
  await browser?.close()
  server?.close()
  try { await db.dropDatabase() } finally { await client.close() }
}
