import fs from 'node:fs/promises'
import path from 'node:path'
import { isRepairSourceCode } from './scraperRepairPatch.js'

const MAX_CODE_BYTES = 14000
const MAX_TEST_BYTES = 2000
const MAX_MODEL_RESPONSE_BYTES = 64000
const MODEL_ENDPOINT = 'http://127.0.0.1:11434/api/generate'
const responseFormat = {
  type: 'object',
  required: ['edits', 'test'],
  additionalProperties: false,
  properties: {
    edits: {
      type: 'array',
      maxItems: 4,
      items: {
        type: 'object',
        required: ['file', 'before', 'after'],
        additionalProperties: false,
        properties: { file: { type: 'string' }, before: { type: 'string' }, after: { type: 'string' } },
      },
    },
    test: { type: 'string' },
  },
}

export async function readRepairModelContext(repoRoot, source, trackedFiles) {
  const entry = `scraper/${source}/script.js`
  const files = [entry, ...trackedFiles.filter(file => file !== entry && isRepairSourceCode(file, source))]
  const editable = new Map()
  let remainingBytes = MAX_CODE_BYTES
  for (const file of files) {
    const absolute = path.join(repoRoot, file)
    const info = await fs.lstat(absolute)
    if (!info.isFile() || info.nlink !== 1 || info.size > remainingBytes || await fs.realpath(absolute) !== absolute) continue
    editable.set(file, await fs.readFile(absolute, 'utf8'))
    remainingBytes -= info.size
  }

  const prefix = `scraper/${source}/`
  const testFile = trackedFiles.find(file => file.startsWith(prefix) && /^[\w-]+\.test\.js$/.test(file.slice(prefix.length)))
  let testExample
  if (testFile) {
    const absolute = path.join(repoRoot, testFile)
    const info = await fs.lstat(absolute)
    if (info.isFile() && await fs.realpath(absolute) === absolute) {
      const handle = await fs.open(absolute, 'r')
      try {
        const buffer = Buffer.alloc(MAX_TEST_BYTES)
        const { bytesRead } = await handle.read(buffer)
        testExample = buffer.subarray(0, bytesRead).toString('utf8')
      } finally {
        await handle.close()
      }
    }
  }
  return { editable, testExample }
}

function evidenceExcerpts(records) {
  const usable = records.filter(record => record.response)
  const selected = usable.length > 4 ? [...usable.slice(0, 2), ...usable.slice(-2)] : usable
  return selected.map(({ request, response }) => ({
    method: request.method,
    url: request.url.slice(0, 512),
    status: response.status,
    bodyExcerpt: Buffer.from(response.bodyBase64.slice(0, 1600), 'base64').toString('utf8'),
  }))
}

export async function proposeRepair({ model, instructions, source, result, records, editable, testExample }) {
  const responses = evidenceExcerpts(records)
  if (!editable.size || !responses.length) return null
  const reply = await fetch(MODEL_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(10 * 60 * 1000),
    body: JSON.stringify({
      model,
      system: instructions,
      prompt: JSON.stringify({ source, failureKind: result.failureKind, error: String(result.error || '').slice(0, 2000),
        editableFiles: Object.fromEntries(editable), testExample, responses }),
      format: responseFormat,
      stream: false,
      options: { temperature: 0, num_ctx: 12288, num_predict: 2048 },
    }),
  })
  if (!reply.ok) throw new Error(`Local repair model request failed: HTTP ${reply.status}`)
  const { response, done, done_reason: reason } = await reply.json()
  if (!done || reason !== 'stop' || typeof response !== 'string' || Buffer.byteLength(response) > MAX_MODEL_RESPONSE_BYTES) return null

  let proposal
  try { proposal = JSON.parse(response) } catch { return null }
  if (!Array.isArray(proposal?.edits) || !proposal.edits.length || proposal.edits.length > 4
    || typeof proposal.test !== 'string' || !proposal.test.trim() || proposal.test.includes('\0')) return null
  const changes = new Map()
  for (const edit of proposal.edits) {
    if (!editable.has(edit?.file) || typeof edit.before !== 'string' || !edit.before.trim()
      || typeof edit.after !== 'string' || edit.after.includes('\0') || edit.before === edit.after) return null
    const original = editable.get(edit.file)
    const before = changes.get(edit.file) ?? original
    if (!original.includes(edit.before) || before.indexOf(edit.before) === -1
      || before.indexOf(edit.before) !== before.lastIndexOf(edit.before)) return null
    changes.set(edit.file, before.replace(edit.before, () => edit.after))
  }
  const files = [...changes].filter(([file, content]) => content !== editable.get(file))
  return files.length ? { files, test: `${proposal.test.trimEnd()}\n` } : null
}
