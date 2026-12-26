import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, BusFront, Check, ChevronDown, Clock3, Eye, Grid2X2, Move, RotateCcw, X } from 'lucide-react'
import { seats, stops, suggest, routeFor } from '../shared/trip.js'
import { demo, request, reset } from './service.js'
import './style.css'

const Cabin = lazy(() => import('./Cabin.jsx'))

function SeatMap({ free, plan, leg, choose, locked, expanded, toggle }) {
  return <aside className={expanded ? 'expanded' : ''}>
    <button className="mapToggle" aria-expanded={expanded} onClick={toggle}>
      <Grid2X2 size={17} /> Seat map · {free[leg].length} available <ChevronDown size={17} />
    </button>
    <div className="map">
      <div className="mapTitle"><h2>Choose your seat</h2>
        <span>{free[leg].length} available</span>
      </div>
      <div className="legend"><span>Available</span><span>Taken</span><span>Selected</span></div>
      <div className="coach">
        <div className="front"><span>Entrance</span><span>Driver</span></div>
        <div className="grid">
          {seats.map(seat => {
            const active = plan[leg] === seat.id
            return <button key={seat.id} className="seat"
              style={{ gridColumn: [1, 2, 4, 5][seat.column] }}
              aria-label={'Seat ' + seat.id + ', ' + seat.position}
              aria-pressed={active} disabled={locked || !free[leg].includes(seat.id)}
              onClick={() => choose(seat.id)}>{seat.id}</button>
          })}
        </div>
      </div>
    </div>
  </aside>
}

function RoutePicker({ route, locked, change }) {
  const { from, to } = route
  return <div className="route">
    <div className="stops">
      <select aria-label="Boarding stop" value={from} disabled={locked}
        onChange={e => change(Number(e.target.value), to)}>
        {stops.slice(0, -1).map((stop, index) => <option key={stop} value={index}>{stop}</option>)}
      </select>
      <ArrowRight size={16} />
      <select aria-label="Destination" value={to} disabled={locked}
        onChange={e => change(from, Number(e.target.value))}>
        {stops.slice(1).map((stop, index) => <option key={stop} value={index + 1}>{stop}</option>)}
      </select>
    </div>
    <small>{to - from > 1 ? 'Via ' + stops[1] + ' · ' : ''}50-seat coach</small>
  </div>
}

function Journey({ plan, leg, select }) {
  return <div className="journey">
    {plan.map((id, index) => id !== null && <button key={index} onClick={() => select(index)}
      aria-pressed={leg === index}>
      <span className="dot" /><span><b>Seat {id}</b>
        <small>{stops[index]} to {stops[index + 1]}</small></span>
    </button>)}
  </div>
}

function Review({ plan, close, book, busy, error }) {
  const dialog = useRef(null)
  const [consent, setConsent] = useState(false)
  const split = !plan.includes(null) && plan[0] !== plan[1]
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={dialog} onCancel={e => { e.preventDefault(); if (!busy) close() }}>
    <div className="mapTitle"><h2>Review journey</h2>
      <button aria-label="Close" onClick={close} disabled={busy}><X size={20} /></button>
    </div>
    {plan.map((id, index) => id !== null && <div className="leg" key={index}>
      <strong>Seat {id} · {seats[id - 1].position}</strong>
      <p>{stops[index]} to {stops[index + 1]}</p>
    </div>)}
    {split && <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
      I agree to move from seat {plan[0]} to seat {plan[1]} at Tuni on the same bus.
    </label>}
    <p>{split ? 'Both seats are held together' : 'Your seat is held'} for two minutes. No payment is required for this demonstration.</p>
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={busy || (split && !consent)}
      onClick={() => book({ type: 'hold', plan, consent })}>Hold my {split ? 'seats' : 'seat'}</button>
  </dialog>
}

function App() {
  const [trip, setTrip] = useState()
  const [plan, setPlan] = useState([14, 12])
  const [leg, setLeg] = useState(0)
  const [mode, setMode] = useState('view')
  const [expanded, setExpanded] = useState(false)
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [clock, setClock] = useState(Date.now())
  const flight = useRef(0)
  const own = trip?.own
  const remaining = own ? Math.max(0, Math.ceil((own.expires - clock) / 1000)) : 0
  async function refresh() {
    const seq = flight.current
    try {
      const data = await request()
      if (flight.current !== seq) return
      setTrip(data)
      setClock(data.now)
      if (data.own) {
        setPlan(data.own.plan)
        setLeg(current => data.own.plan[current] === null ? routeFor(data.own.plan).from : current)
      }
      setError(msg => msg === 'Connection lost. Retrying…' ? '' : msg)
    } catch {
      if (flight.current === seq) setError('Connection lost. Retrying…')
    }
  }
  useEffect(() => {
    refresh()
    const interval = setInterval(refresh, 2000)
    const timer = setInterval(() => setClock(time => time + 1000), 1000)
    return () => { clearInterval(interval); clearInterval(timer) }
  }, [])
  async function book(action) {
    setBusy(true)
    flight.current++
    setError('')
    try {
      const data = await request(action)
      setTrip(data)
      setClock(data.now)
      setReview(false)
    } catch (e) {
      setError(e.message)
      setReview(false)
      await refresh()
    } finally {
      flight.current++
      setBusy(false)
    }
  }
  const route = routeFor(plan)
  const valid = trip && plan.every((id, i) => id === null || trip.free[i].includes(id))
  const alternative = trip && suggest(trip.free, route.from, route.to)
  const seat = seats[plan[leg] - 1]
  function changeRoute(from, to) {
    // Keep the stop the passenger just picked when the two stops would coincide.
    if (from === to) {
      if (from !== route.from) to = from + 1
      else from = to - 1
    }
    const available = suggest(trip.free, from, to)
    setPlan(plan.map((id, index) => {
      if (index < from || index >= to) return null
      if (trip.free[index].includes(id)) return id
      return available?.[index] ?? trip.free[index][0] ?? seats[0].id
    }))
    setLeg(from)
    setMode('front')
    setExpanded(false)
    setError('')
  }
  function choose(id) {
    if (own || busy || !trip?.free[leg].includes(id)) return
    setPlan(plan.map((old, i) => i === leg ? id : old))
    setError('')
    setMode('view')
    setExpanded(false)
  }
  function select(index) {
    setLeg(index)
    setMode('view')
    setExpanded(false)
  }
  return <>
    <header><div className="bar">
      <div className="logo"><BusFront size={26} /> Seat Relay</div>
      <RoutePicker route={route} locked={!trip || Boolean(own || busy)} change={changeRoute} />
      <div className="passenger">1 passenger
        {demo && <button aria-label="Restart demonstration" title="Restart demonstration"
          onClick={() => { if (confirm('Restart this practice trip and clear its reservations?')) {
            reset()
            location.reload()
          } }}><RotateCcw size={16} /></button>}
      </div>
    </div></header>
    <main>
      <div className="layout">
        <section className="viewer">
          <div className="scene">
            <Suspense fallback={<p className="tag">Opening cabin…</p>}>
              <Cabin selected={seat.id} choose={choose} mode={mode} route={route} />
            </Suspense>
            <div className="tag"><Eye size={16} /> {mode === 'front' ? 'Front of coach' : 'Seat ' + seat.id + ' · ' + seat.position}</div>
            <span className="hint"><Move size={15} /> Drag to look around</span>
          </div>
          <div className="modes">
            {Object.entries({ view: 'Seat view', details: 'Seat details', aisle: 'Cabin overview', front: 'Front view' }).map(([key, title]) =>
              <button key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>{title}</button>)}
          </div>
          <div className="caption">
            <span>{mode === 'front' ? route.origin + ' to ' + route.destination : 'Row ' + (seat.row + 1) + ' · ' + seat.side + ' side · ' + seat.position}</span>
            <small>Illustrative scenery</small>
          </div>
        </section>
        {trip && <SeatMap free={trip.free} plan={plan} leg={leg} choose={choose}
          locked={Boolean(own || busy)} expanded={expanded} toggle={() => setExpanded(!expanded)} />}
      </div>
      {error && <p role="alert">{error}</p>}
      <footer>
        <div className="summary">
          <h2>{own?.confirmed ? 'Journey confirmed' : own ? (plan.includes(null) ? 'Seat held' : 'Seats held') : 'Your journey'}</h2>
          <small>{plan.includes(null) ? 'Direct journey' : plan[0] === plan[1] ? 'Same seat throughout' : 'Change seats at Tuni'}</small>
        </div>
        <Journey leg={leg} plan={plan} select={select} />
        <div className="checkout">
          {own?.confirmed ? <strong className="confirmed"><Check size={18} /> Booking {own.token.slice(0, 8).toUpperCase()}</strong>
            : own ? <>
              <span className="timer"><Clock3 size={16} /> {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
              <button disabled={busy} onClick={() => book({ type: 'release' })}>Release</button>
              <button className="primary" disabled={busy || !remaining} onClick={() => book({ type: 'confirm' })}>Confirm booking</button>
            </> : valid ? <button className="primary" onClick={() => setReview(true)}>Review journey <ArrowRight size={18} /></button>
              : alternative ? <button className="primary" onClick={() => { setPlan(alternative); select(route.from); setError('') }}>Find available seats</button>
                : <span>{trip ? 'No seats left for this journey' : 'Checking availability…'}</span>}
        </div>
      </footer>
      {review && <Review plan={plan} close={() => setReview(false)} book={book} busy={busy} error={error} />}
    </main>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
