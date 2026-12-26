import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowRightLeft, CalendarDays, ChevronDown, MapPin, Search, Users } from 'lucide-react'
import { aliases, cities, destinations } from '../shared/network.js'
import { stretches } from '../shared/trip.js'
import { dateLabel, travelDate } from '../shared/services.js'
import { demo, departures } from './service.js'

const popular = [
  ['Visakhapatnam', 'Rajahmundry'], ['Hyderabad', 'Bengaluru'],
  ['Vijayawada', 'Chennai'], ['Hyderabad', 'Tirupati']
]

function City({ label, city, options, select }) {
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const [index, setIndex] = useState(0)
  const list = useRef(null)
  const matches = options.filter(name =>
    (name + ' ' + (aliases[name] || '')).toLowerCase().includes(term.trim().toLowerCase()))
  function choose(name) {
    select(name)
    setOpen(false)
  }
  function keydown(e) {
    if (e.key === 'Escape') setOpen(false)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      setIndex(Math.max(0, Math.min(matches.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1))))
    }
    if (open && e.key === 'Enter') {
      e.preventDefault()
      if (matches[index]) choose(matches[index])
    }
  }
  useEffect(() => {
    if (open) list.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index, open])
  return <div className="field city" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }}>
    <label htmlFor={label}><MapPin size={16} />{label}</label>
    <input id={label} role="combobox" aria-expanded={open} aria-controls={label + '-cities'}
      aria-autocomplete="list" autoComplete="off" placeholder={city || 'Choose city'}
      aria-activedescendant={open && matches[index] ? label + index : undefined}
      value={open ? term : city} onFocus={() => { setOpen(true); setTerm(''); setIndex(0) }}
      onClick={() => { if (!open) { setTerm(''); setIndex(0); setOpen(true) } }} onKeyDown={keydown}
      onChange={e => { setOpen(true); setTerm(e.target.value); setIndex(0) }} />
    <ChevronDown size={17} />
    {open && <div className="cities" id={label + '-cities'} role="listbox" ref={list}>
      {matches.map((name, i) => <button type="button" id={label + i} role="option"
        aria-selected={i === index} key={name} tabIndex={-1} onMouseDown={e => e.preventDefault()}
        onClick={() => choose(name)}>{name}{aliases[name] && <small>{aliases[name]}</small>}</button>)}
      {!matches.length && <p>No matching city on this route.</p>}
    </div>}
  </div>
}

function Departure({ result, count, pick }) {
  const { service, from, to, plans, available, fare, change, windows } = result
  const start = service.schedule[from]
  const end = service.schedule[to]
  const duration = (end.at - start.at) / 60000
  const switchAt = change && plans.map(stretches).find(parts => parts.length > 1)[1].from
  return <article className="departure">
    <div><b>{service.name}</b><small>{service.code} · AC seater · 2 + 2</small></div>
    <div className="times">
      <div><strong>{start.time}</strong><span>{start.city}</span></div>
      <small>{Math.floor(duration / 60)}h {duration % 60}m <ArrowRight size={16} /></small>
      <div><strong>{end.time}{end.date !== start.date && <sup>+1</sup>}</strong><span>{end.city}</span></div>
    </div>
    <div><b>{change ? 'Seat change' : available + ' through seats'}</b>
      <small>{!plans ? 'Too few seats for this group' : change ?
        service.schedule[switchAt].city + ' · ' + service.schedule[switchAt].time : windows + ' window seats'}</small>
    </div>
    <div><strong>{plans ? '₹' + fare : '—'}</strong><small>Total for {count}</small></div>
    <button className="primary" disabled={!plans} onClick={() => pick(result)}>
      {change ? 'View seat change' : 'Choose seats'}
    </button>
    <details className="timeline">
      <summary>Route & boarding points</summary>
      {service.schedule.slice(from, to + 1).map(stop => <div key={stop.city}>
        <b>{stop.time} · {stop.city}</b>
        <small>{dateLabel(stop.date)} · {stop.points[0]}</small>
      </div>)}
    </details>
  </article>
}

export function SearchPage({ today, query, setQuery, pick }) {
  const [results, setResults] = useState(null)
  const [sort, setSort] = useState('time')
  const [windowOnly, setWindowOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { origin, destination, date, count } = query
  const last = travelDate(Date.parse(today), 30)
  const options = destinations(origin)
  const visible = results?.filter(item => !windowOnly || item.windows >= count)
    .sort((a, b) => Number(!a.plans) - Number(!b.plans) || Number(a.change) - Number(b.change) ||
      (sort === 'fare' ? a.fare - b.fare : 0))
  function edit(changes) {
    setQuery({ ...query, ...changes })
    setResults(null)
    setError('')
  }
  async function submit(event) {
    event.preventDefault()
    if (!destination || !options.includes(destination)) return setError('Choose a destination served from ' + origin + '.')
    setBusy(true)
    setError('')
    try {
      const found = await departures(query)
      setResults(found)
      setWindowOnly(false)
      localStorage.setItem('seat-relay.recent', JSON.stringify([origin, destination]))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const recent = JSON.parse(localStorage.getItem('seat-relay.recent'))
  return <main className="page searchPage">
    <div className="vista">
      <span>Intercity coach travel · {cities.length} cities</span>
      <h1>Find your seat.</h1>
      <p>Explore the coach in 3D before you book.</p>
    </div>
    <form onSubmit={submit} className="searchForm">
      <fieldset disabled={busy}>
        <City label="From" city={origin} options={cities} select={origin =>
          edit({ origin, destination: destinations(origin).includes(destination) ? destination : '' })} />
        <button type="button" aria-label="Swap stops" className="swap" disabled={!destination}
          onClick={() => edit({ origin: destination, destination: origin })}><ArrowRightLeft size={18} /></button>
        <City label="To" city={destination} options={options} select={destination => edit({ destination })} />
        <label className="field"><span><CalendarDays size={16} />Travel date</span>
          <input type="date" required value={date} min={today} max={last}
            onChange={e => edit({ date: e.target.value })} />
        </label>
        <label className="field"><span><Users size={16} />Passengers</span>
          <select value={count} onChange={e => edit({ count: Number(e.target.value) })}>
            {[1, 2, 3, 4].map(n => <option key={n}>{n}</option>)}
          </select><ChevronDown size={18} />
        </label>
        <button className="primary" disabled={busy}><Search size={18} />{busy ? 'Searching…' : 'Search buses'}</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
    {demo && <p className="note">Practice bookings stay on this browser. Use test passenger details.</p>}
    {results ? <section className="results">
      <div className="filters">
        <h2>{visible.length} departures · {dateLabel(date)}</h2>
        <label><input type="checkbox" checked={windowOnly} onChange={e => setWindowOnly(e.target.checked)} /> Window seats</label>
        <select aria-label="Sort departures" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="time">Earliest departure</option><option value="fare">Lowest fare</option>
        </select>
      </div>
      {!visible.length && <p>{windowOnly ? 'Try removing the window filter.' : 'No more buses on this date. Try another date.'}</p>}
      {visible.map(result => <Departure key={result.service.id} result={result} count={count} pick={item =>
        pick({ ...item, plans: windowOnly ? item.windowPlans : item.plans, windowOnly })} />)}
    </section> : <section className="routes">
      <h2>Popular routes</h2>
      <div>{popular.map(([origin, destination]) => <button key={origin} onClick={() => edit({ origin, destination })}>
        {origin}<ArrowRight size={15} />{destination}
      </button>)}</div>
      {recent && <button className="recent" onClick={() => edit({ origin: recent[0], destination: recent[1] })}>
        Recent search · {recent.join(' → ')}
      </button>}
    </section>}
  </main>
}
