export type Resume = {
  filename: string
  text: string
  skills: Record<string, string[]>
}

async function request(options: RequestInit): Promise<Response> {
  const response = await fetch('/api/resume', options)
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(typeof error?.detail === 'string'
      ? error.detail : 'Could not access your résumé. Check that FastAPI is running.')
  }
  return response
}

export async function loadResume(signal: AbortSignal): Promise<Resume | null> {
  return (await request({ signal, cache: 'no-store' })).json()
}

export async function uploadResume(file: File): Promise<Resume> {
  const body = new FormData()
  body.append('file', file)
  // The browser generates the multipart boundary and Content-Type together.
  return (await request({ method: 'POST', body })).json()
}

export async function removeResume() {
  await request({ method: 'DELETE' })
}
