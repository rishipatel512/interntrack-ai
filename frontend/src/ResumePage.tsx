import { useEffect, useRef, useState } from 'react'
import {
  Check,
  CloudUpload,
  CodeXml,
  Copy,
  FileText,
  LockKeyhole,
  Trash2,
  Upload,
} from 'lucide-react'
import { loadResume, removeResume, uploadResume, type Resume } from './resume'

function DocumentArt() {
  return (
    <svg className="paper-art" viewBox="0 0 180 116" fill="none" aria-hidden="true">
      <ellipse cx="89" cy="102" rx="62" ry="7" fill="#e5ecff" />
      <path
        d="M25 42h12m-6-6v12m118-22h9m-4.5-4.5v9"
        stroke="#84a5ff"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <g transform="rotate(-13 80 58)">
        <rect
          x="48"
          y="18"
          width="63"
          height="80"
          rx="7"
          fill="#ccdcff"
          stroke="#81a6ff"
          strokeWidth="2"
        />
      </g>
      <g transform="rotate(8 96 55)">
        <path
          d="M66 20q0-8 8-8h41l16 16v60q0 8-8 8H74q-8 0-8-8Z"
          fill="white"
          stroke="#527cf5"
          strokeWidth="2.4"
        />
        <path d="M115 13v11q0 5 5 5h10" fill="#dce7ff" stroke="#527cf5" strokeWidth="2" />
        <circle cx="84" cy="32" r="6" fill="#86a9ff" />
        <path d="M75 46q1-9 9-9t9 9Z" fill="#86a9ff" />
        <path
          d="M100 36h14m-14 7h9M77 56h42M77 65h39M77 74h24"
          stroke="#aac2fc"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
      </g>
      <circle cx="126" cy="80" r="22" fill="#345fe7" stroke="white" strokeWidth="3" />
      <path
        d="M126 90V71m-8 8 8-8 8 8"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Results({ resume }: { resume: Resume }) {
  const [copyLabel, setCopyLabel] = useState('Copy text')
  const groups = Object.entries(resume.skills)
  const count = Object.values(resume.skills).flat().length

  async function copyText() {
    try {
      await navigator.clipboard.writeText(resume.text)
      setCopyLabel('Copied')
    } catch {
      setCopyLabel('Select text to copy')
    }
  }

  return (
    <div className="resume-results">
      <section className="panel">
        <div className="result-title">
          <CodeXml size={20} />
          <h2>
            Technical skills <small>{count}</small>
          </h2>
        </div>
        <div className="skill-list">
          {groups.map(([category, skills]) => (
            <div key={category}>
              <h3>{category}</h3>
              <div className="chips">
                {skills.map((skill) => (
                  <span key={skill}>{skill}</span>
                ))}
              </div>
            </div>
          ))}
          <p>
            {count
              ? 'Matched by name or common alias. Check the text for missing skills.'
              : 'No known skill names found. Check the extracted text or include specific tools and languages.'}
          </p>
        </div>
      </section>
      <section className="panel">
        <div className="result-title">
          <FileText size={19} />
          <h2>Extracted text</h2>
          <button onClick={copyText}>
            {copyLabel === 'Copied' ? <Check size={15} /> : <Copy size={15} />}
            {copyLabel}
          </button>
        </div>
        <pre tabIndex={0} aria-label="Extracted résumé text">
          {resume.text}
        </pre>
      </section>
    </div>
  )
}

export function ResumePage() {
  const input = useRef<HTMLInputElement>(null)
  const [resume, setResume] = useState<Resume | null>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState('Loading résumé…')
  const [error, setError] = useState('')
  const [failedLoad, setFailedLoad] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    loadResume(signal)
      .then((saved) => {
        if (!signal.aborted) setResume(saved)
      })
      .catch(() => {
        if (!signal.aborted) setFailedLoad(true)
      })
      .finally(() => {
        if (!signal.aborted) setBusy('')
      })
    return () => controller.abort()
  }, [])

  async function selectFile(files: FileList | null) {
    if (busy || !files?.length) return
    const file = files[0]
    if (files.length !== 1 || !/\.(pdf|docx)$/i.test(file.name)) {
      setError('Choose one PDF or DOCX file.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Choose a file up to 5 MB.')
      return
    }
    if (resume && !window.confirm(`Replace ${resume.filename} with ${file.name}?`)) return
    setBusy('Reading your résumé…')
    setError('')
    try {
      setResume(await uploadResume(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read your file.')
    } finally {
      setBusy('')
    }
  }

  async function remove() {
    if (
      !resume ||
      !window.confirm(
        `Remove the saved text and skills for ${resume.filename}? This won’t change your original file.`,
      )
    )
      return
    setBusy('Removing résumé…')
    setError('')
    try {
      await removeResume()
      setResume(null)
    } catch {
      setError('Could not remove this résumé. Try again.')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <header>
        <div className="wrap bar">
          <span className="page-label">My Résumé</span>
          <span className="local">
            <LockKeyhole size={15} />
            Local processing
          </span>
          <span className="avatar">{import.meta.env.VITE_INITIALS || 'IT'}</span>
        </div>
      </header>
      <main className="wrap resume">
        <div className="intro">
          <div>
            <h1>My Résumé</h1>
            <p>Review the text and technical skills found in your résumé.</p>
          </div>
        </div>
        {failedLoad ? (
          <div className="panel message" role="alert">
            Couldn’t load your résumé. Check that FastAPI is running.
            <button onClick={() => window.location.reload()}>Retry</button>
          </div>
        ) : (
          <>
            <input
              hidden
              type="file"
              aria-label="Résumé file"
              accept=".pdf,.docx"
              ref={input}
              onChange={(event) => {
                void selectFile(event.target.files)
                event.target.value = ''
              }}
            />
            {error && (
              <div className="upload-error" role="alert">
                {error}
              </div>
            )}
            {busy && (
              <div className="panel message" role="status">
                {busy}
              </div>
            )}
            {!busy && (
              <section
                className={'panel upload-panel' + (dragging ? ' dragging' : '')}
                onDragOver={(event) => {
                  event.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null))
                    setDragging(false)
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragging(false)
                  void selectFile(event.dataTransfer.files)
                }}
              >
                {resume ? (
                  <div className="saved-file">
                    <span className="file-icon">
                      <FileText size={24} />
                    </span>
                    <div className="file-info">
                      <strong>{resume.filename}</strong>
                      <p>
                        <Check size={15} />
                        {import.meta.env.MODE === 'demo' ? 'In this tab' : 'Saved locally'} · {resume.text.split(/\s+/).length} words
                      </p>
                    </div>
                    <button onClick={() => input.current?.click()}>
                      <Upload size={16} />
                      Replace
                    </button>
                    <button className="remove-file" onClick={remove}>
                      <Trash2 size={16} />
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="drop-area">
                    <DocumentArt />
                    <h2>{dragging ? 'Drop your file here' : 'Drop your résumé here'}</h2>
                    <p>PDF or DOCX · Up to 5 MB</p>
                    <button className="primary" onClick={() => input.current?.click()}>
                      <CloudUpload size={18} />
                      Browse files
                    </button>
                  </div>
                )}
              </section>
            )}
            <p className="privacy">
              <LockKeyhole size={15} />
              {import.meta.env.MODE === 'demo'
                ? 'Files are read in this tab only. Use a sample document without personal details.'
                : 'Only the filename, extracted text and skills are saved in your tracker.'}
            </p>
            {resume ? (
              <Results key={resume.filename + resume.text.length} resume={resume} />
            ) : (
              !busy && (
                <div className="resume-tips">
                  <section className="panel">
                    <FileText />
                    <h2>Text extraction</h2>
                    <p>
                      Use a document with selectable text. Scanned images need OCR before upload.
                    </p>
                  </section>
                  <section className="panel">
                    <CodeXml />
                    <h2>Skill detection</h2>
                    <p>
                      Find languages, frameworks and tools by name. Common aliases like K8s and
                      Kubernetes count once.
                    </p>
                  </section>
                </div>
              )
            )}
          </>
        )}
      </main>
    </>
  )
}
