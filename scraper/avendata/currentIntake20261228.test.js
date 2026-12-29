import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { inspectCareers } from '../abmknowledgeware/publicIntake.js'
import { CURRENT_SURFACE } from './currentSurface.js'

const captures = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-intake-20261228.json.gz', import.meta.url))))
for (const row of captures) assert.equal(createHash('sha256').update(row.html).digest('hex'), row.sha256)
const [home, career] = captures
const provider = getScraperCatalog().find(row => row.source === 'avendata')
const source = createCatalogScraper(provider)
const replay = async (edit = html => html) => {
  const requests = []
  let audit
  const jobs = await source.run({
    fetchPage: async url => {
      requests.push(url)
      if (url === home.url) return { status: 200, url, html: home.html }
      assert.equal(url, CURRENT_SURFACE.careersUrl)
      return { status: 200, url: career.url, html: edit(career.html) }
    },
    onAudit: value => { audit = value },
  })
  return { jobs, requests, audit }
}

test('AvenDATA recognizes the current CV intake without establishing a vacancy count', async () => {
  const { jobs, requests, audit } = await replay()
  assert.equal(jobs.length, 0)
  assert.deepEqual(requests, [home.url, CURRENT_SURFACE.careersUrl, home.url, CURRENT_SURFACE.careersUrl])
  assert.equal(audit.closingMatches, true)
  assert.equal(audit.observations.length, 1)
  assert.equal(audit.observations[0].publicFileUpload, true)
  assert.equal(audit.observations[0].applicationActionPerformed, false)
  assert.equal(readSourceObservationEvidence(jobs, 'avendata').observedRecordCount, 1)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.listingComplete, false)
})

test('AvenDATA rejects the intake when both forms point to a foreign action', async () => {
  await assert.rejects(replay(html => html.replaceAll('https://avendata.com/wp-json/avendata/v1/form/bewerbung',
    'https://example.invalid/form/bewerbung')), /official careers hiring entry changed/)
})

test('AvenDATA retains a newly declared role link as unsupported vacancy discovery', async () => {
  await assert.rejects(replay(html => html.replace('</body>', '<a href="/jobs/new-role">View open role</a></body>')),
    /public vacancy discovery requires a native job collector/)
})

test('The shared intake matcher still requires the original default form wording', () => {
  const withoutOptIn = { ...CURRENT_SURFACE, matchesCurrentResumeForm: undefined }
  assert.equal(inspectCareers(career.html, withoutOptIn).observation, null)
  const originalWording = career.html.replaceAll('Upload CV', 'Upload your resume')
    .replaceAll('Send application', 'Submit application').replaceAll('Send your application', 'Submit application')
  assert.equal(inspectCareers(originalWording, withoutOptIn).observation?.publicFileUpload, true)
})
