import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BriefcaseBusiness, Plus, Trash2, X } from 'lucide-react'
import {
  createApplication,
  deleteApplication,
  statuses,
  updateApplication,
  type Application,
} from './applications'
import type { RowAction } from './ApplicationActions'
import { Link } from 'react-router-dom'
import { CompanyMark } from './Artwork'

type AddProps = {
  disabled: boolean
  onSaved: (application: Application) => void
}

export function AddApplication({ disabled, onSaved }: AddProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        className="primary add"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Plus size={18} />
        Add Application
      </button>
      {open && <ApplicationDialog mode="add" onSaved={onSaved} onClose={() => setOpen(false)} />}
    </>
  )
}

function StatusField({ value }: { value: string }) {
  return (
    <label>
      Status
      <select name="status" defaultValue={value}>
        {statuses.map((status) => (
          <option key={status}>{status}</option>
        ))}
      </select>
    </label>
  )
}

// Create and edit share the same controls. defaultValue pre-fills existing records.
function ApplicationFields({ application }: { application?: Application }) {
  return (
    <>
      <label>
        Company
        <input
          name="company"
          defaultValue={application?.company}
          placeholder="e.g. Stripe"
          required
          maxLength={100}
        />
      </label>
      <label>
        Position
        <input
          name="position"
          defaultValue={application?.position}
          placeholder="e.g. Software Engineering Intern"
          required
          maxLength={150}
        />
      </label>
      <label>
        Job URL <span>(optional)</span>
        <input
          name="job_url"
          type="url"
          defaultValue={application?.job_url ?? ''}
          placeholder="https://…"
          maxLength={2083}
        />
      </label>
      <div className="form-pair">
        <StatusField value={application?.status ?? 'Saved'} />
        <label>
          Deadline <span>(optional)</span>
          <input
            name="deadline"
            type="date"
            defaultValue={application?.deadline ?? ''}
            max="9999-12-31"
          />
        </label>
      </div>
      <label>
        Interview date <span>(optional)</span>
        <input
          name="interview_date"
          type="date"
          defaultValue={application?.interview_date ?? ''}
          max="9999-12-31"
        />
      </label>
      <label>
        Job description <span>(optional)</span>
        <textarea
          name="job_description"
          defaultValue={application?.job_description}
          maxLength={30000}
          placeholder="Paste the posting to calculate skill coverage"
          rows={5}
        />
      </label>
    </>
  )
}

function Details({ application }: { application: Application }) {
  const { status, match_score, deadline, job_url } = application
  return (
    <dl className="details">
      <dt>Status</dt>
      <dd>
        <span className="badge" data-status={status}>
          {status}
        </span>
      </dd>
      <dt>Match score</dt>
      <dd>{match_score === null ? 'Unscored' : match_score + '%'}</dd>
      <dt>Deadline</dt>
      <dd>
        {deadline
          ? new Date(deadline + 'T00:00:00').toLocaleDateString('en-US', { dateStyle: 'long' })
          : 'No deadline'}
      </dd>
      <dt>Interview</dt>
      <dd>{application.interview_date ?? 'Unscheduled'}</dd>
      <dt>Match details</dt>
      <dd>
        <Link to={`/matcher?id=${application.id}`}>Open Job Matcher</Link>
      </dd>
      <dt>Job URL</dt>
      <dd>
        {job_url ? (
          <a href={job_url} target="_blank" rel="noopener noreferrer">
            {job_url}
          </a>
        ) : (
          'No link saved'
        )}
      </dd>
    </dl>
  )
}

type DialogProps = {
  onClose: () => void
  onSaved: (saved: Application) => void
} & (
  | { mode: 'add'; application?: undefined }
  | { mode: RowAction; application: Application; onDeleted: (id: number) => void }
)

const titles = {
  add: 'Add Application',
  view: 'Application details',
  edit: 'Edit application',
  status: 'Change status',
  delete: 'Delete application?',
}
const labels = {
  add: 'Save Application',
  edit: 'Save changes',
  status: 'Save status',
  delete: 'Delete application',
}

export function ApplicationDialog(props: DialogProps) {
  const { mode, application, onClose, onSaved } = props
  const dialog = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || mode === 'view') return
    const fields = new FormData(event.currentTarget)
    const text = (name: string) => String(fields.get(name) ?? '').trim()
    setSaving(true)
    setError('')
    try {
      if (props.mode === 'delete') {
        await deleteApplication(props.application.id)
        props.onDeleted(props.application.id)
      } else if (mode === 'status') {
        onSaved(await updateApplication(application.id, { status: text('status') }))
      } else {
        const input = {
          company: text('company'),
          position: text('position'),
          status: text('status'),
          job_url: text('job_url') || null,
          deadline: text('deadline') || null,
          interview_date: text('interview_date') || null,
          job_description: text('job_description'),
        }
        if (!input.company || !input.position)
          throw new Error('Enter both a company and a position.')
        const saved = application
          ? await updateApplication(application.id, input)
          : await createApplication(input)
        onSaved(saved)
      }
      dialog.current?.close()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete this action.')
      setSaving(false)
    }
  }

  function close() {
    dialog.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!saving) close()
      }}
    >
      <form onSubmit={handleSubmit}>
        <div className="form-title">
          {mode === 'delete' ? (
            <span className="warning">
              <Trash2 size={21} />
            </span>
          ) : (
            <span>
              <BriefcaseBusiness size={21} />
            </span>
          )}
          <h2 id="dialog-title">{titles[mode]}</h2>
          <button type="button" aria-label="Close" disabled={saving} onClick={close}>
            <X size={19} />
          </button>
        </div>
        {application && mode !== 'edit' && (
          <div className="role-summary">
            <CompanyMark company={application.company} />
            <div>
              <strong>{application.company}</strong>
              <p>{application.position}</p>
            </div>
          </div>
        )}
        {mode === 'view' && <Details application={application} />}
        {mode === 'delete' && (
          <p className="delete-note">
            This permanently removes the application from your tracker. You can’t undo this.
          </p>
        )}
        {mode !== 'view' && mode !== 'delete' && (
          <fieldset disabled={saving}>
            {mode === 'status' ? (
              <StatusField value={application.status} />
            ) : (
              <ApplicationFields application={application} />
            )}
          </fieldset>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" disabled={saving} onClick={close}>
            {mode === 'view' ? 'Done' : 'Cancel'}
          </button>
          {mode !== 'view' && (
            <button
              type="submit"
              className={mode === 'delete' ? 'danger' : 'primary'}
              disabled={saving}
            >
              {saving ? (mode === 'delete' ? 'Deleting…' : 'Saving…') : labels[mode]}
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
