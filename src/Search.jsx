import { useEffect, useState } from 'react'
import { ArrowRight, ArrowRightLeft, BusFront, CalendarDays, ChevronDown, MapPin, Search, Users } from 'lucide-react'
import { stops } from '../shared/trip.js'
import { dateLabel, travelDate } from '../shared/services.js'
import { demo, departures } from './service.js'

function Stop({ label, city, select }) {
  return <label className="field"><span><MapPin size={16} />{label}</span>
    <select value={city} onChange={e => select(e.target.value)}>
      {stops.map(name => <option key={name}>{name}</option>)}
    </select><ChevronDown size={18} />
  </label>
}

export function SearchPage({ today, query, setQuery, pick }) {
  const [results, setResults] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { origin, destination, date, count } = query
  const last = travelDate(Date.parse(today), 30)
  function edit(changes) {
    setQuery({ ...query, ...changes })
    setResults(null)
    setError('')
  }
  useEffect(() => {
    if (origin !== destination) submit()
  }, [])
  async function submit(event) {
    event?.preventDefault()
    if (origin === destination) return setError('Select a different destination.')
    setBusy(true)
    setError('')
    try {
      setResults(await departures(query))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return <main className="page">
    <h1>Find a bus</h1>
    <p className="sub">Choose a departure, then explore the coach from your seat.</p>
    <form onSubmit={submit} className="searchForm">
      <fieldset disabled={busy}>
        <Stop label="From" city={origin} select={origin => edit({ origin })} />
        <button type="button" aria-label="Swap stops" className="swap"
          onClick={() => edit({ origin: destination, destination: origin })}><ArrowRightLeft size={18} /></button>
        <Stop label="To" city={destination} select={destination => edit({ destination })} />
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
    {demo && <p className="note">Practice bookings are saved on this browser. Use test passenger details.</p>}
    {results && <section aria-live="polite" className="results">
      <h2>{results.length} {results.length === 1 ? 'departure' : 'departures'} · {dateLabel(date)}</h2>
      {!results.length && <p>No more buses on this date. Try another travel date.</p>}
      {results.map(result => {
        const { service, from, to, plans, available, fare, direct } = result
        const start = service.schedule[from]
        const end = service.schedule[to]
        const duration = (end.at - start.at) / 60000
        const change = to - from === 2 && direct < count
        return <article className="departure" key={service.id}>
          <div><b><BusFront size={19} />{service.name}</b><small>{service.code} · AC seater · 2 + 2</small></div>
          <div className="times">
            <div><strong>{start.time}</strong><span>{start.city}</span></div>
            <small>{Math.floor(duration / 60)}h {duration % 60}m <ArrowRight size={16} /></small>
            <div><strong>{end.time}</strong><span>{end.city}</span></div>
          </div>
          <div><b>{available} available</b>
            <small>{!plans ? 'Too few seats for this group' : change ? 'Seat change at Tuni' : 'Same seat throughout'}</small>
          </div>
          <div><strong>{plans ? '₹' + fare : '—'}</strong><small>Total for {count}</small></div>
          <button className="primary" disabled={!plans} onClick={() => pick(result)}>Choose seats</button>
        </article>
      })}
    </section>}
  </main>
}
