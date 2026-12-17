import type { Application, NewApplication } from '../applications'
import type { Resume } from '../resume'
import { analyze, coverage, detect } from './matching'

const sample = 'Sample candidate. Built a Python and FastAPI service with PostgreSQL and Docker. Developed a React dashboard with TypeScript and Git.'
const profile = sample + ' Analyzed SQL queries with Pandas, tested endpoints with pytest and automated builds with GitHub Actions.'

// This module lives only in the current document. Reloading creates a clean demo.
export let resume: Resume | null = { filename: 'Sample résumé', text: profile, skills: detect(profile) }
const jobs: Application[] = []
let nextId = 1

export function list() {
  return [...jobs]
}

export function save(input: Partial<NewApplication>, id?: number) {
  const index = jobs.findIndex(item => item.id === id)
  if (id !== undefined && index < 0) throw new Error('Application no longer exists.')
  const item = { ...jobs[index], ...input }
  if (!item.company?.trim() || !item.position?.trim()) throw new Error('Enter a company and position.')
  if (item.job_url && (!/^https?:\/\//i.test(item.job_url) || !URL.canParse(item.job_url))) {
    throw new Error('Use a valid HTTP or HTTPS job link.')
  }
  const known = new Set(Object.values(resume?.skills ?? {}).flat())
  const match_score = resume ? coverage(known, item.job_description).score : null
  const saved = { ...item, id: id ?? nextId++, match_score }
  if (index < 0) jobs.unshift(saved)
  else jobs[index] = saved
  return saved
}

export function remove(id: number) {
  const index = jobs.findIndex(item => item.id === id)
  if (index >= 0) jobs.splice(index, 1)
}

export function replace(file: File | null, text = '') {
  resume = file && { filename: file.name, text, skills: detect(text) }
  for (const job of jobs) save({}, job.id)
  return resume
}

export async function match(description: string, demo: boolean, useModel: boolean) {
  const text = demo ? sample : resume?.text
  if (!text) throw new Error('Choose a résumé first or try the sample.')
  const [report] = await analyze(text, [description], useModel)
  return { ...report, demo_resume: demo ? sample : null }
}

export async function rank(useModel: boolean) {
  if (!resume) return { has_resume: false, results: [] }
  const roles = jobs.filter(job => job.job_description.trim())
  const reports = await analyze(resume.text, roles.map(job => job.job_description), useModel)
  return { has_resume: true, results: reports.map((report, i) => ({ ...report, id: roles[i].id })) }
}

const examples = [
  ['Google', 'Frontend Intern', 'Applied', 'Build accessible interfaces using TypeScript, React, HTML and CSS. Test with Playwright and collaborate using Git.'],
  ['Microsoft', 'Cloud Engineering Intern', 'Saved', 'Deploy Python services on Azure. Use Docker, GitHub Actions and Kubernetes to automate releases. Write tests with pytest.'],
  ['NVIDIA', 'Machine Learning Intern', 'Applied', 'Train computer vision models with PyTorch, Python and NumPy. Analyze results with Pandas and SQL. Experience with C++ is helpful.'],
  ['Amazon', 'Software Development Intern', 'Interview', 'Build Python and FastAPI services with PostgreSQL. Package services using Docker, deploy to AWS and monitor endpoints with pytest.'],
]
for (const [company, position, status, job_description] of examples) {
  save({ company, position, status, job_description, job_url: null, deadline: null, interview_date: null })
}
