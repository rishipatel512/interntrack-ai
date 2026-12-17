import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bell, CalendarPlus, Check, ChevronRight } from 'lucide-react'
import { updateApplication, statuses, type Application } from './applications'
import { useJobs, type Match } from './jobs'

type Method = 'score' | 'tfidf' | 'semantic' | 'hybrid'
const methods: Record<Method, string> = {
  score: 'Skill match',
  tfidf: 'TF-IDF',
  semantic: 'MiniLM',
  hybrid: 'Hybrid',
}
const methodKeys = Object.keys(methods) as Method[]
const keyFor = (job: Application) => job.company + ' · ' + job.position

export function Ranking() {
  const [model, setModel] = useState(false)
  const { jobs, setJobs, ranking, status } = useJobs(true, model)
  const [method, setMethod] = useState<Method>('hybrid')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  if (!ranking) return <main className="wrap">{status}</main>
  const rows = [...ranking.results].sort((a, b) => (b[method] ?? -2) - (a[method] ?? -2))
  const labeled = rows.filter((r) => jobs.find((j) => j.id === r.id)?.relevance != null)
  function precision(m: Method) {
    const top = [...labeled].sort((a, b) => (b[m] ?? -2) - (a[m] ?? -2)).slice(0, 3)
    if (top.length < 3 || labeled.some((r) => r[m] === null)) return '—'
    return (
      Math.round(
        (100 * top.filter((r) => (jobs.find((j) => j.id === r.id)?.relevance ?? 0) >= 3).length) /
          3,
      ) + '%'
    )
  }
  return (
    <main className="wrap feature">
      <h1>Rank jobs</h1>
      <p>Compare saved job descriptions against your current résumé. Higher values rank first.</p>
      {import.meta.env.MODE === 'demo' && ranking.has_resume && ranking.results.length > 0 && (
        <p aria-live="polite">
          {model
            ? status || (ranking.results[0].semantic === null ? 'Running MiniLM in this browser…' : 'MiniLM is running locally in this tab.')
            : 'Select MiniLM to download the model and runtime (about 38 MB) and compare meaning in your browser.'}
        </p>
      )}
      <div className="method-tabs">
        {methodKeys.map((key) => (
          <button
            key={key}
            aria-pressed={key === method}
            className={key === method ? 'primary' : ''}
            onClick={() => {
              if (import.meta.env.MODE === 'demo' && key === 'semantic') setModel(true)
              setMethod(key)
            }}
          >
            {methods[key]}
          </button>
        ))}
      </div>
      {!ranking.has_resume ? (
        <p className="panel message">
          <Link to="/resume">Upload a résumé</Link> to compare jobs.
        </p>
      ) : !rows.length ? (
        <p className="panel message">
          <Link to="/matcher">Save a job description</Link> to start ranking.
        </p>
      ) : (
        <>
          {error && <p role="alert">{error}</p>}
          {rows.map((result, index) => {
            const job = jobs.find((item) => item.id === result.id)
            if (!job) return null
            return (
              <div className="panel ranked" key={result.id}>
                <div>
                  <Link to={`/matcher?id=${job.id}`}>
                    {index + 1}. {keyFor(job)}
                  </Link>
                  <p>
                    {result.missing.length
                      ? 'Missing · ' + result.missing.join(', ')
                      : result.score === null
                        ? 'No catalog skills'
                        : 'All detected skills matched'}
                  </p>
                </div>
                <div className="metrics">
                  {methodKeys.map((key) => (
                    <div className={key === method ? 'selected' : ''} key={key}>
                      {methods[key]}
                      <strong>
                        {result[key] === null
                          ? '—'
                          : key === 'score'
                            ? result.score + '%'
                            : key === 'hybrid'
                              ? result.hybrid
                              : result[key]?.toFixed(3)}
                      </strong>
                    </div>
                  ))}
                </div>
                <label>
                  Your rating
                  <select
                    aria-label={'Your rating for ' + keyFor(job)}
                    value={job.relevance ?? ''}
                    disabled={saving}
                    onChange={async (event) => {
                      const value = event.target.value
                      setSaving(true)
                      setError('')
                      try {
                        const saved = await updateApplication(job.id, {
                          relevance: value === '' ? null : Number(value),
                        })
                        setJobs((old) => old.map((item) => (item.id === job.id ? saved : item)))
                      } catch {
                        setError('Could not save rating.')
                      } finally {
                        setSaving(false)
                      }
                    }}
                  >
                    <option value="">Unrated</option>
                    {[0, 1, 2, 3, 4].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              </div>
            )
          })}
          <section className="panel explain">
            <h2>Compare the rankings</h2>
            <p>
              Skill match is coverage. TF-IDF and MiniLM are cosine similarities. Hybrid uses 60%
              coverage, 30% MiniLM and 10% TF-IDF, rescaling when a component is unavailable. A dash
              means no score.
            </p>
            <p>
              Rate role relevance from 0 (unrelated) to 4 (excellent). Precision@3 counts the
              fraction of the top three rated jobs you marked 3 or 4. Add at least four ratings to
              compare rankings.
            </p>
            {labeled.length >= 4 && (
              <div className="metrics">
                {methodKeys.map((m) => (
                  <div key={m}>
                    {methods[m]}
                    <strong>{precision(m)}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  )
}

function questions(job: Application, result?: Match) {
  const primary = result?.matched[0]
  const gap = result?.missing[0]
  return [
    [
      `Why do you want to work as a ${job.position} at ${job.company}?`,
      'Connect a specific responsibility to a project and explain what you want to learn.',
    ],
    [
      primary
        ? `Describe a decision you made using ${primary}. What would have changed with another tool?`
        : 'Walk me through your most relevant project. What was your contribution?',
      'Name the constraint, compare two options and give a measurable result if available.',
    ],
    [
      gap
        ? `This posting mentions ${gap}. How would you get productive with it in your first week?`
        : 'Tell me about a skill you had to learn quickly.',
      'Be candid about your experience. Propose a small deliverable and a way to verify it.',
    ],
    [
      `A change you just shipped at ${job.company} causes intermittent failures. How do you respond?`,
      'Cover impact, rollback, reproduction, testing and communication.',
    ],
    [
      'Describe a time you disagreed with a teammate. How did you resolve it?',
      'Use the situation, task, action and result structure. Explain what you would do differently.',
    ],
  ]
}

export function Practice() {
  const { jobs, ranking, status } = useJobs(true)
  const [params, setParams] = useSearchParams()
  const job = jobs.find((item) => String(item.id) === params.get('id')) ?? jobs[0]
  const [index, setIndex] = useState(0)
  if (status) return <main className="wrap">{status}</main>
  if (!job)
    return (
      <main className="wrap">
        <Link to="/applications">Add an application</Link> to start interview practice.
      </main>
    )
  const result = ranking?.results.find((row) => row.id === job.id)
  const items = questions(job, result)
  return (
    <main className="wrap feature">
      <h1>Interview prep</h1>
      <p>Practice out loud, then open the answer guide. Your responses stay private.</p>
      <label className="pick">
        Choose a role
        <select
          value={job.id}
          onChange={(e) => {
            setParams({ id: e.target.value })
            setIndex(0)
          }}
        >
          {jobs.map((item) => (
            <option key={item.id} value={item.id}>
              {keyFor(item)}
            </option>
          ))}
        </select>
      </label>
      {!result && (
        <p>
          <Link to={`/matcher?id=${job.id}`}>Match this role</Link> to tailor questions to skills
          and gaps.
        </p>
      )}
      <section className="panel question" key={job.id + '-' + index}>
        <strong>
          Question {index + 1} of {items.length}
        </strong>
        <h2>{items[index][0]}</h2>
        <details>
          <summary>Answer guide</summary>
          <p>{items[index][1]}</p>
        </details>
        <div className="button-line">
          <button disabled={!index} onClick={() => setIndex(index - 1)}>
            Previous
          </button>
          <button className="primary" onClick={() => setIndex((index + 1) % items.length)}>
            {index === items.length - 1 ? 'Start again' : 'Next question'}
            <ChevronRight size={16} />
          </button>
        </div>
      </section>
    </main>
  )
}

function eventsFor(jobs: Application[]) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return jobs
    .flatMap((job) => {
      const date =
        job.status === 'Saved'
          ? job.deadline
          : job.status === 'Interview'
            ? job.interview_date
            : null
      if (!date) return []
      const when = new Date(date + 'T00:00:00')
      const days = Math.round((when.getTime() - today.getTime()) / 86400000)
      const title = (job.status === 'Saved' ? 'Apply to ' : 'Interview with ') + keyFor(job)
      return [{ id: job.id, title, date, days, when }]
    })
    .sort((a, b) => a.days - b.days)
}

function calendar(event: ReturnType<typeof eventsFor>[number]) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
  const title = event.title.replace(/[\r\n]/g, ' ').replace(/[\\;,]/g, (char) => '\\' + char)
  const data = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//InternTrack//Reminders//EN',
    'BEGIN:VEVENT',
    'UID:interntrack-' + event.id + '-' + event.date + '@localhost',
    'DTSTAMP:' + stamp,
    'DTSTART;VALUE=DATE:' + event.date.replaceAll('-', ''),
    'SUMMARY:' + title,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    'DESCRIPTION:' + title,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(data)
}

export function Reminders({
  applications,
  full = false,
}: {
  applications: Application[]
  full?: boolean
}) {
  const [enabled, setEnabled] = useState(import.meta.env.MODE !== 'demo' && localStorage.getItem('alerts') === 'yes')
  const [note, setNote] = useState('')
  const events = eventsFor(applications).filter(
    (item) => item.days >= 0 && (full || item.days <= 7),
  )
  useEffect(() => {
    if (!enabled || !('Notification' in window) || Notification.permission !== 'granted') return
    function notify() {
      for (const item of eventsFor(applications)) {
        const key = ['alert', item.id, item.date, item.days].join('-')
        if (![0, 1, 3].includes(item.days) || localStorage.getItem(key)) continue
        try {
          new Notification(item.title, {
            body: item.days ? 'In ' + item.days + ' day(s)' : 'Today',
          })
          localStorage.setItem(key, 'sent')
        } catch {
          setNote('System notifications unavailable. Use calendar alerts instead.')
        }
      }
    }
    notify()
    const timer = window.setInterval(notify, 60000)
    return () => window.clearInterval(timer)
  }, [enabled, applications])
  if (!events.length && !full) return null
  return (
    <section className="panel explain">
      <h2>
        <Bell size={18} />
        {full ? 'Deadline reminders' : 'Next 7 days'}
      </h2>
      {full && import.meta.env.MODE === 'demo' && <p>Download a calendar event to set a one-day reminder.</p>}
      {full && import.meta.env.MODE !== 'demo' && (
        <>
          <p>
            Set deadlines for Saved roles and dates for Interviews. Browser alerts run on Dashboard
            or Analytics at 3 days, 1 day and on the date. Download a calendar event for a one-day
            alert outside the app.
          </p>
          <button
            onClick={async () => {
              if (
                !enabled &&
                (!('Notification' in window) ||
                  (await Notification.requestPermission()) !== 'granted')
              ) {
                setNote(
                  'Browser notifications are unavailable or blocked. Use calendar events instead.',
                )
                return
              }
              setNote('')
              localStorage.setItem('alerts', enabled ? 'no' : 'yes')
              setEnabled(!enabled)
            }}
          >
            {enabled ? <Check size={15} /> : <Bell size={15} />}
            {enabled ? 'Disable browser alerts' : 'Enable browser alerts'}
          </button>
          {note && <p role="status">{note}</p>}
        </>
      )}
      {!events.length && <p>No upcoming deadlines or interviews.</p>}
      {events.map((event) => (
        <div className="event" key={event.id}>
          <strong>
            {event.days
              ? event.when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
              : 'Today'}
          </strong>
          <span>{event.title}</span>
          <a download={'interntrack-' + event.id + '.ics'} href={calendar(event)}>
            <CalendarPlus size={15} />
            Calendar
          </a>
        </div>
      ))}
    </section>
  )
}

export function Analytics() {
  const { jobs, ranking, status } = useJobs(true)
  if (status) return <main className="wrap">{status}</main>
  const gaps = new Map<string, number>()
  for (const row of ranking?.results ?? [])
    for (const skill of row.missing) gaps.set(skill, (gaps.get(skill) ?? 0) + 1)
  const bars = (items: [string, number][], total: number) =>
    items.map(([name, count]) => (
      <div className="stat-line" key={name}>
        <span>{name}</span>
        <progress max={total || 1} value={count} />
        <strong>{count}</strong>
      </div>
    ))
  return (
    <main className="wrap feature">
      <h1>Analytics</h1>
      <p>
        {jobs.length} tracked roles · {jobs.filter((j) => j.status === 'Offer').length} offers ·{' '}
        {jobs.filter((j) => j.status === 'Rejected').length} rejections
      </p>
      <div className="analytics-grid">
        <section className="panel explain">
          <h2>Current stages</h2>
          {bars(
            statuses.map((s) => [s, jobs.filter((j) => j.status === s).length]),
            jobs.length,
          )}
        </section>
        <section className="panel explain">
          <h2>Recurring skill gaps</h2>
          {gaps.size ? (
            <>
              <p>Number of postings mentioning each missing skill.</p>
              {bars(
                [...gaps].sort((a, b) => b[1] - a[1]).slice(0, 7),
                ranking?.results.length ?? 0,
              )}
            </>
          ) : (
            <p>
              No gaps to show. <Link to="/matcher">Compare a role</Link> with your current résumé.
            </p>
          )}
        </section>
      </div>
      <Reminders applications={jobs} full />
    </main>
  )
}
