import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileUp, ScanSearch, CheckCircle2, CircleDashed, Sparkles } from 'lucide-react'
import { createApplication, updateApplication, type Application } from './applications'
import { importJob, matchJob, requestCoaching, useJobs, type Match } from './jobs'

const example =
  'We are looking for a backend intern to build Python services using FastAPI. Design PostgreSQL tables, deploy with Docker and AWS, and monitor workloads in Kubernetes.'

function Report({ data }: { data: Match }) {
  const [coach, setCoach] = useState('')
  const report = useRef<HTMLElement>(null)
  useEffect(() => {
    if (window.matchMedia('(max-width: 1000px)').matches) {
      report.current?.scrollIntoView({ block: 'start' })
    }
  }, [data])
  async function getAdvice() {
    if (
      !window.confirm(
        'Send the displayed matched and missing skill names to OpenAI? This uses your paid API account.',
      )
    )
      return
    setCoach('Requesting…')
    try {
      setCoach((await requestCoaching(data)).text)
    } catch {
      setCoach('Online coaching unavailable. Your local analysis is still available.')
    }
  }
  const total = data.matched.length + data.missing.length
  return (
    <section ref={report} className="panel report" aria-live="polite">
      <div className="report-head">
        <div
          className="ring"
          style={{ background: `conic-gradient(#3865ed ${data.score ?? 0}%, #e9efff 0)` }}
        >
          <b>{data.score === null ? '—' : data.score + '%'}</b>
        </div>
        <div>
          <h2>{data.demo_resume ? 'Sample match' : 'Skill match'}</h2>
          <p>
            {total
              ? `${data.matched.length} of ${total} job skills found`
              : 'No catalog skills detected in this job.'}
          </p>
        </div>
      </div>
      {data.demo_resume && (
        <p className="notice">{data.demo_resume} This example is never saved.</p>
      )}
      {total > 0 && (
        <>
          <h3>
            <CheckCircle2 size={17} />
            Matched skills ({data.matched.length})
          </h3>
          <div className="chips hits">
            {data.matched.map((skill) => (
              <span key={skill}>{skill}</span>
            ))}
            {!data.matched.length && 'No skill names in common.'}
          </div>
          <h3>
            <CircleDashed size={17} />
            Missing skills ({data.missing.length})
          </h3>
          <div className="chips gaps">
            {data.missing.map((skill) => (
              <span key={skill}>{skill}</span>
            ))}
            {!data.missing.length && 'All recognized skills appear on the résumé.'}
          </div>
        </>
      )}
      <h3>Résumé suggestions</h3>
      {data.suggestions.map((tip) => (
        <p key={tip}>{tip}</p>
      ))}
      {data.coaching && total > 0 && (
        <>
          <button className="coach" disabled={coach === 'Requesting…'} onClick={getAdvice}>
            OpenAI coaching · paid
          </button>
          {coach && (
            <p className="advice" role="status">
              {coach}
            </p>
          )}
        </>
      )}
      <details>
        <summary>How the scores work</summary>
        <p>
          Skill match counts distinct recognized skills anywhere in the posting, including
          preferences. Missing means the name was absent from the résumé. This is not a hiring
          prediction.
        </p>
        <p>
          TF-IDF cosine {data.tfidf?.toFixed(3) ?? 'unavailable'} · {import.meta.env.MODE === 'demo'
            ? <Link to="/ranking">Run MiniLM in Rank jobs</Link>
            : 'MiniLM cosine ' + (data.semantic?.toFixed(3) ?? 'unavailable')}
        </p>
        <p>
          TF-IDF measures shared wording. MiniLM compares meaning. Compare all saved descriptions in
          Rank jobs.
        </p>
      </details>
    </section>
  )
}

export function Matcher() {
  const { jobs, setJobs, status } = useJobs()
  const [params, setParams] = useSearchParams()
  const selected = jobs.find((job) => String(job.id) === params.get('id'))
  if (status) return <main className="wrap">{status}</main>
  return (
    <main className="wrap feature">
      <div className="intro">
        <div>
          <h1>Job Matcher</h1>
          <p>
            Compare a posting with <Link to="/resume">your résumé</Link> and see which skills
            overlap.
          </p>
        </div>
        <Link className="text-link" to="/ranking">
          Rank saved jobs →
        </Link>
      </div>
      <label className="pick">
        Application
        <select
          value={selected?.id ?? ''}
          onChange={(e) => setParams(e.target.value ? { id: e.target.value } : {})}
        >
          <option value="">New application</option>
          {jobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.company} · {job.position}
            </option>
          ))}
        </select>
      </label>
      <JobForm
        key={selected?.id ?? 'new'}
        job={selected}
        onSave={(saved) => {
          setJobs((previous) =>
            selected
              ? previous.map((item) => (item.id === saved.id ? saved : item))
              : [saved, ...previous],
          )
          setParams({ id: String(saved.id), saved: '1' }, { replace: true })
        }}
      />
    </main>
  )
}

function JobForm({ job, onSave }: { job?: Application; onSave: (app: Application) => void }) {
  const [description, setDescription] = useState(job?.job_description ?? '')
  const [result, setResult] = useState<Match | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [params, setParams] = useSearchParams()
  const picker = useRef<HTMLInputElement>(null)
  const initial = job?.job_description

  useEffect(() => {
    if (!initial || initial !== description) return
    let active = true
    matchJob(initial)
      .then((report) => {
        if (active) setResult(report)
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
    return () => {
      active = false
    }
  }, [initial, description])

  function change(text: string) {
    setDescription(text)
    setResult(null)
    setError('')
    if (params.has('saved')) setParams({ id: String(job?.id) }, { replace: true })
  }

  async function run(label: string, task: () => Promise<void>) {
    setBusy(label)
    setError('')
    try {
      await task()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete the request.')
    } finally {
      setBusy('')
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const read = (name: string) => String(fields.get(name) ?? '').trim()
    const values = {
      company: read('company'),
      position: read('position'),
      job_url: read('job_url') || null,
      deadline: read('deadline') || null,
      job_description: description.trim(),
    }
    void run('Saving…', async () => {
      const saved = job
        ? await updateApplication(job.id, values)
        : await createApplication({ ...values, status: 'Saved', interview_date: null })
      onSave(saved)
    })
  }

  return (
    <div className="match-grid">
      <form
        className="panel"
        onSubmit={save}
        onInput={(event) => {
          if (params.has('saved') && event.target instanceof HTMLInputElement)
            setParams({ id: String(job?.id) }, { replace: true })
        }}
      >
        <fieldset disabled={!!busy}>
          <div className="button-line">
            <h2>Job description</h2>
            <input
              type="file"
              hidden
              accept=".txt,.pdf,.docx"
              ref={picker}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                void run('Importing…', async () => {
                  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a file up to 5 MB.')
                  change((await importJob(file)).job_description)
                })
              }}
            />
            <button type="button" onClick={() => picker.current?.click()}>
              <FileUp size={16} />
              Import file
            </button>
          </div>
          <textarea
            aria-label="Job description"
            rows={9}
            value={description}
            required
            maxLength={30000}
            placeholder="Paste responsibilities, requirements and preferred skills here, or import a TXT, PDF or DOCX file."
            onChange={(event) => change(event.target.value)}
          />
          <div className="button-line">
            <button
              type="button"
              className="primary"
              disabled={!description.trim()}
              onClick={() =>
                run('Analyzing…', async () => {
                  setResult(await matchJob(description))
                })
              }
            >
              <ScanSearch size={17} />
              Analyze match
            </button>
            {!job && (
              <button
                type="button"
                onClick={() =>
                  run('Analyzing…', async () => {
                    setResult(await matchJob(example, true))
                  })
                }
              >
                <Sparkles size={15} />
                Try sample
              </button>
            )}
          </div>
          {busy && <span role="status">{busy}</span>}
          {error && (
            <div className="upload-error" role="alert">
              {error} <Link to="/resume">My Résumé</Link>
            </div>
          )}
          <div className="form-pair">
            <label>
              Company
              <input name="company" required maxLength={100} defaultValue={job?.company} />
            </label>
            <label>
              Position
              <input name="position" required maxLength={150} defaultValue={job?.position} />
            </label>
          </div>
          <div className="form-pair">
            <label>
              Job URL <span>(optional)</span>
              <input name="job_url" type="url" defaultValue={job?.job_url ?? ''} />
            </label>
            <label>
              Deadline <span>(optional)</span>
              <input
                name="deadline"
                type="date"
                max="9999-12-31"
                defaultValue={job?.deadline ?? ''}
              />
            </label>
          </div>
          <button className="primary save-job" disabled={!description.trim()}>
            {job ? 'Save changes' : 'Save to applications'}
          </button>
          {params.has('saved') && (
            <p className="success" role="status">
              Saved. <Link to="/applications">View applications</Link>
            </p>
          )}
        </fieldset>
      </form>
      <div>
        {result?.demo_resume && <p className="sample-copy">Sample posting · {example}</p>}
        {result ? (
          <Report key={JSON.stringify(result)} data={result} />
        ) : (
          <section className="panel empty-match">
            <ScanSearch size={42} />
            <h2>Match breakdown</h2>
            <p>
              Analyze a description to see your score, matched skills and gaps. You can also save a
              job before uploading a résumé.
            </p>
          </section>
        )}
      </div>
    </div>
  )
}
