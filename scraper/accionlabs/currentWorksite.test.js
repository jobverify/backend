import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readCurrentAccionRoles } from './currentNative.js'
import { HOMEPAGE_URL, CAREERS_URL, PRAGUE_ENGINEERING_CENTER_URL } from './script.js'

const roleUrl = 'https://www.accionlabs.com/technical-delivery-manager-bridgeville'
const field = (label, value) => '<div class="job-detail-row"><span class="job-detail-label">' + label
  + '</span><span class="job-detail-value">' + value + '</span></div>'
const role = ({ location, country }) => [
  '<link rel="canonical" href="' + roleUrl + '">',
  '<main><h1>Technical Delivery Manager</h1><div class="job-position-card">',
  field('Company', 'Accion Labs US, Inc.'),
  field('Location', location),
  country ? field('Country', country) : '',
  '</div><span data-hs-cos-type="rich_text">',
  '<h2>Duties and Responsibilities</h2><p>Plan and coordinate technical delivery for customer projects.</p>',
  '<h2>Requirements</h2><p>Technical delivery management and engineering experience.</p>',
  '</span><a href="mailto:recruiting@example.accionlabs.com">General inquiry</a>',
  '<a href="mailto:careers@accionlabs.com">Contact the recruiting team</a></main>',
].join('')

async function getObservation({ scope = 'US Opportunities', location = 'Bridgeville, PA 15017', country } = {}) {
  const careers = '<a href="' + roleUrl + '">' + scope + '</a>'
  const pages = new Map([
    [roleUrl, role({ location, country })],
    [PRAGUE_ENGINEERING_CENTER_URL, '<main>Prague Engineering Center</main>'],
    [CAREERS_URL, careers],
  ])
  let audit
  const jobs = await readCurrentAccionRoles({
    careersHtml: careers,
    async read(url) {
      assert(pages.has(url))
      return { status: 200, finalUrl: url, text: pages.get(url) }
    },
    onAudit(value) { audit = value },
  })
  return { jobs, observation: audit.nativeRecords[0] }
}

test('matches the exact Accion role, its authored U.S. scope and the verified worksite', async () => {
  const { jobs, observation } = await getObservation()
  assert.equal(observation.country, 'United States')
  assert.equal(observation.sourceCountryEvidence.field, 'position-card.Location')
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('changed city, changed publisher scope and conflicting country remain unresolved', async () => {
  for (const change of [
    { location: 'Bridgeville' },
    { scope: 'Prague Opportunities' },
    { country: 'India' },
  ]) {
    const { jobs, observation } = await getObservation(change)
    assert.equal(observation.country, null)
    assert.equal(jobs.length, 0)
    assert.match(readInventoryEvidence(jobs).reason, /native-role-country-unresolved/)
  }
})

test('the registered entry stops on original HTTP 429 before body or any later route', async () => {
  const entry = buildScrapers().find(item => item.name === 'accionlabs')
  const calls = []
  await assert.rejects(entry.run({
    async fetchImpl(url, init) {
      calls.push([url, init.redirect, init.credentials])
      return {
        url, status: 429, headers: new Headers(), body: null,
        async text() { assert.fail('403 or 429 body must stay unread') },
      }
    },
  }), error => error.httpStatus === 429 && error.failureKind === 'blocked_or_access_denied'
    && error.lifecycleCleanupAllowed === false)
  assert.deepEqual(calls, [[HOMEPAGE_URL, 'manual', 'omit']])
})
