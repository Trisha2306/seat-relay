import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clock3, MapPin, Printer, X } from 'lucide-react'
import { routeFor, seats, stops, schedule, fareFor, passengerName } from '../shared/trip.js'

function Itinerary({ plan }) {
  const { from, to, origin, destination } = routeFor(plan)
  const split = !plan.includes(null) && plan[0] !== plan[1]
  return <>
    <div className="times">
      <div><strong>{schedule[from].time}</strong><span>{origin}</span></div>
      <ArrowRight size={19} />
      <div><strong>{schedule[to].time}</strong><span>{destination}</span></div>
    </div>
    <div className="boarding"><MapPin size={17} /> Board at {schedule[from].point}</div>
    {plan.map((id, index) => id !== null && <div className="leg" key={index}>
      <div><strong>Seat {id} · {seats[id - 1].position}</strong>
        <p>{stops[index]} to {stops[index + 1]}</p></div>
      <b>₹{schedule[index].fare}</b>
    </div>)}
    {split && <p className="transfer">At Tuni, move from seat {plan[0]} to seat {plan[1]} on the same coach.</p>}
    <div className="total">Total for one passenger <strong>₹{fareFor(plan)}</strong></div>
  </>
}

export function Booking({ plan, own, remaining, close, book, busy, error }) {
  const dialog = useRef(null)
  const [consent, setConsent] = useState(false)
  const [name, setName] = useState('')
  const [invalid, setInvalid] = useState(false)
  const split = !plan.includes(null) && plan[0] !== plan[1]
  const confirmed = own?.confirmed
  const title = confirmed ? 'Journey confirmed' : own ? 'Passenger details' : 'Review journey'

  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  function confirm(event) {
    event.preventDefault()
    if (!passengerName(name)) {
      setInvalid(true)
      return
    }
    book({ type: 'confirm', passenger: name })
  }
  return <dialog ref={dialog} aria-labelledby="booking-title"
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <div className="mapTitle">
      <h2 id="booking-title">{confirmed && <Check size={20} />}{title}</h2>
      <button aria-label="Close" onClick={close} disabled={busy}><X size={20} /></button>
    </div>
    {confirmed && <div className="ticket">
      <span>{own.passenger || 'Passenger'}</span>
      <strong>Booking {own.token.slice(0, 8).toUpperCase()}</strong>
    </div>}
    <Itinerary plan={plan} />
    {error && <p role="alert">{error}</p>}
    {confirmed ? <>
      <p className="note">Demo ticket · No payment collected</p>
      <button className="primary" onClick={() => window.print()}><Printer size={17} /> Print ticket</button>
    </> : own ? <form onSubmit={confirm}>
      <div className="holdInfo"><Clock3 size={16} /> Held for {remaining} seconds</div>
      <label className="passengerName">Passenger name
        <input autoComplete="name" required maxLength={60} value={name}
          placeholder="Full name" aria-invalid={invalid} onChange={event => {
            setName(event.target.value)
            setInvalid(false)
          }} />
      </label>
      {invalid && <p role="alert">Enter a name with at least two letters.</p>}
      <p className="note">Demo booking · No payment required</p>
      <button className="primary" disabled={busy || !remaining}>Confirm booking</button>
      <button className="release" type="button" disabled={busy}
        onClick={() => book({ type: 'release' })}>Release and change seats</button>
    </form> : <>
      {split && <label className="consent">
        <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
        I agree to change seats at Tuni.
      </label>}
      <p className="note">Your {split ? 'seats will' : 'seat will'} be held for two minutes while you enter passenger details.</p>
      <button className="primary" disabled={busy || (split && !consent)}
        onClick={() => book({ type: 'hold', plan, consent })}>Hold my {split ? 'seats' : 'seat'}</button>
    </>}
  </dialog>
}
