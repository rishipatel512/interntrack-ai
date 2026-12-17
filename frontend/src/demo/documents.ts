async function pdf(bytes: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
  const task = pdfjs.getDocument({ data: bytes, useWasm: false, disableFontFace: true, useSystemFonts: true })
  try {
    const doc = await task.promise
    if (doc.numPages > 20) throw new RangeError('Choose a PDF with up to 20 pages.')
    const pages = []
    for (let page = 1; page <= doc.numPages; page++) {
      const content = await (await doc.getPage(page)).getTextContent()
      pages.push(content.items.map(item => 'str' in item ? item.str : '').join(' '))
    }
    return pages.join('\n')
  } finally {
    await task.destroy()
  }
}

async function docx(bytes: Uint8Array) {
  const { unzipSync, strFromU8 } = await import('fflate')
  const part = 'word/document.xml'
  const xml = unzipSync(bytes, {
    filter: file => file.name === part && file.originalSize <= 8 * 1024 * 1024,
  })[part]
  if (!xml) throw new Error()
  const source = strFromU8(xml)
  if (/<!DOCTYPE/i.test(source)) throw new Error()
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  return Array.from(doc.getElementsByTagNameNS('*', 'p'), p => p.textContent).join('\n')
}

export async function read(file: File, job = false) {
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a file up to 5 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const ext = file.name.split('.').pop()?.toLowerCase()
  let text: string
  try {
    if (ext === 'txt' && job) text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    else if (ext === 'pdf') text = await pdf(bytes)
    else if (ext === 'docx') text = await docx(bytes)
    else throw new Error()
  } catch (err) {
    if (err instanceof RangeError && err.message.includes('20 pages')) throw err
    throw new Error('Could not read this file. Try an unlocked, text-based document.', { cause: err })
  }
  text = text.trim()
  if (!text || text.includes('\0')) throw new Error('No readable text found. Scanned pages need OCR first.')
  if (text.length > (job ? 30000 : 100000)) throw new Error('The extracted text is too long. Choose a shorter file.')
  return text
}
