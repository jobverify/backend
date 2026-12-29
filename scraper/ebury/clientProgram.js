import { createHash } from 'node:crypto'

const embedAssignment = /^(  embedToken: ')[A-Za-z0-9_-]{342}==(')$/gm
const reviewedProgram = Object.freeze({
  bytes: 12897,
  sha256: '1ff59b13686d22ee573d26314a2ebc138334bf329768e3a4d429889f7b04a403',
})

// The public script declares the same job identity contract while issuing a
// rotating field for application embeds. The scraper never uses that field.
export function redactApplicationEmbedField(client) {
  if ([...client.matchAll(embedAssignment)].length !== 1) return null
  return client.replace(embedAssignment, (_, prefix, suffix) => `${prefix}${'X'.repeat(342)}==${suffix}`)
}

export function readReviewedClientProgram(client) {
  const redacted = redactApplicationEmbedField(client)
  if (redacted == null || Buffer.byteLength(redacted) !== reviewedProgram.bytes) return null
  const sha256 = createHash('sha256').update(redacted).digest('hex')
  return sha256 === reviewedProgram.sha256 ? reviewedProgram : null
}
