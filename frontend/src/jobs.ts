import { useEffect, useState } from 'react'
import { getApplications, type Application } from './applications'

export type Match = {
  score: number | null
  matched: string[]
  missing: string[]
  semantic: number | null
  tfidf: number | null
  hybrid: number | null
  suggestions: string[]
  coaching?: boolean
  demo_resume?: string | null
}

export type RankingData = { has_resume: boolean; results: (Match & { id: number })[] }

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/' + url, options)
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    throw new Error(
      typeof data?.detail === 'string'
        ? data.detail
        : 'Request failed. Check the inputs and FastAPI connection.',
    )
  }
  return data
}

export async function importJob(file: File) {
  if (import.meta.env.MODE === 'demo') {
    return { job_description: await (await import('./demo/documents')).read(file, true) }
  }
  const body = new FormData()
  body.append('file', file)
  return request<{ job_description: string }>('jobs/import', { method: 'POST', body })
}

export async function matchJob(description: string, demo = false) {
  if (import.meta.env.MODE === 'demo') return (await import('./demo/session')).match(description, demo, false)
  return request<Match>('match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ job_description: description, demo }),
  })
}

async function getRanking(signal: AbortSignal, model: boolean): Promise<RankingData> {
  if (import.meta.env.MODE === 'demo') return (await import('./demo/session')).rank(model)
  return request<RankingData>('ranking', { signal })
}

export function useJobs(rank = false, model = false) {
  const [jobs, setJobs] = useState<Application[]>([])
  const [ranking, setRanking] = useState<RankingData | null>(null)
  const [status, setStatus] = useState('Loading…')
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    Promise.all([
      getApplications(signal),
      rank ? getRanking(signal, model) : null,
    ])
      .then(([items, data]) => {
        if (signal.aborted) return
        setJobs(items)
        setRanking(data)
        setStatus('')
      })
      .catch((err) => {
        if (!signal.aborted) setStatus(err.message)
      })
    return () => controller.abort()
  }, [rank, model])
  return { jobs, setJobs, ranking, status }
}

export async function requestCoaching({ matched, missing }: Match) {
  if (import.meta.env.MODE === 'demo') throw new Error('Online coaching is disabled.')
  return request<{ text: string }>('coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ matched, missing, consent: true }),
  })
}
