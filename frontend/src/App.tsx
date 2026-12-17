import { useEffect, useState } from 'react'
import {
  CalendarDays,
  ChevronDown,
  Layers,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { getApplications, statuses, type Application } from './applications'
import { CompanyMark, Illustration } from './Artwork'
import { AddApplication, ApplicationDialog } from './AddApplication'
import { ApplicationActions, type RowAction } from './ApplicationActions'
import { Link, BrowserRouter, HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { BriefcaseBusiness, FileText, LayoutDashboard } from 'lucide-react'
import { ResumePage } from './ResumePage'
import './App.css'
import './Workspace.css'
import { Target, MessagesSquare, ChartNoAxesCombined, ListOrdered } from 'lucide-react'
import { Matcher } from './Matcher'
import { Analytics, Practice, Ranking, Reminders } from './Tools'
import './Features.css'

function Summary({ applications }: { applications: Application[] }) {
  const count = (status: string) => applications.filter((app) => app.status === status).length

  const cards = [
    { label: 'Total roles', value: applications.length, color: 'blue' },
    { label: 'Saved', value: count('Saved'), color: 'purple' },
    { label: 'Applied', value: count('Applied'), color: 'green' },
    { label: 'Interview', value: count('Interview'), color: 'orange' },
  ]

  return (
    <section className="cards" aria-label="Current application counts">
      {cards.map((card) => (
        <article className={card.color} key={card.label}>
          <span>{card.label}</span>
          <strong>{card.value}</strong>
          <Illustration name={card.label} />
        </article>
      ))}
    </section>
  )
}

type TableProps = {
  applications: Application[]
  loading: boolean
  onUpdated: (saved: Application) => void
  onDeleted: (id: number) => void
}

function ApplicationsTable({ applications, loading, onUpdated, onDeleted }: TableProps) {
  const [selection, setSelection] = useState<{ mode: RowAction; application: Application } | null>(
    null,
  )
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  // Recalculate the visible rows whenever the user types or selects a status.
  const query = search.trim().toLowerCase()
  const rows = applications.filter((app) => {
    const text = [app.company, app.position].join(' ').toLowerCase()
    return text.includes(query) && (!status || app.status === status)
  })

  return (
    <section className="panel" aria-labelledby="applications">
      <div className="tools">
        <h2 id="applications">
          Applications <small>{rows.length}</small>
        </h2>
        <label className="control search">
          <Search size={17} />
          <input
            type="search"
            placeholder="Search company or role"
            aria-label="Search company or role"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="control filter">
          <SlidersHorizontal size={16} />
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      <table aria-labelledby="applications">
        <thead>
          <tr>
            <th>Company</th>
            <th>Position</th>
            <th>Match score</th>
            <th>Status</th>
            <th className="action-cell">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((app) => (
            <tr key={app.id}>
              <td>
                <div className="company">
                  <CompanyMark company={app.company} />
                  {app.company}
                </div>
              </td>
              <td>
                {app.job_url ? (
                  <a href={app.job_url} target="_blank" rel="noopener noreferrer">
                    {app.position} ↗
                  </a>
                ) : (
                  app.position
                )}
                {app.deadline && (
                  <time dateTime={app.deadline}>
                    Due{' '}
                    {new Date(app.deadline + 'T00:00:00').toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </time>
                )}
              </td>
              <td>
                {app.match_score === null ? (
                  <Link className="unscored" to={`/matcher?id=${app.id}`}>
                    Match role
                  </Link>
                ) : (
                  <Link
                    className="score"
                    to={`/matcher?id=${app.id}`}
                    aria-label={`View ${app.company} match ${app.match_score}%`}
                  >
                    <span className="track" aria-hidden="true">
                      <span style={{ width: app.match_score + '%' }} />
                    </span>
                    {app.match_score}%
                  </Link>
                )}
              </td>
              <td>
                <span className="badge" data-status={app.status}>
                  {app.status}
                </span>
              </td>
              <td className="action-cell">
                <ApplicationActions
                  application={app}
                  disabled={loading}
                  onChoose={(mode, application) => setSelection({ mode, application })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {selection && (
        <ApplicationDialog
          mode={selection.mode}
          application={selection.application}
          onSaved={onUpdated}
          onDeleted={onDeleted}
          onClose={() => setSelection(null)}
        />
      )}
      {rows.length === 0 && (
        <div className="message">
          {applications.length === 0 ? (
            'No applications yet.'
          ) : (
            <>
              No matching applications.{' '}
              <button
                onClick={() => {
                  setSearch('')
                  setStatus('')
                }}
              >
                Clear filters
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}

function Dashboard({ listOnly = false }: { listOnly?: boolean }) {
  const [applications, setApplications] = useState<Application[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  const [tableKey, setTableKey] = useState(0)

  function handleSaved(saved: Application) {
    setApplications((previous) => [saved, ...previous])
    // A new table key clears old filters so the saved row is visible.
    setTableKey((key) => key + 1)
  }

  function handleUpdated(saved: Application) {
    setApplications((previous) => previous.map((app) => (app.id === saved.id ? saved : app)))
  }

  function handleDeleted(id: number) {
    setApplications((previous) => previous.filter((app) => app.id !== id))
  }

  // Run on first render and each time the refresh counter changes.
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal

    async function load() {
      try {
        const data = await getApplications(signal)
        if (!signal.aborted) setApplications(data)
      } catch (err) {
        if (!signal.aborted) {
          setError(err instanceof Error ? err.message : 'Unable to reach the server.')
        }
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }

    load()
    return () => controller.abort()
  }, [refresh])

  function reload() {
    setError('')
    setLoading(true)
    setRefresh((previous) => previous + 1)
  }

  return (
    <>
      <header>
        <div className="wrap bar">
          <span className="page-label">{listOnly ? 'Applications' : 'Dashboard'}</span>
          <div className="date">
            <CalendarDays size={17} />
            {new Date().toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </div>
          <button onClick={reload} disabled={loading}>
            <RefreshCw size={15} />
            {loading ? 'Loading…' : 'Refresh'}
          </button>
          <span className="avatar">{import.meta.env.VITE_INITIALS || 'IT'}</span>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <h1>
              {listOnly
                ? 'Applications'
                : import.meta.env.VITE_FIRST_NAME
                  ? `Welcome back, ${import.meta.env.VITE_FIRST_NAME}!`
                  : 'Dashboard'}
            </h1>
            <p>
              {listOnly
                ? 'Manage your saved roles and track each application.'
                : import.meta.env.MODE === 'demo'
                  ? 'Select a match score to explore skills and gaps.'
                  : 'Your internship search at a glance.'}
            </p>
          </div>
          <AddApplication disabled={loading || Boolean(error)} onSaved={handleSaved} />
        </div>
        {error ? (
          <div className="panel message" role="alert">
            Couldn’t load applications. {error} <button onClick={reload}>Retry</button>
          </div>
        ) : loading && applications.length === 0 ? (
          <div className="panel message" role="status">
            Loading applications…
          </div>
        ) : (
          <>
            {!listOnly && <Summary applications={applications} />}
            {!listOnly && <Reminders applications={applications} />}
            <ApplicationsTable
              key={tableKey}
              applications={applications}
              loading={loading}
              onUpdated={handleUpdated}
              onDeleted={handleDeleted}
            />
          </>
        )}
      </main>
    </>
  )
}

const Router = import.meta.env.MODE === 'demo' ? HashRouter : BrowserRouter

function App() {
  return (
    <Router>
      <div className="workspace">
        <aside className="sidebar">
          <div className="brand">
            <span>
              <Layers size={23} />
            </span>
            InternTrack <b>AI</b>
          </div>
          <nav aria-label="Workspace">
            <NavLink to="/" end>
              <LayoutDashboard />
              Dashboard
            </NavLink>
            <NavLink to="/applications">
              <BriefcaseBusiness />
              Applications
            </NavLink>
            <NavLink to="/resume">
              <FileText />
              My Résumé
            </NavLink>
            <NavLink to="/matcher">
              <Target />
              Job Matcher
            </NavLink>
            <NavLink to="/ranking">
              <ListOrdered />
              Rank jobs
            </NavLink>
            <NavLink to="/practice">
              <MessagesSquare />
              Interview prep
            </NavLink>
            <NavLink to="/analytics">
              <ChartNoAxesCombined />
              Analytics
            </NavLink>
          </nav>
        </aside>
        <div className="page">
          {import.meta.env.MODE === 'demo' && (
            <section className="demo-banner" aria-label="Interactive demo">
              <div>
                <strong>Interactive demo</strong>
                <span>Sample data · Changes stay in this tab until reload.</span>
              </div>
              <button onClick={() => {
                if (window.confirm('Discard all changes and restore the sample data?')) {
                  window.history.replaceState(null, '', import.meta.env.BASE_URL)
                  window.location.reload()
                }
              }}>Reset demo</button>
            </section>
          )}
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/applications" element={<Dashboard listOnly />} />
            <Route path="/resume" element={<ResumePage />} />
            <Route path="/matcher" element={<Matcher />} />
            <Route path="/ranking" element={<Ranking />} />
            <Route path="/practice" element={<Practice />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </div>
    </Router>
  )
}

export default App
