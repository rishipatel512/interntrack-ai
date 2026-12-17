// Keep the names here in sync with the JSON returned by FastAPI.
export type NewApplication = {
  company: string
  position: string
  status: string
  job_url: string | null
  deadline: string | null
  interview_date: string | null
  job_description: string
  relevance?: number | null
}

// Only the server assigns the ID and match score.
export type Application = NewApplication & {
  id: number
  match_score: number | null
}

function isApplication(item: unknown): item is Application {
  return (
    typeof item === 'object' &&
    item !== null &&
    'id' in item &&
    typeof item.id === 'number' &&
    'company' in item &&
    typeof item.company === 'string' &&
    'position' in item &&
    typeof item.position === 'string' &&
    'status' in item &&
    typeof item.status === 'string' &&
    'job_url' in item &&
    (item.job_url === null ||
      (typeof item.job_url === 'string' && /^https?:\/\//.test(item.job_url))) &&
    'deadline' in item &&
    (item.deadline === null || typeof item.deadline === 'string') &&
    'job_description' in item &&
    typeof item.job_description === 'string' &&
    'interview_date' in item &&
    (item.interview_date === null || typeof item.interview_date === 'string') &&
    'match_score' in item &&
    (item.match_score === null ||
      (typeof item.match_score === 'number' && item.match_score >= 0 && item.match_score <= 100))
  )
}

export async function getApplications(signal: AbortSignal): Promise<Application[]> {
  if (import.meta.env.MODE === 'demo') return (await import('./demo/session')).list()
  const response = await fetch('/api/applications', { signal })
  if (!response.ok) throw new Error('Check that FastAPI is running on port 8000.')

  // A TypeScript type alone cannot validate a response received over the network.
  const data: unknown = await response.json()
  if (!Array.isArray(data) || !data.every(isApplication)) {
    throw new Error('The response does not match the expected application fields.')
  }
  return data
}

export const statuses = [
  'Saved',
  'Applied',
  'Online Assessment',
  'Interview',
  'Offer',
  'Rejected',
  'Withdrawn',
]

export async function createApplication(input: NewApplication) {
  if (import.meta.env.MODE === 'demo') return (await import('./demo/session')).save(input)
  return saveApplication('/api/applications', 'POST', input)
}

export async function updateApplication(id: number, changes: Partial<NewApplication>) {
  if (import.meta.env.MODE === 'demo') return (await import('./demo/session')).save(changes, id)
  return saveApplication(`/api/applications/${id}`, 'PATCH', changes)
}

export async function deleteApplication(id: number) {
  if (import.meta.env.MODE === 'demo') return (await import('./demo/session')).remove(id)
  const response = await fetch(`/api/applications/${id}`, { method: 'DELETE' })
  if (response.status === 404) throw new Error('Application no longer exists. Close and refresh.')
  if (!response.ok) throw new Error('Could not delete. Check the connection and try again.')
  // HTTP 204 has no JSON body.
}

async function saveApplication(
  path: string,
  method: 'POST' | 'PATCH',
  input: Partial<NewApplication>,
): Promise<Application> {
  const response = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

  if (response.status === 404) throw new Error('Application no longer exists. Close and refresh.')
  if (response.status === 422) {
    const { detail } = await response.json()
    const field = detail?.[0]?.loc?.[1]
    if (field === 'job_url')
      throw new Error('Enter a valid link starting with https:// or http://.')
    if (field === 'deadline') throw new Error('Enter a valid deadline.')
    throw new Error('Check the company, position and status, then try again.')
  }
  if (!response.ok) throw new Error('Could not save. Check that FastAPI is running on port 8000.')

  const saved: unknown = await response.json()
  if (!isApplication(saved)) throw new Error('Unexpected response. Refresh before trying again.')
  return saved
}
