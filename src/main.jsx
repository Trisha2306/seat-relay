import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, BusFront, ChevronDown, Clock3, Eye, Grid2X2, Move, Ticket, ArrowUp, ArrowDown, Lightbulb } from 'lucide-react'
import { seats, routeFor, layout, price, stretches } from '../shared/trip.js'
import { calendar, request, remember } from './service.js'
import { groupPlan, dateLabel, travelDate, throughSeats } from '../shared/services.js'
import { SearchPage } from './Search.jsx'
import { Booking, Tickets, Points } from './Booking.jsx'
import './style.css'

const Cabin = lazy(() => import('./Cabin.jsx'))

function SeatMap({ free, plan, leg, choose, locked, expanded, toggle }) {
  return <aside className={expanded ? 'expanded' : ''}>
    <button className="mapToggle" aria-expanded={expanded} onClick={toggle}>
      <Grid2X2 size={17} /> Seat map · {free.length} available <ChevronDown size={17} />
    </button>
    <div className="map">
      <div className="mapTitle"><h2>Choose your seat</h2>
        <span>{free.length} available</span>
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
              aria-pressed={active} disabled={locked || !free.includes(seat.id)}
              onClick={() => choose(seat.id)}>{seat.id}</button>
          })}
        </div>
      </div>
    </div>
  </aside>
}

function Journey({ plan, leg, select, schedule }) {
  return <div className="journey">
    {stretches(plan).map(({ id, from, to }) => <button key={from} onClick={() => select(from)}
      aria-pressed={leg === from}>
      <span className="dot" /><span><b>Seat {id}</b>
        <small>{schedule[from].city} to {schedule[to].city}</small></span>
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
  const route = routeFor(plan, schedule)
  const section = stretches(plan).find(part => part.from <= leg && leg < part.to)
  const [compare, setCompare] = useState(null)
  const [windowOnly, setWindowOnly] = useState(Boolean(selection.windowOnly))
  const [lastSeat, setLastSeat] = useState(null)
  const free = trip?.free.map((pool, i) => pool.filter(id =>
    !plans.some((other, j) => j !== passenger && other[i] === id)))
  const choices = free ? throughSeats(free, section.from, section.to).filter(id =>
    !windowOnly || seats[id - 1].position === 'Window') : []
  const departed = trip && clock >= schedule[from].at
  const valid = trip && !departed && plans.every(p => p.every((id, i) => id === null || trip.free[i].includes(id)))
  const alternative = !valid && trip && !departed && groupPlan(trip.free, from, to, plans.length, selection.change)
  const seat = seats[plan[leg] - 1]
  const split = plans.some(p => stretches(p).length > 1)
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
    if (!choices.includes(id)) {
      setError('Seat ' + id + ' is unavailable for this stretch. Choose an available seat.')
      return
    }
    if (seat.id !== id) { setLastSeat(seat.id); if (!compare?.includes(id)) setCompare(null) }
    const next = plans.map((p, index) => index !== passenger ? p :
      p.map((old, i) => i >= section.from && i < section.to ? id : old))
    savePlans(next)
    setError('')
    changeView('view')
    setExpanded(false)
  }
  function select(index) {
    setLeg(index)
    setLastSeat(null)
    setCompare(null)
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
        <span>{dateLabel(schedule[from].date)} · {service.name} · {service.code}</span>
      </div>
      {plans.length > 1 && <div className="people">
        {plans.map((p, i) => <button key={i} aria-pressed={passenger === i} onClick={() => {
          setPassenger(i)
          select(from)
        }}>Passenger {i+1} · {stretches(p).map(part => part.id).join(' → ')}</button>)}
      </div>}
      <div className="layout">
        <section className="viewer">
          <div className="scene">
            <Suspense fallback={<p className="tag">Opening cabin…</p>}>
              <Cabin selected={seat.id} choose={choose} mode={mode} route={route}
                leg={leg} timetable={schedule} free={choices} walk={walk} reading={reading} />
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
          {lastSeat && <div className="compare">
            <button onClick={() => setCompare(compare ? null : [lastSeat, seat.id])}>
              {compare ? 'Close comparison' : 'Compare seats ' + lastSeat + ' and ' + seat.id}
            </button>
            {compare && compare.map(id => {
              const item = seats[id - 1]
              return <button key={id} onClick={() => choose(id)} aria-pressed={seat.id === id}
                disabled={!choices.includes(id) || Boolean(own)}>
                <b>Seat {id} · {item.position}</b>
                <small>Row {item.row + 1} · {item.side} side</small>
                <small>{item.row < 3 ? 'Near the front' : item.row > 9 ? 'Near the rear' : 'Mid-coach'}</small>
              </button>
            })}
          </div>}
        </section>
        {trip && <SeatMap free={choices} plan={plan} leg={leg} choose={choose}
          locked={Boolean(own || busy || departed)} expanded={expanded} toggle={() => setExpanded(!expanded)} />}
      </div>
      {error && <p role="alert">{error}</p>}
      <footer>
        <div className="summary">
          <h2>{own ? 'Seats held' : 'Your journey'}</h2>
          <small>{schedule[route.from].time} – {schedule[route.to].time} · ₹{price(plans, service)} · {plans.length} {plans.length === 1 ? "passenger" : "passengers"}</small>
          {split && <small>Seat change on this coach</small>}
        </div>
        <label className="windowOnly"><input type="checkbox" checked={Boolean(windowOnly)} onChange={e => setWindowOnly(e.target.checked)} />Window seats</label>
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
      {review && <Booking plans={plans} service={service} board={selection.board} drop={selection.drop} own={own} remaining={remaining} close={() => setReview(false)}
        book={book} busy={busy} error={error} />}
    </main>
}

const activeKey = 'seat-relay.active'
function App() {
  const [today, setToday] = useState('')
  const [error, setError] = useState('')
  const [selection, setSelection] = useState(() => {
    const draft = JSON.parse(sessionStorage.getItem(activeKey))
    return draft?.service.schedule[0].points ? draft : null
  })
  const [points, setPoints] = useState(null)
  const [query, setQuery] = useState(selection?.query ?? {
    origin: 'Visakhapatnam', destination: 'Rajahmundry', count: 1, date: ''
  })
  const [receipt, setReceipt] = useState(null)
  const [tickets, setTickets] = useState(false)
  useEffect(() => {
    calendar().then(date => {
      setToday(date)
      if (selection && selection.service.schedule[selection.from].date < date) start()
      setQuery(q => ({ ...q, date: selection?.query.date >= date ? selection.query.date : travelDate(Date.parse(date), 1) }))
    }).catch(e => setError(e.message))
  }, [])
  function pick(result) {
    const selected = { ...result, query, token: crypto.randomUUID() }
    sessionStorage.setItem(activeKey, JSON.stringify(selected))
    setSelection(selected)
    setPoints(null)
    window.scrollTo(0, 0)
  }
  function start() {
    sessionStorage.removeItem(activeKey)
    setSelection(null)
    setPoints(null)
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
      {!selection && !points && <nav>
        <button aria-pressed={!tickets} onClick={start}>Search</button>
        <button aria-pressed={tickets} onClick={() => {
          setReceipt(null)
          setTickets(true)
        }}><Ticket size={18} />My bookings</button>
      </nav>}
    </div></header>
    {selection ? <Coach selection={selection} finish={show} back={start} /> :
      points ? <Points selection={points} next={pick} back={() => setPoints(null)} /> :
      tickets ? <Tickets receipt={receipt} show={show} start={start} /> :
      today ? <SearchPage today={today} query={query} setQuery={setQuery} pick={item => { setPoints(item); window.scrollTo(0, 0) }} /> :
      <main>{error ? <p role="alert">{error} <button onClick={() => location.reload()}>Retry</button></p> : 'Loading timetable…'}</main>}
  </>
}

createRoot(document.getElementById('root')).render(<App />)
