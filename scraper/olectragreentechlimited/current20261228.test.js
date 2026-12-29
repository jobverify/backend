import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CURRENT_CAREERS_URL, HOMEPAGE_URL } from './script.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-20261228.json.gz', import.meta.url))))
for (const row of packets) assert.equal(createHash('sha256').update(row.html).digest('hex'), row.retainedSha256)
const [home, career, detail] = packets
const configuration = getScraperCatalog().find(row => row.source === 'olectragreentechlimited')
const source = createCatalogScraper(configuration)
const replay = async (edit = (_url, html) => html) => {
  const calls = []
  const bodies = new Map([[HOMEPAGE_URL, home.html], [CURRENT_CAREERS_URL, career.html], [detail.url, detail.html]])
  const jobs = await source.run({ fetchText: async url => {
    calls.push(url)
    assert(bodies.has(url))
    return edit(url, bodies.get(url), calls.length)
  } })
  return { jobs, calls }
}
const title = (html, contents) => html.replace(/(<title[^>]*>)[\s\S]*?(<\/title>)/i, `$1${contents}$2`)

test('The current Olectra titles retain one complete configured role with unknown company scope', async () => {
  const { jobs, calls } = await replay()
  assert.deepEqual(calls, [HOMEPAGE_URL, CURRENT_CAREERS_URL, detail.url, detail.url, CURRENT_CAREERS_URL, HOMEPAGE_URL])
  assert.equal(jobs.length, 1)
  const [job] = jobs
  assert.equal(job.title, 'Finance Controller')
  assert.equal(job.location, 'Seetharampur Plant, Telangana')
  assert.equal(job.country, 'India')
  assert.equal(job.sourceDetailComplete, true)
  assert.equal(job.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.closingFullNativeModelsMatch, true)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
})

test('The historical Olectra titles still satisfy the same publisher checks', async () => {
  const { jobs } = await replay((url, html) => url === HOMEPAGE_URL ? title(html, 'Olectra-Greentech')
    : url === CURRENT_CAREERS_URL ? title(html, 'Career | Olectra-Greentech') : html)
  assert.equal(jobs.length, 1)
})

test('Unrelated titles and a changed closing home title still fail the normal collector', async () => {
  await assert.rejects(replay((url, html) => url === HOMEPAGE_URL ? title(html, 'Another Company') : html), /official homepage/)
  await assert.rejects(replay((url, html) => url === CURRENT_CAREERS_URL ? title(html, 'Another Career Page') : html), /career listing changed/)
  await assert.rejects(replay((url, html, index) => url === HOMEPAGE_URL && index === 6 ? title(html, 'Olectra-Greentech') : html), /closing.*changed/)
})
