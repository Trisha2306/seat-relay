import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, BusFront, ChevronDown, Clock3, Eye, Grid2X2, Move, Ticket, ArrowUp, ArrowDown, Lightbulb } from 'lucide-react'
import { seats, stops, routeFor, layout } from '../shared/trip.js'
import { calendar, request, remember } from './service.js'
import { groupPlan, dateLabel, price, travelDate } from '../shared/services.js'
import { SearchPage } from './Search.jsx'
import { Booking, Tickets } from './Booking.jsx'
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

function Journey({ plan, leg, select, schedule }) {
  return <div className="journey">
    {plan.map((id, index) => id !== null && <button key={index} onClick={() => select(index)}
      aria-pressed={leg === index}>
      <span className="dot" /><span><b>Seat {id}</b>
        <small>{schedule[index].city} to {schedule[index + 1].city}</small></span>
    </button>)}
  </div>
}

function Coach({ selection, finish, back }) {
  const { service, token, from, to } = selection
  const { schedule } = service
  const [plans, setPlans] = useState(selection.plans)
  const [passenger, setPassenger] = useState(0)
  const plan = plans[passenger]
  const [trip, setTrip] = useState()
  const [leg, setLeg] = useState(from)
  const [mode, setMode] = useState('view')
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
      const data = await request(service.id, token)
      if (flight.current !== seq) return
      setTrip(data)
      setClock(data.now)
      if (holding.current && !data.own) {
        setReview(false)
        setError('Your hold expired. Check availability and choose your seats again.')
      }
      holding.current = Boolean(data.own && !data.own.confirmed)
      if (data.own?.confirmed) return finish(data)
      if (data.own) setPlans(data.own.plans)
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
      const data = await request(service.id, token, action)
      setTrip(data)
      setClock(data.now)
      holding.current = Boolean(data.own && !data.own.confirmed)
      if (data.own?.confirmed) return finish(data)
      setReview(action.type !== 'release')
    } catch (e) {
      setError(e.message)
      if (!own) setReview(false)
      await refresh()
    } finally {
      flight.current++
      setBusy(false)
    }
  }
  const route = routeFor(plan, schedule.map(stop => stop.city))
  const free = trip?.free.map((pool, i) => pool.filter(id =>
    !plans.some((other, j) => j !== passenger && other[i] === id)))
  const departed = trip && clock >= schedule[from].at
  const valid = trip && !departed && plans.every(p => p.every((id, i) => id === null || trip.free[i].includes(id)))
  const alternative = !valid && trip && !departed && groupPlan(trip.free, from, to, plans.length)
  const seat = seats[plan[leg] - 1]
  const split = plans.some(p => !p.includes(null) && p[0] !== p[1])
  function changeView(view) {
    setMode(view)
    setWalk(null)
  }
  function savePlans(next) {
    setPlans(next)
    sessionStorage.setItem(activeKey, JSON.stringify({ ...selection, plans: next }))
  }
  function choose(id) {
    if (own || busy || !trip || departed) return
    if (!free[leg].includes(id)) {
      setError('Seat ' + id + ' is unavailable for this stretch. Choose an available seat.')
      return
    }
    // Keep a through seat together when a passenger changes it on the first stretch.
    const through = leg === 0 && plan[0] === plan[1] && free[1].includes(id)
    const next = plans.map((p, index) => index !== passenger ? p :
      p.map((old, i) => i === leg || through ? id : old))
    savePlans(next)
    setError('')
    changeView('view')
    setExpanded(false)
  }
  function select(index) {
    setLeg(index)
    changeView('view')
    setExpanded(false)
  }
  async function leave() {
    if (own && !confirm('Release the held seats and return to search?')) return
    setBusy(true)
    flight.current++
    try {
      if (own) await request(service.id, token, { type: 'release' })
      back()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  const preview = walk || mode === 'aisle' ? 'Center aisle' :
    'Seat ' + seat.id + ' · ' + seat.position
  return <main>
      <div className="coachBar">
        <button disabled={busy} onClick={leave}>← Search buses</button>
        <b>{route.origin} → {route.destination}</b>
        <span>{dateLabel(service.date)} · {service.name} · {service.code}</span>
      </div>
      {plans.length > 1 && <div className="people">
        {plans.map((p, i) => <button key={i} aria-pressed={passenger === i} onClick={() => {
          setPassenger(i)
          select(from)
        }}>Passenger {i+1} · {p.filter(Boolean).join(' → ')}</button>)}
      </div>}
      <div className="layout">
        <section className="viewer">
          <div className="scene">
            <Suspense fallback={<p className="tag">Opening cabin…</p>}>
              <Cabin selected={seat.id} choose={choose} mode={mode} route={route}
                leg={leg} timetable={schedule} free={free?.[leg] ?? []} walk={walk} reading={reading} />
            </Suspense>
            <div className="tag"><Eye size={16} /> {preview}</div>
            <div className="walk">
              <button aria-label="Reading light" title="Reading light" aria-pressed={reading}
                onClick={() => setReading(!reading)}><Lightbulb size={18} /></button>
              <button aria-label="Walk toward front" title="Walk toward front"
                onClick={() => setWalk({ direction: -1 })}><ArrowUp size={18} /></button>
              <button aria-label="Walk toward rear" title="Walk toward rear"
                onClick={() => setWalk({ direction: 1 })}><ArrowDown size={18} /></button>
            </div>
            <span className="hint"><Move size={15} /> Drag to look around</span>
          </div>
          <div className="modes">
            {Object.entries({ view: 'Seat view', details: 'Seat details', aisle: 'Cabin overview' }).map(([key, title]) =>
              <button key={key} aria-pressed={!walk && mode === key} onClick={() => changeView(key)}>{title}</button>)}
          </div>
          <div className="caption">
            <span>{walk || mode === 'aisle' ? route.origin + ' to ' + route.destination : 'Row ' + (seat.row + 1) + ' · ' + seat.side + ' side · ' + seat.position}</span>
            <small>{Math.round(layout.aisle*100)} cm aisle · {Math.round(layout.pitch*100)} cm row spacing</small>
          </div>
        </section>
        {trip && <SeatMap free={free} plan={plan} leg={leg} choose={choose}
          locked={Boolean(own || busy || departed)} expanded={expanded} toggle={() => setExpanded(!expanded)} />}
      </div>
      {error && <p role="alert">{error}</p>}
      <footer>
        <div className="summary">
          <h2>{own ? 'Seats held' : 'Your journey'}</h2>
          <small>{schedule[route.from].time} – {schedule[route.to].time} · ₹{price(plans, service)} · {plans.length} {plans.length === 1 ? "passenger" : "passengers"}</small>
          {split && <small>Change seats at Tuni</small>}
        </div>
        <Journey schedule={schedule} leg={leg} plan={plan} select={select} />
        <div className="checkout">
          {departed ? <span>This departure has left. Search for another bus.</span>
            : own ? <>
              <span className="timer"><Clock3 size={16} /> {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
              <button disabled={busy} onClick={() => book({ type: 'release' })}>Release</button>
              <button className="primary" disabled={busy || !remaining} onClick={() => setReview(true)}>Continue booking</button>
            </> : valid ? <button className="primary" onClick={() => setReview(true)}>Review journey <ArrowRight size={18} /></button>
              : alternative ? <button className="primary" onClick={() => { savePlans(alternative); select(route.from); setError('') }}>Find available seats</button>
                : <span>{trip ? 'No seats left for this journey' : 'Checking availability…'}</span>}
        </div>
      </footer>
      {review && <Booking plans={plans} service={service} own={own} remaining={remaining} close={() => setReview(false)}
        book={book} busy={busy} error={error} />}
    </main>
}

const activeKey = 'seat-relay.active'
function App() {
  const [today, setToday] = useState('')
  const [error, setError] = useState('')
  const [selection, setSelection] = useState(() => JSON.parse(sessionStorage.getItem(activeKey)))
  const [query, setQuery] = useState(selection?.query ?? {
    origin: stops[0], destination: stops[2], count: 1, date: ''
  })
  const [receipt, setReceipt] = useState(null)
  const [tickets, setTickets] = useState(false)
  useEffect(() => {
    calendar().then(date => {
      setToday(date)
      if (selection && selection.service.date < date) start()
      setQuery(q => ({ ...q, date: selection?.service.date >= date ? selection.service.date : travelDate(Date.parse(date), 1) }))
    }).catch(e => setError(e.message))
  }, [])
  function pick(result) {
    const selected = { ...result, query, token: crypto.randomUUID() }
    sessionStorage.setItem(activeKey, JSON.stringify(selected))
    setSelection(selected)
    window.scrollTo(0, 0)
  }
  function start() {
    sessionStorage.removeItem(activeKey)
    setSelection(null)
    setReceipt(null)
    setTickets(false)
    window.scrollTo(0, 0)
  }
  function show(data) {
    remember(data.service, data.own)
    start()
    setReceipt(data)
    setTickets(true)
  }
  return <>
    <header><div className="bar">
      <div className="logo"><BusFront size={26} />Seat Relay</div>
      {!selection && <nav>
        <button aria-pressed={!tickets} onClick={start}>Search</button>
        <button aria-pressed={tickets} onClick={() => {
          setReceipt(null)
          setTickets(true)
        }}><Ticket size={18} />My bookings</button>
      </nav>}
    </div></header>
    {selection ? <Coach selection={selection} finish={show} back={start} /> :
      tickets ? <Tickets receipt={receipt} show={show} start={start} /> :
      today ? <SearchPage today={today} query={query} setQuery={setQuery} pick={pick} /> :
      <main>{error ? <p role="alert">{error} <button onClick={() => location.reload()}>Retry</button></p> : 'Loading timetable…'}</main>}
  </>
}

createRoot(document.getElementById('root')).render(<App />)
