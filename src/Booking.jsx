import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clock3, Copy, MapPin, Printer, X, CreditCard, Smartphone } from 'lucide-react'
import { routeFor, seats, passengerName, price, stretches } from '../shared/trip.js'
import { dateLabel } from '../shared/services.js'
import { demo, lookup, request, saved } from './service.js'

function Itinerary({ service, plans, names, board, drop }) {
  const { from, to } = routeFor(plans[0])
  const { schedule } = service
  const start = schedule[from]
  const end = schedule[to]
  const report = new Date(start.at - 15 * 60000).toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit'
  })
  return <>
    <small>{service.name} · {service.code}</small>
    <div className="times">
      <div><strong>{start.time}</strong><span>{start.city}</span><small>{dateLabel(start.date)}</small></div>
      <ArrowRight size={19} />
      <div><strong>{end.time}</strong><span>{end.city}</span><small>{dateLabel(end.date)}</small></div>
    </div>
    <div className="boarding"><MapPin size={17} />Board at {start.points[board ?? 0]} · Report by {report}</div>
    <div className="boarding"><MapPin size={17} />Drop at {end.points[drop ?? 0]}</div>
    {plans.map((plan, i) => <section key={i} className="traveller">
      <b>{names?.[i] || 'Passenger ' + (i + 1)}</b>
      {stretches(plan).map(({ id, from, to }, index) => <div key={from}>
        {index > 0 && <p className="transfer">{schedule[from].city} · {schedule[from].time} — Move to seat {id} on the same coach.</p>}
        <div className="leg">
          <div><strong>Seat {id} · {seats[id - 1].position}</strong>
            <p>{schedule[from].city} to {schedule[to].city}</p></div>
          <b>₹{schedule.slice(from, to).reduce((sum, stop) => sum + stop.fare, 0)}</b>
        </div>
      </div>)}
    </section>)}
    <div className="total">Total for {plans.length} {plans.length === 1 ? 'passenger' : 'passengers'}
      <strong>₹{price(plans, service)}</strong>
    </div>
  </>
}

export function Points({ selection, next, back }) {
  const { service, from, to } = selection
  const [board, setBoard] = useState(0)
  const [drop, setDrop] = useState(0)
  const start = service.schedule[from]
  const end = service.schedule[to]
  return <main className="page narrow">
    <button className="back" onClick={back}>← Back to departures</button>
    <h1>Boarding and drop-off</h1>
    <section className="panel">
      <b>{service.name} · {service.code}</b>
      <div className="times">
        <div><strong>{start.time}</strong>{start.city}<small>{dateLabel(start.date)}</small></div>
        <ArrowRight size={19} />
        <div><strong>{end.time}</strong>{end.city}<small>{dateLabel(end.date)}</small></div>
      </div>
      {[[start, 'Boarding point', board, setBoard], [end, 'Drop-off point', drop, setDrop]].map(([stop, label, value, set]) =>
        <fieldset key={label} className="options">
          <legend>{label}</legend>
          {stop.points.map((point, i) => <label key={point}>
            <input type="radio" name={label} checked={value === i} onChange={() => set(i)} />
            {point}
          </label>)}
        </fieldset>)}
      <button className="primary" onClick={() => next({ ...selection, board, drop })}>Choose seats <ArrowRight size={17} /></button>
    </section>
  </main>
}

export function Booking({ plans, service, board, drop, own, remaining, close, book, busy, error }) {
  const dialog = useRef(null)
  const [consent, setConsent] = useState(false)
  const [names, setNames] = useState(plans.map(() => ''))
  const [mobile, setMobile] = useState('')
  const [invalid, setInvalid] = useState('')
  const [method, setMethod] = useState('UPI')
  const [paying, setPaying] = useState(false)
  const split = plans.some(plan => stretches(plan).length > 1)
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  useEffect(() => {
    if (own) {
      dialog.current.querySelector('input')?.focus()
    }
  }, [Boolean(own)])
  function confirm(event) {
    event.preventDefault()
    if (!names.every(passengerName)) return setInvalid('Enter a name with at least two letters for each passenger.')
    if (!/^[6-9]\d{9}$/.test(mobile)) return setInvalid('Use a 10-digit Indian mobile number starting with 6, 7, 8 or 9.')
    setInvalid('')
    if (!paying) return setPaying(true)
    book({ type: 'confirm', names, mobile, method })
  }
  return <dialog ref={dialog} aria-labelledby="booking-title"
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <div className="mapTitle">
      <h2 id="booking-title">{paying ? 'Test checkout' : own ? 'Passenger details' : 'Review journey'}</h2>
      <button aria-label="Close" onClick={close} disabled={busy}><X size={20} /></button>
    </div>
    {!paying && <Itinerary plans={plans} service={service} board={board} drop={drop} names={own ? names : undefined} />}
    <p className="note">Test payment only. No money will be charged.</p>
    {(error || invalid) && <p role="alert">{error || invalid}</p>}
    {own ? <form onSubmit={confirm}>
      <div className="holdInfo"><Clock3 size={16} /> Held for {remaining} seconds</div>
      {paying ? <>
        <div className="total">Amount to pay <strong>₹{price(plans, service)}</strong></div>
        <fieldset className="options payment">
          <legend>Payment method</legend>
          {['UPI', 'Card'].map(option => <label key={option}>
            <input type="radio" name="method" checked={option === method} onChange={() => setMethod(option)} />
            {option === 'UPI' ? <Smartphone size={20} /> : <CreditCard size={20} />}
            <span><b>{option}</b><small>{option === 'UPI' ? 'Test UPI · passenger@demo' : 'Test Visa · •••• 4242'}</small></span>
          </label>)}
        </fieldset>
        <p className="note">Test payments always succeed. No PIN or card details are needed.</p>
        <button className="primary" disabled={busy || !remaining}>
          {busy ? 'Confirming…' : 'Pay ₹' + price(plans, service) + ' with ' + method}
        </button>
        <button className="release" type="button" disabled={busy} onClick={() => setPaying(false)}>Back to passenger details</button>
      </> : <>
      {names.map((name, i) => <label key={i} className="passengerName">
        {names.length === 1 ? 'Passenger name' : 'Passenger ' + (i + 1) + ' name'}
        <input autoComplete={i === 0 ? 'name' : 'off'} required maxLength={60} value={name}
          placeholder="Full name" onChange={event => {
            setNames(names.map((old, index) => index === i ? event.target.value : old))
            setInvalid('')
          }} />
      </label>)}
      <label className="passengerName">Contact mobile number
        <input type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={10}
          placeholder={demo ? 'Use a test number' : '10 digits'} value={mobile}
          onChange={e => { setMobile(e.target.value); setInvalid('') }} />
      </label>
      <button className="primary" disabled={busy || !remaining}>Continue to payment</button>
      </>}
      <button className="release" type="button" disabled={busy}
        onClick={() => book({ type: 'release' })}>Release and change seats</button>
    </form> : <>
      {split && <label className="consent">
        <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
        I agree to the seat changes shown above.
      </label>}
      <p className="note">Seats are held for up to two minutes while you enter passenger details.</p>
      <button className="primary" disabled={busy || (split && !consent)}
        onClick={() => book({ type: 'hold', plans, consent, board, drop })}>Hold seats</button>
    </>}
  </dialog>
}

export function Tickets({ receipt, show, start }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [cancel, setCancel] = useState(false)
  async function open(token) {
    setError('')
    setBusy(true)
    try {
      show(await lookup(token.trim().toLowerCase()))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (!receipt) return <main className="page narrow">
    <h1>My bookings</h1>
    <form className="panel" onSubmit={e => { e.preventDefault(); open(code) }}>
      <label className="passengerName">Private booking code
        <input value={code} autoComplete="off" required placeholder="Paste the full code from your ticket"
          onChange={e => setCode(e.target.value)} />
      </label>
      {demo && <p className="note">Practice tickets are available on this browser only.</p>}
      <button className="primary" disabled={busy}>Find booking</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {saved().map(item => <button className="saved panel" key={item.token} disabled={busy}
      onClick={() => open(item.token)}>
      <span><b>{item.name}</b><small>{dateLabel(item.date || item.id.slice(0, 10))} · {item.token.slice(0, 8).toUpperCase()}</small></span>
      <ArrowRight size={18} />
    </button>)}
  </main>
  const { service, own, now } = receipt
  const { from } = routeFor(own.plans[0])
  const point = service.schedule[from].points[own.board ?? 0]
  const canCancel = !own.cancelled && service.schedule[routeFor(own.plans[0]).from].at > now
  async function cancelBooking() {
    setBusy(true)
    try {
      show(await request(service.id, own.token, { type: 'cancel' }))
      setCancel(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return <main className="page narrow receipt">
    <section className="panel">
      <h1>{own.cancelled ? 'Booking cancelled' : <><Check size={25} />Journey confirmed</>}</h1>
      <div className="ticket"><strong>Booking {own.token.slice(0, 8).toUpperCase()}</strong>
        <span>{own.cancelled ? 'Seats released' : own.payment ? 'Test payment successful' : 'Pay on boarding'}</span></div>
      <Itinerary service={service} plans={own.plans} names={own.names} board={own.board} drop={own.drop} />
      {own.payment && <p className="paymentReceipt">{own.payment.method} · ₹{own.payment.amount} · {own.payment.reference}
        <small>{own.cancelled ? 'Test booking cancelled.' : 'Test payment only. No money was charged.'}</small>
      </p>}
      {!own.cancelled && <a className="directions" target="_blank" rel="noreferrer"
        href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(point.replace(' · ', ' ') + ', India')}>
        <MapPin size={16} />View boarding point on map
      </a>}
      <div className="actions">
        <button className="primary" onClick={() => window.print()}><Printer size={17} />Print ticket</button>
        <button onClick={start}>Book another trip</button>
      </div>
    </section>
    <section className="panel private">
      <b>Private booking code</b>
      <p className="note">Keep this code private. It lets you retrieve or cancel this booking.</p>
      <code>{own.token}</code>
      <button onClick={async () => {
        try {
          await navigator.clipboard.writeText(own.token)
          setCopied(true)
        } catch {
          setError('Select and copy the code above.')
        }
      }}><Copy size={16} />{copied ? 'Copied' : 'Copy code'}</button>
      {error && <p role="alert">{error}</p>}
      {canCancel && (cancel ? <div className="cancel">
        <p>Cancel for all passengers and release every seat?</p>
        <button disabled={busy} onClick={cancelBooking}>Confirm cancellation</button>
        <button disabled={busy} onClick={() => setCancel(false)}>Keep booking</button>
      </div> : <button className="danger" onClick={() => setCancel(true)}>Cancel booking</button>)}
    </section>
  </main>
}
