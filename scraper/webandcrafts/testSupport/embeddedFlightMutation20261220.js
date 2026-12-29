import assert from 'node:assert/strict'

// Change one native model in the pinned test fixture without modifying sized
// Flight text frames, HTML outside its packet, or any publisher program.
export function mutateEmbeddedFlight(html, field, change) {
  const token = JSON.stringify(field)
  const candidates = [...html.matchAll(/self\.__next_f\.push\((\[1,.*?\])\)<\/script>/g)]
    .filter(match => JSON.parse(match[1])[1].includes(token))
  assert.equal(candidates.length, 1, 'one original Flight packet contains the selected native model')
  const match = candidates[0], [type, stream] = JSON.parse(match[1])
  const bytes = Buffer.from(stream), edits = []
  let changed = 0, cursor = 0
  while (cursor < bytes.length) {
    if (bytes[cursor] === 10) { cursor++; continue }
    if (bytes[cursor] === 58) { cursor = bytes.indexOf(10, cursor) + 1; assert.ok(cursor > 0); continue }
    const prefix = /^([a-f0-9]+):/.exec(bytes.subarray(cursor, cursor + 32).toString())
    assert.ok(prefix, 'preserve actual byte-framed native record boundaries')
    cursor += prefix[0].length
    const sized = /^T([a-f0-9]+),/.exec(bytes.subarray(cursor, cursor + 32).toString())
    if (sized) { cursor += sized[0].length + parseInt(sized[1], 16); assert.ok(cursor <= bytes.length); continue }
    const end = bytes.indexOf(10, cursor)
    assert.ok(end >= cursor)
    const body = bytes.subarray(cursor, end).toString('utf8')
    if (/^[[{]/.test(body) && body.includes(token)) {
      const value = JSON.parse(body)
      const visit = node => {
        if (!node || typeof node !== 'object') return
        if (Object.hasOwn(node, field)) { change(node); changed++ }
        else Object.values(node).forEach(visit)
      }
      visit(value)
      edits.push({start: cursor, end, bytes: Buffer.from(JSON.stringify(value))})
    }
    cursor = end + 1
  }
  assert.equal(changed, 1)
  assert.equal(edits.length, 1)
  const edit = edits[0]
  const modified = Buffer.concat([bytes.subarray(0, edit.start), edit.bytes, bytes.subarray(edit.end)]).toString('utf8')
  return html.replace(match[0], () => `self.__next_f.push(${JSON.stringify([type, modified]).replace(/</g, '\\u003c')})</script>`)
}
