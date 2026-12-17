import catalog from './catalog.json'
import type { Match } from '../jobs'

const exact = new Set(['Go', 'JS', 'TS', 'REST', 'ML'])
const patterns = Object.entries(catalog).map(([group, entries]) => ({
  group,
  skills: entries.map(entry => ({
    name: entry.split('|')[0],
    aliases: entry.split('|').map(term => {
      const left = ['JS', 'TS'].includes(term) ? '(?<![\\w.])' : '(?<!\\w)'
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(left + escaped + '(?![\\w+#])', exact.has(term) ? '' : 'i')
    }),
  })),
}))

export function detect(input: string) {
  const text = input.normalize('NFKC').replace(/[‐‑]/g, '-').replace(/\s+/g, ' ')
  const groups: Record<string, string[]> = {}
  for (const {group, skills} of patterns) {
    const names = skills.filter(s => s.aliases.some(re => re.test(text))).map(s => s.name)
    if (group === 'Languages') {
      if (/(?<![\w-])C(?![\w+#]| Sharp)/.test(text)) names.push('C')
      if (/(?<!\w)R(?![\w&])/.test(text)) names.push('R')
    }
    if (names.length) groups[group] = names.sort()
  }
  return groups
}

export function coverage(known: Set<string>, text: string) {
  const required = Object.values(detect(text)).flat().sort()
  const matched = required.filter(skill => known.has(skill))
  const missing = required.filter(skill => !known.has(skill))
  const score = required.length ? Math.round(100 * matched.length / required.length) : null
  return { matched, missing, score }
}

// Fit one vocabulary per comparison set. Use log TF and smoothed IDF.
const stop = new Set('the and for are you our in to with of an as or on we is at it by from be this your will have that using'.split(' '))
function lexical(texts: string[]) {
  const frequency = new Map<string, number>()
  const counts = texts.map(text => {
    const terms = new Map<string, number>()
    for (const word of text.toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu) ?? []) {
      if (!stop.has(word)) terms.set(word, (terms.get(word) ?? 0) + 1)
    }
    for (const word of terms.keys()) frequency.set(word, (frequency.get(word) ?? 0) + 1)
    return terms
  })
  const vectors = counts.map(terms => {
    let norm = 0
    for (const [word, count] of terms) {
      const idf = 1 + Math.log((texts.length + 1) / (1 + frequency.get(word)!))
      const weight = (1 + Math.log(count)) * idf
      terms.set(word, weight)
      norm += weight ** 2
    }
    for (const [word, value] of terms) terms.set(word, value / Math.sqrt(norm))
    return terms
  })
  return vectors.slice(1).map(vector => {
    if (!frequency.size) return null
    let dot = 0
    for (const [key, weight] of vector) dot += weight * (vectors[0].get(key) ?? 0)
    return Number(dot.toFixed(4))
  })
}

export async function analyze(resume: string, jobs: string[], useModel: boolean): Promise<Match[]> {
  const known = new Set(Object.values(detect(resume)).flat())
  const texts = [resume, ...jobs]
  const words = lexical(texts)
  const meanings = useModel ? await (await import('./semantic')).compare(texts) : []
  return jobs.map((job, i) => {
    const { score, matched, missing } = coverage(known, job)
    const tfidf = words[i]
    const semantic = meanings[i] ?? null
    const weight = (score === null ? 0 : 6) + (semantic === null ? 0 : 3) + (tfidf === null ? 0 : 1)
    const total = 6 * (score ?? 0) + 300 * Math.max(0, semantic ?? 0) + 100 * (tfidf ?? 0)
    const suggestions = []
    if (matched.length) suggestions.push(`Describe a project where you used ${matched[0]}. Explain your contribution and give a result you can verify.`)
    if (missing.length) suggestions.push(`Check your experience with ${missing.slice(0, 3).join(', ')}. Give a concrete example only for tools you’ve used. Treat the rest as study topics.`)
    if (!matched.length && !missing.length) suggestions.push('No catalog skills recognized. Compare the responsibilities directly with your project descriptions.')
    return { score, matched, missing, suggestions, tfidf, semantic,
      hybrid: weight ? Number((total / weight).toFixed(1)) : null }
  })
}
