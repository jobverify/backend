import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { document as originalDocument } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { publicationPage } from './currentPublished20261119.js'
import { completePublicationRole, runCurrentCollection } from './currentCollection20261206.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-collection-20261206.json.gz', import.meta.url))))
const decode = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
const urlOf = packet => packet.requestedURL || packet.requestedUrl
const listing = fixture.responses.find(packet => urlOf(packet) === 'https://careers.tataconsultingengineers.com/search')
const row = publicationPage(decode(listing), urlOf(listing)).rows[0]
const native = fixture.responses.find(packet => urlOf(packet) === row.url)
const html = decode(native), options = { observedAt: fixture.completedAt }
const edit = contents => {
  const document = originalDocument(html), node = document.nodes(item => item.attrs.itemprop === 'description')[0]
  assert.ok(node)
  return html.slice(0, node.openEnd) + contents(document.inner(node)) + html.slice(node.closeStart)
}

test('Tata full native criterion field keeps an additional ordinary mandatory qualification', () => {
  const sentence = 'You must hold a current cloud security certification before applying.'
  const job = completePublicationRole(edit(value => value + '<p>' + sentence + '</p>'), row, options)
  assert.equal(job.sourceDetailComplete, true)
  assert.ok(job.sourceNativeFullCriteria.includes(sentence))
  assert.ok(job.sourceRawDescriptionHtml.includes(sentence))
  assert.ok(job.jobDescription.includes(sentence))
})

test('Tata full native criteria does not fabricate a missing closing date', () => {
  const changed = html.replace(/<meta itemprop="validThrough" content="[^"]*"\s*\/?>/, '')
  assert.notEqual(changed, html)
  const job = completePublicationRole(changed, row, options)
  assert.equal(job.sourceDetailComplete, true)
  assert.equal(job.closingDate, null)
  assert.equal(job.sourceNativeDates.validThroughRaw, null)
})

test('Tata keeps matching authored employer, workplace and an explicit future deadline', () => {
  const extra = '<p>This role is based in Pune.</p><p>Your employer will be Tata Consulting Engineers Limited.</p>'
    + '<p>Applications close on 15 December 2026.</p>'
  const job = completePublicationRole(edit(value => value + extra), row, options)
  assert.equal(job.sourceDetailComplete, true)
  assert.equal(job.sourceNativeAuthoredAuthority.deadlines[0].raw, '15 December 2026')
  assert.equal(job.sourceNativeAuthoredAuthority.deadlines[0].exact, false)
})

for (const [name, mutate] of [
  ['missing criteria', () => edit(() => '')],
  ['company biography only', () => edit(() => '<h2>About Us</h2><p>Tata Consulting Engineers Limited provides engineering consultancy services.</p>')],
  ['foreign native country', value => value.replace('itemprop="addressCountry" content="IN"', 'itemprop="addressCountry" content="US"')],
  ['missing native country', value => value.replace(/<meta itemprop="addressCountry" content="IN"\s*\/?>/, '')],
  ['conflicting duplicate country', value => value.replace(/<meta itemprop="addressCountry" content="IN"\s*\/?>/, match => match + match.replace('"IN"', '"US"'))],
  ['different native employer', value => value.replace('itemprop="hiringOrganization" content="tatacons02"', 'itemprop="hiringOrganization" content="another-employer"')],
  ['different canonical role', value => value.replace(/(<link rel="canonical" href=")[^"]+/, '$1https://careers.tataconsultingengineers.com/job/Other/99999999/')],
  ['different application role', value => value.replaceAll('/talentcommunity/apply/' + row.id + '/', '/talentcommunity/apply/99999999/')],
  ['disabled native application', value => value.replace('class="btn btn-primary btn-large btn-lg apply dialogApplyBtn ', 'aria-disabled="true" class="btn btn-primary btn-large btn-lg apply dialogApplyBtn ')],
  ['expired native role', value => value.replace(/(itemprop="validThrough" content=")[^"]+/, '$12020-01-01')],
  ['future posting', value => value.replace(/(itemprop="datePosted" content=")[^"]+/, '$12099-01-01')],
  ['hidden description', value => value.replace('<span itemprop="description" class="jobdescription">', '<span hidden itemprop="description" class="jobdescription">')],
  ['stylesheet hidden description', value => value.replace('</head>', '<style>.jobdescription{display:none!important}</style></head>')],
  ['changed top-level display controller condition', value => value.replace('if (self === top)', 'if (self !== top)')],
  ['changed top-level display controller target', value => value.replace('document.getElementById("antiClickjack")', 'document.getElementById("otherStyle")')],
  ['additional body-hiding style', value => value.replace('</head>', '<style>body{display:none!important}</style></head>')],
  ['inactive mandatory criterion', () => edit(value => value + '<p hidden>Mandatory doctorate requirement.</p>')],
  ['typed criterion outside collected description', value => value.replace('</body>', '<section itemprop="qualifications">Mandatory doctorate requirement.</section></body>')],
  ['inactive typed criterion outside collected description', value => value.replace('</body>', '<section hidden itemprop="qualifications">Mandatory doctorate requirement.</section></body>')],
]) test('Tata full criteria qualification rejects ' + name, () => {
  const changed = mutate(html)
  assert.notEqual(changed, html, 'The control must alter the genuine native detail')
  assert.throws(() => completePublicationRole(changed, row, options))
})

for (const sentence of [
  'This position has been filled.',
  'The work location for this vacancy is United States.',
  'This role is based in United States.',
  'Your employer will be Another Employer Incorporated.',
  'The hiring entity for this position is Acme Corporation.',
  'Applications close on 1 November 2026.',
  'The closing date for this role is 1 November 2026.',
  'The application deadline is 1 November 2026.',
  'Applications must be received by 1 November 2026.',
  'Applications will be accepted until 1 November 2026.',
  'All applications must reach us by 1 November 2026.',
  'Please apply no later than 1 November 2026.',
  'Your application must arrive no later than 1 November 2026.',
  'For this position, applications will be considered through 1 November 2026.',
  'We accept applications through 1 November 2026.',
  'Apply by 1 November 2026.',
  'Apply on or before 1 November 2026.',
  'Apply before 1 November 2026.',
  'You will be working for Acme Corporation.',
  'The successful candidate will work for Acme Corporation.',
  'Your employing company will be Acme Corporation.',
  'The employing entity is Acme Corporation.',
  'Your duty station is New York, United States.',
  'This position is assigned to New York, United States.',
  'You will be stationed in New York, United States.',
  'Submit your CV by 1 November 2026.',
  'Please send your CV no later than 1 November 2026.',
  'Resumes must be received by 1 November 2026.',
  'Submit your resume before 1 November 2026.',
  'Please send your résumé by 1 November 2026.',
  'All curricula vitae should reach us by 1 November 2026.',
  'See the full job description at https://example.invalid/mandatory-criteria.docx',
]) test('Tata current qualification retains an actual authored authority or criteria hold: ' + sentence, () => {
  assert.throws(() => completePublicationRole(edit(value => value + '<p>' + sentence + '</p>'), row, options))
})

test('Tata holds required criteria delegated through an authored document link', () => {
  const changed = edit(value => value + '<p>See the full job description <a href="https://example.invalid/criteria.pdf">here</a> for mandatory requirements.</p>')
  assert.throws(() => completePublicationRole(changed, row, options))
})

test('Tata current reader keeps an opaque caller abort and disposes an uncooperative body', async () => {
  const controller = new AbortController(), reason = Object.freeze({ interrupted: 'caller' })
  let canceled = 0, released = 0
  await assert.rejects(runCurrentCollection({ signal: controller.signal, requestIntervalMs: 0, fetchImpl: async url => ({
    url, status: 200, redirected: false, headers: new Headers({ 'content-type': 'text/html' }),
    body: { getReader: () => ({
      read() { setTimeout(() => controller.abort(reason), 2); return new Promise(() => {}) },
      cancel() { canceled++ }, releaseLock() { released++ },
    }) },
  }) }), error => error === reason)
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(canceled, 1)
  assert.equal(released, 1)
})

test('Tata current reader enforces its source deadline for an uncooperative fetch', async () => {
  const started = performance.now()
  await assert.rejects(runCurrentCollection({ timeoutMs: 8, requestIntervalMs: 0, fetchImpl: () => new Promise(() => {}) }), /source deadline/)
  assert.ok(performance.now() - started < 1000)
})

test('Tata retains an observed denial if its body stalls until the source deadline', async () => {
  let reads = 0, canceled = 0
  await assert.rejects(runCurrentCollection({ timeoutMs: 8, requestIntervalMs: 0, fetchImpl: async url => {
    reads++
    return { url, status: 403, redirected: false, headers: new Headers({ 'content-type': 'text/html' }),
      body: { getReader: () => ({ read: () => new Promise(() => {}), cancel() { canceled++ }, releaseLock() {} }) } }
  } }), error => error.status === 403 && error.abortRetries === true)
  assert.equal(reads, 1)
  assert.equal(canceled, 1)
})
