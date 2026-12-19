import { createHash } from 'node:crypto'
import JSZip from 'jszip'
import { extractActiveDescription } from '../../scraper-support/utils/activeNativeHtml.js'

const hash = value => createHash('sha256').update(value).digest('hex')
const need = (ok, message) => { if (!ok) throw Object.assign(Error('Britannia current inventory: ' + message), { code: 'BRITANNIA_CURRENT_CONTRACT', abortRetries: true }) }

// These two source-owned packages contain only a reviewed document wrapper and
// one HTML altChunk. Whole original bytes are checked before this function;
// every package part and both complete outputs are independently checked here.
// Content-Location is retained metadata and is never resolved or requested.
export async function readCurrentAltChunk(bytes, declared, signal) {
  signal.throwIfAborted()
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true })
  const names = Object.keys(zip.files).sort()
  need(JSON.stringify(names) === JSON.stringify(declared.parts.map(part => part.name).sort()), 'description document package parts changed')
  let mht
  for (const part of declared.parts) {
    signal.throwIfAborted()
    const body = await zip.files[part.name].async('nodebuffer')
    need(body.length === part.bytes && hash(body) === part.sha256, 'description document package entity changed')
    if (part.name === 'word/afchunk.mht') mht = body.toString('utf8')
  }
  const marker = 'Content-Location: file:///C:/fake/document.html\n\n'
  const sections = mht?.split(marker)
  need(sections?.length === 2, 'description document HTML part missing or ambiguous')
  const payload = sections[1].split('\n------=mhtDocumentPart--')
  need(payload.length === 2 && payload[1] === '\n', 'description document HTML part termination changed')
  const html = payload[0]
  // The reviewed payloads use literal UTF-8 without quoted-printable escapes.
  need(!/=(?:[a-f\d]{2}|\r?\n)/i.test(html) && hash(html) === declared.htmlSHA256, 'description document HTML entity changed')
  const text = extractActiveDescription(html)
  need(hash(text) === declared.textSHA256, 'description document full text changed or incomplete')
  signal.throwIfAborted()
  return { text, html, parser: { name: 'JSZip', mode: 'reviewed-ooxml-altchunk-html' }, parts: declared.parts, messages: [], externalFileAccess: false, localModelsUsed: false, ocrUsed: false }
}
