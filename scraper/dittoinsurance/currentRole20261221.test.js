import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const HOME = 'https://joinditto.in/'
const CAREERS = 'https://careers.joinditto.in/'
const CLIENT = CAREERS + 'static/careers/careers.js'
const CSS = CAREERS + 'static/careers/careers.css'
const ROLE = CAREERS + 'jobs/social-media-growth-executive-wpxv5j'
const raw = name => readFileSync(new URL('./test-data/current-authority-20261221-' + name, import.meta.url))
const home = raw('home.html').toString('utf8')
const listing = raw('listing.html').toString('utf8')
const client = raw('client.js').toString('utf8')
const stylesheet = raw('stylesheet.css').toString('utf8')
const roleBytes = raw('first-role.html')
const role = roleBytes.toString('utf8')
const schema = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(role)
assert(schema)
const model = JSON.parse(schema[1])
const originalRows = listing.match(/<li><a class="job-row"[\s\S]*?<\/a><\/li>/g)
assert.equal(originalRows.length, 9)
assert(originalRows[0].includes('href="' + ROLE + '"'))
let oneListing = listing.replace('<span class="count">9</span>', '<span class="count">1</span>')
for (const row of originalRows.slice(1)) oneListing = oneListing.replace(row, '')

// Deliberately reconstructed ONE-role census/closing observations. Original
// first-role bytes remain genuine; these controls are not a live nine-role run.
async function fixtureRun(opening = role, closing = opening) {
  const provider = getScraperCatalog().find(item => item.source === 'dittoinsurance')
  assert.equal(provider.adapter, 'script')
  assert.match(provider.modulePath, /dittoinsurance[\\/]script\.js$/)
  const sequence = [HOME, CAREERS, CLIENT, CSS, ROLE, HOME, CAREERS, CLIENT, CSS, ROLE, CAREERS]
  let index = 0, roleReads = 0
  const jobs = await createCatalogScraper(provider).run({ fetchPage: async url => {
    assert.equal(url, sequence[index++], 'Exact reconstructed one-role sequence')
    const html = url === HOME ? home : url === CAREERS ? oneListing : url === CLIENT ? client : url === CSS ? stylesheet
      : roleReads++ === 0 ? opening : closing
    const mime = url === CLIENT ? 'text/javascript' : url === CSS ? 'text/css' : 'text/html'
    return { status: 200, url, headers: { 'content-type': mime }, html }
  } })
  assert.equal(index, sequence.length)
  return jobs
}
function changedRole(changeModel, renderedDescription) {
  const next = structuredClone(model)
  changeModel(next)
  let html = role.replace(schema[1], JSON.stringify(next))
  if (renderedDescription !== undefined) {
    const fragment = '<div class="rich-text job-description">' + model.description
    assert.equal(html.split(fragment).length, 2)
    html = html.replace(fragment, '<div class="rich-text job-description">' + renderedDescription)
  }
  return html
}
function held(jobs, reason) {
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete, false)
  assert(jobs.nativeCollectionEvidence.failures.some(row => reason.test(row.reason)))
}

test('first-role fixture preserves the original complete body and full native criteria', () => {
  assert.equal(roleBytes.length, 24097)
  assert.equal(createHash('sha256').update(roleBytes).digest('hex'), 'e1cbc1372adc97b8ab860eede5cadbfcd2469a383fb8439e0fef07f3933666e9')
  assert(role.includes('<div class="rich-text job-description">' + model.description + '</div>'))
  for (const criterion of ["What you'll do", 'You might be a good fit if', "What we'd love to see", 'What matters to us', 'Our Interview Process:']) {
    assert(model.description.includes(criterion))
  }
})

test('actual registration preserves the full genuine role in a reconstructed one-role census', async () => {
  const jobs = await fixtureRun()
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].postingDate, '2026-12-11')
  assert.equal(jobs[0].jobDescription, model.description)
  assert.equal(jobs[0].sourceDescription, model.description)
  assert.deepEqual(jobs[0].sourceNativeRecord, model)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceRenderedCriteriaComplete, false)
  assert.equal(jobs[0].sourceApplicationQualificationComplete, false)
  assert.equal(model.jobLocation[0].address.postalCode, '560078')
  assert(model.description.includes('Karnataka 560076'))
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.roleObservations.length, 2)
  assert(jobs.nativeCollectionEvidence.roleObservations.every(row => row.originalText === role))
})

test('missing or conflicting native country holds the role and retains its original response', async () => {
  for (const country of [null, 'US']) {
    const changed = changedRole(value => { value.jobLocation[0].address.addressCountry = country })
    const jobs = await fixtureRun(changed)
    held(jobs, /native onsite vacancy India country unavailable or contradictory/)
    assert(jobs.nativeCollectionEvidence.roleObservations.every(row => row.originalText === changed))
  }
})

test('unknown mandatory model criteria remain retained as an unresolved role', async () => {
  const changed = changedRole(value => { value.AdditionalMandatoryEligibility = 'A current professional certification is required' })
  const jobs = await fixtureRun(changed)
  held(jobs, /model shape changed/)
  assert(jobs.nativeCollectionEvidence.roleObservations.every(row => row.model.AdditionalMandatoryEligibility === 'A current professional certification is required'))
})

test('native schema and visible criteria disagreement cannot grant full-detail credit', async () => {
  const changed = changedRole(value => { value.description += '<p>An additional qualification is required.</p>' })
  held(await fixtureRun(changed), /criteria\/model parity unavailable/)
})

test('coherent short placeholder criteria are not mistaken for complete role details', async () => {
  const placeholder = '<p>Full requirements will be published later.</p>'
  const changed = changedRole(value => { value.description = placeholder }, placeholder)
  held(await fixtureRun(changed), /criteria\/model parity unavailable/)
})

test('a meaningful criteria change at closing holds the role while retaining both native versions', async () => {
  const next = model.description.replace('Maintain a strong content pipeline', 'Maintain a strong content pipeline and hold an active professional certification')
  assert.notEqual(next, model.description)
  const changed = changedRole(value => { value.description = next }, next)
  const jobs = await fixtureRun(role, changed)
  held(jobs, /full native criteria or posting changed at closing/)
  assert.equal(jobs.nativeCollectionEvidence.roleObservations[0].originalText, role)
  assert.equal(jobs.nativeCollectionEvidence.roleObservations[1].originalText, changed)
})
