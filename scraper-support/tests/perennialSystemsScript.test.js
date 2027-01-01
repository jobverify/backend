import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const careersHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>Grow, innovate &amp; shape your future with us.</h1>
    <a href="https://perennialsys.com/job-openings/">Explore Career Opportunities.</a>
  </body>
</html>
`

const openingsHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>Coming</h1>
    <p>Soon...</p>
    <footer>Powered by Keka Hire</footer>
  </body>
</html>
`

const loadModule = async () => {
  try {
    return await import('../../scraper/perennialsystems/script.js')
  } catch {
    assert.fail('Expected Perennial Systems scraper module at ../../scraper/perennialsystems/script.js')
  }
}

test('Perennial Systems validator stays pinned to the verified careers shell and coming-soon openings page', async () => {
  const perennial = await loadModule()

  assert.equal(perennial.hasOfficialCareersSignal(careersHtml), true)
  assert.equal(perennial.hasComingSoonOpeningsSignal(openingsHtml), true)
})

test('Perennial Systems run stays fail-closed while the public openings page remains coming soon', async () => {
  const perennial = await loadModule()
  const requests = []

  const jobs = await perennial.run({
    fetchText: async (url) => {
      requests.push(url)
      if (url === perennial.CAREERS_URL) return careersHtml
      if (url === perennial.OPENINGS_URL) return openingsHtml
      throw new Error(`Unexpected URL: ${url}`)
    },
  })

  assert.deepEqual(requests, [perennial.CAREERS_URL, perennial.OPENINGS_URL])
  assert.deepEqual(jobs, [])
})

test('Perennial Systems fails closed when the careers shell or openings state changes materially', async () => {
  const perennial = await loadModule()

  await assert.rejects(
    perennial.run({
      fetchText: async (url) => (url === perennial.CAREERS_URL ? '<html></html>' : openingsHtml),
    }),
    /verified Perennial Systems careers shell/i,
  )

  await assert.rejects(
    perennial.run({
      fetchText: async (url) => (url === perennial.CAREERS_URL ? careersHtml : '<html><body><h1>Open Roles</h1></body></html>'),
    }),
    /verified Perennial Systems openings page/i,
  )
})

const kekaRoot = 'https://perennial.keka.com/careers/'
const kekaId = '45ee014a-1686-46de-a981-8c2d9a87e457'
const rendererUrl = kekaRoot + 'api/embedjobs/js/' + kekaId
const openings = 'https://perennialsys.com/job-openings/'
const contact = 'https://perennialsys.com/contact-us/'
const careers = 'https://perennialsys.com/careers/'
const active = kekaRoot + 'api/embedjobs/default/active/' + kekaId
const hosted = kekaRoot + 'api/jobs/default/active'

function perennialTransport({ change } = {}) {
  const existingPackets = JSON.parse(readFileSync(new URL(
    '../../scraper/algoworkstechnologies/test-data/2026-10-31-native-packets.json', import.meta.url), 'utf8'))
  const sharedKekaRenderer = Object.entries(existingPackets).find(([url]) => url.includes('/embedjobs/js/'))[1]
  const title = 'Production Designer'
  const description = 'Coordinate the design of production material with the graphics team and document the changes required for handoff. Maintain the production calendar and track approvals with the internal design team.'
  const rows = [{
    id: 123, title, jobNumber: 'PS-123', description: '<p>' + description + '</p>',
    departmentName: 'Design', jobType: 2, publishedOn: '2025-05-14T06:58:23.693Z',
    jobLocations: [{ id: 2478, locationIdentifier: 'd810ccb8-8363-4254-b5c1-ab95db29334d', name: 'Pune', city: 'Pune' }],
  }]
  const layout = (title, url, content) =>
    '<title>' + title + '</title><link rel="canonical" href="' + url + '">' + content
  const packets = new Map([
    [careers, layout('Careers - Perennial Systems', 'https://www.perennialsys.com/careers/',
      '<a href="' + openings + '">Openings</a><a href="' + contact + '">Contact Us</a>')],
    [openings, layout('Openings - Perennial Systems', 'https://www.perennialsys.com/job-openings/',
      '<h1>Coming Soon</h1><div id="khembedjobs"></div>' +
      '<script>window.khConfig = {identifier:"' + kekaId + '",domain:"' + kekaRoot +
      '",targetContainer:"#khembedjobs"}</script><script defer src="' + rendererUrl + '"></script>')],
    [contact, '<title>Contact Us - Perennial Systems</title><div class="tcb-col"><h4>India HQ &amp; Dev. Centre</h4>' +
      '<h4>Office #1, Mahavir Park Complex, Pune Satara Rd, Pune 411037, India.</h4></div>'],
    [rendererUrl, sharedKekaRenderer],
    [kekaRoot + 'api/organization/default/careerportalinfo',
      { name: 'Perennial', shortName: 'Perennial', careersPortalDomain: 'perennial.keka.com' }],
    [kekaRoot + 'api/embedjobs/grouplinkstatus/' + kekaId, { isGroupLinked: false }],
    [active, rows],
    [hosted, rows],
    [kekaRoot + 'jobdetails/123',
      '<div selectedjobid="123" class="banner"><h1>' + title + '</h1><div><i class="ki-location"></i>' +
      '<span class="text-white">Pune</span></div></div><div class="job-description-container">' + description + '</div>'],
  ])
  return async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    assert.ok(packets.has(url), 'unbound read ' + url)
    const packet = change?.(url, structuredClone(packets.get(url)), init) ?? packets.get(url)
    const contentType = typeof packet === 'object' ? 'application/json' : url === rendererUrl ? 'text/js' : 'text/html'
    const response = new Response(typeof packet === 'object' ? JSON.stringify(packet) : packet, {
      status: 200, headers: { 'Content-Type': contentType },
    })
    return Object.defineProperty(response, 'url', { value: url })
  }
}

test('the registered Perennial scraper follows the declared Keka board despite the placeholder heading', async () => {
  const provider = getScraperCatalog().find(entry => entry.source === 'perennialsystems')
  const jobs = await createCatalogScraper(provider).run({ fetchImpl: perennialTransport() })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].location, 'Pune, India')
  assert.equal(jobs[0].sourceNativeLocations[0].countryCode, undefined)
  assert.equal(jobs[0].nativePublicationDate, '2025-05-14T06:58:23.693Z')
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('a mismatched public role worksite keeps the Perennial inventory incomplete', async () => {
  const perennial = await loadModule()
  const jobs = await perennial.run({ fetchImpl: perennialTransport({
    change: (url, body) => url.endsWith('/jobdetails/123') ? body.replace('Pune', 'Dallas') : body,
  }) })
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Perennial rejects changes in the paired Keka inventory before returning roles', async () => {
  const perennial = await loadModule()
  await assert.rejects(perennial.run({ fetchImpl: perennialTransport({
    change: (url, body, init) => url === hosted && init.cache === 'no-store' ? [] : body,
  }) }), /embedded and hosted Keka inventories disagree/)
})
