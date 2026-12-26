import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clock3, Copy, MapPin, Printer, X } from 'lucide-react'
import { routeFor, seats, passengerName } from '../shared/trip.js'
import { dateLabel, price } from '../shared/services.js'
import { demo, lookup, request, saved } from './service.js'

function Itinerary({ service, plans, names }) {
  const { from, to } = routeFor(plans[0])
  const { schedule } = service
  return <>
    <small>{dateLabel(service.date)} · {service.name} · {service.code}</small>
    <div className="times">
      <div><strong>{schedule[from].time}</strong><span>{schedule[from].city}</span></div>
      <ArrowRight size={19} />
      <div><strong>{schedule[to].time}</strong><span>{schedule[to].city}</span></div>
    </div>
    <div className="boarding"><MapPin size={17} />Board at {schedule[from].point}</div>
    <div className="boarding"><MapPin size={17} />Drop at {schedule[to].point}</div>
    {plans.map((plan, i) => <section key={i} className="traveller">
      <b>{names?.[i] || 'Passenger ' + (i + 1)}</b>
      {plan.map((id, index) => id !== null && <div className="leg" key={index}>
        <div><strong>Seat {id} · {seats[id - 1].position}</strong>
          <p>{schedule[index].city} to {schedule[index + 1].city}</p></div>
        <b>₹{schedule[index].fare}</b>
      </div>)}
      {!plan.includes(null) && plan[0] !== plan[1] &&
        <p className="transfer">At Tuni, move from seat {plan[0]} to seat {plan[1]} on the same coach.</p>}
    </section>)}
    <div className="total">Total for {plans.length} {plans.length === 1 ? 'passenger' : 'passengers'}
      <strong>₹{price(plans, service)}</strong>
    </div>
  </>
}

export function Booking({ plans, service, own, remaining, close, book, busy, error }) {
  const dialog = useRef(null)
  const [consent, setConsent] = useState(false)
  const [names, setNames] = useState(plans.map(() => ''))
  const [mobile, setMobile] = useState('')
  const [invalid, setInvalid] = useState('')
  const split = plans.some(plan => !plan.includes(null) && plan[0] !== plan[1])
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
    book({ type: 'confirm', names, mobile })
  }
  return <dialog ref={dialog} aria-labelledby="booking-title"
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <div className="mapTitle">
      <h2 id="booking-title">{own ? 'Passenger details' : 'Review journey'}</h2>
      <button aria-label="Close" onClick={close} disabled={busy}><X size={20} /></button>
    </div>
    <Itinerary plans={plans} service={service} names={own ? names : undefined} />
    <p className="note">Pay on boarding. Cancel before departure at no charge.</p>
    {(error || invalid) && <p role="alert">{error || invalid}</p>}
    {own ? <form onSubmit={confirm}>
      <div className="holdInfo"><Clock3 size={16} /> Held for {remaining} seconds</div>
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
      <button className="primary" disabled={busy || !remaining}>Confirm booking</button>
      <button className="release" type="button" disabled={busy}
        onClick={() => book({ type: 'release' })}>Release and change seats</button>
    </form> : <>
      {split && <label className="consent">
        <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
        I agree to the seat changes at Tuni.
      </label>}
      <p className="note">Seats are held for up to two minutes while you enter passenger details.</p>
      <button className="primary" disabled={busy || (split && !consent)}
        onClick={() => book({ type: 'hold', plans, consent })}>Hold seats</button>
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
      <span><b>{item.name}</b><small>{dateLabel(item.id.slice(0, 10))} · {item.token.slice(0, 8).toUpperCase()}</small></span>
      <ArrowRight size={18} />
    </button>)}
  </main>
  const { service, own, now } = receipt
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
        <span>{own.cancelled ? 'Seats released' : 'Pay on boarding'}</span></div>
      <Itinerary service={service} plans={own.plans} names={own.names} />
      <p className="note">{demo ? 'Practice ticket. ' : ''}{own.cancelled ? 'No payment due.' : 'Show this ticket at boarding.'}</p>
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
