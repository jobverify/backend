import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const MAX_BYTES = 4 * 1024 * 1024
const CONTROL = /^([0-9a-f]*)$/i

// HubSpot detail pages can reuse an async stream ID. Preserve the count of
// every occurrence and exclude ambiguous IDs from the public role model.
export function readHubSpotDetailRecords(html) {
  const page = readNativeDocument(html)
  const scripts = page.nodes(node => node.tag === 'script' && !node.attrs.src && !Object.hasOwn(node.attrs, 'nomodule')
    && /^(?:|module|(?:application|text)\/javascript)$/i.test(node.attrs.type ?? ''))
  const chunks = []
  for (const script of scripts) {
    const raw = (script.raw ?? '').trim()
    if (!raw.startsWith('self.__next_f.push(')) continue
    const frame = /^self\.__next_f\.push\(([\s\S]*)\);?$/.exec(raw)
    if (!frame) throw Error('HubSpot detail contains a changed literal frame')
    const data = JSON.parse(frame[1])
    if (!Array.isArray(data)) throw Error('HubSpot detail frame is not literal data')
    if (data[0] !== 1) continue
    if (data.length !== 2 || typeof data[1] !== 'string') throw Error('HubSpot detail text frame changed')
    chunks.push(data[1])
  }
  const bytes = Buffer.from(chunks.join(''), 'utf8')
  if (!bytes.length || bytes.length > MAX_BYTES) throw Error('HubSpot detail data is unavailable or too large')
  const records = new Map(), repeated = new Set()
  const decode = new TextDecoder('utf8', { fatal: true })
  let offset = 0
  while (offset < bytes.length) {
    if (bytes[offset] === 10) { offset++; continue }
    const delimiter = bytes.indexOf(58, offset)
    const id = delimiter >= 0 ? decode.decode(bytes.subarray(offset, delimiter)) : null
    if (id == null || !CONTROL.test(id)) throw Error('HubSpot detail record identity changed')
    offset = delimiter + 1
    let kind, value
    if (bytes[offset] === 84) {
      const comma = bytes.indexOf(44, offset + 1)
      const count = comma >= 0 ? decode.decode(bytes.subarray(offset + 1, comma)) : ''
      const size = Number.parseInt(count, 16)
      if (!id || !/^[0-9a-f]+$/i.test(count) || !Number.isSafeInteger(size) || size > bytes.length - comma - 1) {
        throw Error('HubSpot detail text record has an invalid length')
      }
      offset = comma + 1 + size
      value = decode.decode(bytes.subarray(comma + 1, offset))
      kind = 'text'
    } else {
      const newline = bytes.indexOf(10, offset)
      const end = newline < 0 ? bytes.length : newline
      const raw = decode.decode(bytes.subarray(offset, end))
      if (/^[\[{"]/.test(raw)) { value = JSON.parse(raw); kind = 'model' }
      offset = end + 1
    }
    if (!id) continue
    if (records.has(id)) repeated.add(id)
    else records.set(id, { kind, value })
  }
  for (const id of repeated) records.delete(id)
  return records
}
