import { Readable } from 'node:stream'
import JSZip from 'jszip'
import { DOMParser } from '@xmldom/xmldom'
import { requireNative } from '../../scraper-support/shared/nativeJobPosting.js'

const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const DOCUMENT_LIMIT = 256 * 1024

export async function readNativeDocx(bytes, { signal } = {}) {
  signal?.throwIfAborted()
  requireNative(bytes instanceof Uint8Array && bytes.length <= 2 * 1024 * 1024, 'DOCX notice exceeds the public document limit')
  const archive = await JSZip.loadAsync(bytes)
  const document = archive.file('word/document.xml')
  requireNative(document && archive.file('[Content_Types].xml'), 'Missing DOCX notice document')

  const stream = Readable.wrap(document.nodeStream('nodebuffer'))
  const abort = () => stream.destroy(signal.reason)
  signal?.addEventListener('abort', abort, { once: true })
  const chunks = []
  let size = 0
  try {
    signal?.throwIfAborted()
    for await (const chunk of stream) {
      size += chunk.length
      requireNative(size <= DOCUMENT_LIMIT, 'DOCX notice text exceeds the public document limit')
      chunks.push(chunk)
    }
  } finally {
    signal?.removeEventListener('abort', abort)
    stream.destroy()
  }
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size))
  requireNative(!/<!DOCTYPE|<!ENTITY/i.test(xml), 'Unsupported DOCX notice declarations')
  const errorHandler = () => { throw Error('Malformed DOCX notice XML') }
  const root = new DOMParser({ errorHandler }).parseFromString(xml, 'application/xml').documentElement
  requireNative(root?.namespaceURI === WORD && root.localName === 'document'
    && root.getElementsByTagNameNS(WORD, 'body').length === 1, 'Unexpected DOCX notice document')
  const body = root.getElementsByTagNameNS(WORD, 'body')[0]
  const paragraphs = Array.from(body.getElementsByTagNameNS(WORD, 'p'))
    .map(node => Array.from(node.getElementsByTagNameNS(WORD, 't')).map(run => run.textContent).join('').trim())
    .filter(Boolean)
  requireNative(paragraphs.length > 0 && paragraphs.length <= 600, 'DOCX notice paragraph count is invalid')
  return paragraphs
}
