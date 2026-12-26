import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, BusFront, Check, ChevronDown, Clock3, Eye, Grid2X2, Move, RotateCcw, Sun, Sunset, Moon, Play, Pause, ArrowUp, ArrowDown, Lightbulb } from 'lucide-react'
import { seats, stops, suggest, routeFor, schedule, fareFor } from '../shared/trip.js'
import { demo, request, reset } from './service.js'
import { Booking } from './Booking.jsx'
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
      <label className="stop"><span>From</span>
        <select aria-label="Boarding stop" value={from} disabled={locked}
          onChange={e => change(Number(e.target.value), to)}>
          {stops.slice(0, -1).map((stop, index) => <option key={stop} value={index}>{stop}</option>)}
        </select><ChevronDown size={17} /></label>
      <ArrowRight size={16} />
      <label className="stop"><span>To</span>
        <select aria-label="Destination" value={to} disabled={locked}
          onChange={e => change(from, Number(e.target.value))}>
          {stops.slice(1).map((stop, index) => <option key={stop} value={index + 1}>{stop}</option>)}
        </select><ChevronDown size={17} /></label>
    </div>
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

function App() {
  const [trip, setTrip] = useState()
  const [plan, setPlan] = useState([14, 12])
  const [leg, setLeg] = useState(0)
  const [mode, setMode] = useState('view')
  const [time, setTime] = useState('Day')
  const [moving, setMoving] = useState(false)
  const [walk, setWalk] = useState(null)
  const [reading, setReading] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [clock, setClock] = useState(Date.now())
  const flight = useRef(0)
  const holding = useRef(false)
  const own = trip?.own
  const remaining = own ? Math.max(0, Math.ceil((own.expires - clock) / 1000)) : 0
  async function refresh() {
    const seq = flight.current
    try {
      const data = await request()
      if (flight.current !== seq) return
      setTrip(data)
      setClock(data.now)
      if (holding.current && !data.own) {
        setReview(false)
        setError('Your hold expired. Check availability and choose your seats again.')
      }
      holding.current = Boolean(data.own && !data.own.confirmed)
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
      holding.current = Boolean(data.own && !data.own.confirmed)
      setReview(action.type !== 'release')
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
    changeView('front')
    setExpanded(false)
    setError('')
  }
  function changeView(view) {
    setMode(view)
    setWalk(null)
  }
  function choose(id) {
    if (own || busy || !trip) return
    if (!trip.free[leg].includes(id)) {
      setError('Seat ' + id + ' is unavailable for this stretch. Choose a green seat number.')
      return
    }
    setPlan(plan.map((old, i) => i === leg ? id : old))
    setError('')
    changeView('view')
    setExpanded(false)
  }
  function select(index) {
    setLeg(index)
    changeView('view')
    setExpanded(false)
  }
  const preview = walk || mode === 'aisle' ? 'Center aisle' :
    mode === 'front' ? 'Front of coach' : 'Seat ' + seat.id + ' · ' + seat.position
  return <>
    <header><div className="bar">
      <div className="logo"><BusFront size={26} /> Seat Relay</div>
      <RoutePicker route={route} locked={!trip || Boolean(own || busy)} change={changeRoute} />
      <div className="passenger">1 passenger · 50 seats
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
              <Cabin selected={seat.id} choose={choose} mode={mode} route={route}
                time={time} free={trip?.free[leg] ?? []} moving={moving && !review} walk={walk} reading={reading} />
            </Suspense>
            <div className="tag"><Eye size={16} /> {preview}</div>
            <div className="lighting" aria-label="Lighting">
              {Object.entries({ Day: Sun, Evening: Sunset, Night: Moon }).map(([label, Icon]) =>
                <button key={label} aria-pressed={time === label} onClick={() => setTime(label)}>
                  <Icon size={15} />{label}
                </button>)}
            </div>
            <div className="walk">
              <button aria-label="Reading light" title="Reading light" aria-pressed={reading}
                onClick={() => setReading(!reading)}><Lightbulb size={18} /></button>
              <button aria-label="Walk toward front" title="Walk toward front"
                onClick={() => setWalk({ direction: -1 })}><ArrowUp size={18} /></button>
              <button aria-label="Walk toward rear" title="Walk toward rear"
                onClick={() => setWalk({ direction: 1 })}><ArrowDown size={18} /></button>
            </div>
            <button className="drive" onClick={() => setMoving(!moving)}>
              {moving ? <Pause size={15} /> : <Play size={15} />}{moving ? 'Pause ride' : 'Start ride'}
            </button>
            <span className="hint"><Move size={15} /> Drag to look around</span>
          </div>
          <div className="modes">
            {Object.entries({ view: 'Seat view', details: 'Seat details', window: 'Window', aisle: 'Cabin overview', front: 'Front view' }).map(([key, title]) =>
              <button key={key} aria-pressed={!walk && mode === key} onClick={() => changeView(key)}>{title}</button>)}
          </div>
          <div className="caption">
            <span>{mode === 'front' || walk || mode === 'aisle' ? route.origin + ' to ' + route.destination : 'Row ' + (seat.row + 1) + ' · ' + seat.side + ' side · ' + seat.position}</span>
            <small>49 cm aisle · 94 cm row spacing</small>
          </div>
        </section>
        {trip && <SeatMap free={trip.free} plan={plan} leg={leg} choose={choose}
          locked={Boolean(own || busy)} expanded={expanded} toggle={() => setExpanded(!expanded)} />}
      </div>
      {error && <p role="alert">{error}</p>}
      <footer>
        <div className="summary">
          <h2>{own?.confirmed ? 'Journey confirmed' : own ? (plan.includes(null) ? 'Seat held' : 'Seats held') : 'Your journey'}</h2>
          <small>{schedule[route.from].time} – {schedule[route.to].time} · ₹{fareFor(plan)}</small>
          {!plan.includes(null) && plan[0] !== plan[1] && <small>Change seats at Tuni</small>}
        </div>
        <Journey leg={leg} plan={plan} select={select} />
        <div className="checkout">
          {own?.confirmed ? <button className="primary" onClick={() => setReview(true)}><Check size={17} /> View ticket</button>
            : own ? <>
              <span className="timer"><Clock3 size={16} /> {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
              <button disabled={busy} onClick={() => book({ type: 'release' })}>Release</button>
              <button className="primary" disabled={busy || !remaining} onClick={() => setReview(true)}>Continue booking</button>
            </> : valid ? <button className="primary" onClick={() => setReview(true)}>Review journey <ArrowRight size={18} /></button>
              : alternative ? <button className="primary" onClick={() => { setPlan(alternative); select(route.from); setError('') }}>Find available seats</button>
                : <span>{trip ? 'No seats left for this journey' : 'Checking availability…'}</span>}
        </div>
      </footer>
      {review && <Booking plan={plan} own={own} remaining={remaining} close={() => setReview(false)}
        book={book} busy={busy} error={error} />}
    </main>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
