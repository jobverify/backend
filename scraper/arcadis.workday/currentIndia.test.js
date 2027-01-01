import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD, CORPORATE, DOMAIN, ORIGIN, detailURL, indiaSearchURL } from './parser.js'
import { run } from './script.js'

const now = () => '2026-12-30T00:00:00.000Z'
const clientPath = '/gen/js/pcsxPwa.0123456789abcdef.js'
const roleID = 563671531072566
const postedTs = Date.parse('2026-12-20T07:34:19.000Z') / 1000

function reorderWorksites(role) {
  return { ...role, locations: [...role.locations].reverse(), standardizedLocations: [...role.standardizedLocations].reverse() }
}

function fixture({ invalidPairing = false, changeLastPage = false } = {}) {
  const calls = []
  const positions = Array.from({ length: 11 }, (_, index) => {
    const id = roleID + index
    return {
      id,
      name: 'Arcadis Quality Engineer ' + index,
      displayJobId: String(39000 + index),
      atsJobId: String(39000 + index),
      positionUrl: '/careers/job/' + id,
      locations: ['India', 'Makati, Metro Manila, Philippines'],
      standardizedLocations: ['IN', 'Makati City, NCR, PH'],
      postedTs,
    }
  })
  const board = '<link rel="canonical" href="' + BOARD + '">'
    + '<code id="branding-data">' + JSON.stringify({ domain: DOMAIN }) + '</code>'
    + '<code id="pcsx-data">' + JSON.stringify({ domain: DOMAIN }) + '</code>'
    + '<script src="' + clientPath + '"></script>'
  const client = "'/api/pcsx/search?domain=' + tenant + '&query=' + query + '&location=' + location + '&start=' + start + '&sort_by=' + sort"
  const envelope = data => JSON.stringify({ status: 200, data, error: { message: '', body: '' } })
  const transport = async url => {
    const closing = calls.includes(url)
    calls.push(url)
    let type = 'text/html', body
    if (url === CORPORATE) body = '<a href="' + BOARD.replace('&', '&amp;') + '">View more</a>'
    else if (url === BOARD) body = board
    else if (url === ORIGIN + clientPath) {
      type = 'text/javascript'; body = client
    } else if ([indiaSearchURL(0), indiaSearchURL(10)].includes(url)) {
      type = 'application/json'
      const start = Number(new URL(url).searchParams.get('start'))
      const page = positions.slice(start, start + 10)
      const closingPage = page.map(reorderWorksites).reverse()
      if (changeLastPage && start === 10) closingPage[0] = { ...closingPage[0], name: 'Changed role' }
      body = envelope({ count: positions.length, sortBy: 'distance',
        appliedFilters: { includeRemote: ['1'], includeRelocation: ['0'] },
        resultsMetaData: { usedFuzzSearch: false }, positions: closing ? closingPage : page })
    } else {
      const role = positions.find(row => detailURL(row.id) === url)
      assert.ok(role, 'Unexpected request ' + url)
      type = 'application/json'
      const detail = reorderWorksites(role)
      if (invalidPairing && role.id === roleID) detail.standardizedLocations = role.standardizedLocations
      body = envelope({ ...detail,
        publicUrl: ORIGIN + role.positionUrl,
        efcustomTextExternallyPostedDate: ['2026-12-20'],
        jobDescription: '<p>At Arcadis, the engineer will design and test the materials needed to support regional infrastructure projects.'
          + ' Responsibilities include documenting engineering assessments, reviewing test evidence, and presenting correspondence to the account leads.</p>',
        positionUserActions: { applyAction: { status: 'link_off',
          applyUrl: 'https://ebcs.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/' + role.displayJobId + '?src=Eightfold' } },
      })
    }
    return { url, status: 200, headers: { 'content-type': type }, body: Buffer.from(body), bodyComplete: true }
  }
  return { transport, calls }
}

test('Arcadis reconciles every India search page and preserves role details across paired worksite reordering', async () => {
  const { transport, calls } = fixture(), jobs = await run({ transport, now })

  assert.equal(jobs.length, 11)
  assert.deepEqual(calls.slice(0, 5), [CORPORATE, BOARD, ORIGIN + clientPath, indiaSearchURL(0), indiaSearchURL(10)])
  assert.deepEqual(calls.slice(-2), [indiaSearchURL(0), indiaSearchURL(10)])
  assert.ok(!calls.some(url => url.includes('oraclecloud.com')))
  assert.deepEqual(jobs[0].locations, ['India'])
  assert.deepEqual(jobs[0].nativeLocationLabels, ['Makati, Metro Manila, Philippines', 'India'])
  assert.equal(jobs[0].city, null)
  assert.equal(jobs[0].postingDate, '2026-12-20T07:34:19.000Z')
  assert.equal(jobs[0].applyUrl, 'https://ebcs.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/39000?src=Eightfold')
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.indiaFacetCount, 11)
  assert.equal(evidence.pagesFetched, 2)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})

test('Arcadis withholds a role whose written and typed worksites change pairings', async () => {
  const { transport } = fixture({ invalidPairing: true }), jobs = await run({ transport, now })
  assert.equal(jobs.length, 10)
  assert.ok(jobs.every(job => job.jobId !== String(roleID)))
  assert.match(jobs[0].nativeCollectionEvidence.failures[0].message, /detail\/listing location conflict/)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Arcadis keeps its inventory incomplete if a later search page changes during verification', async () => {
  const { transport } = fixture({ changeLastPage: true }), jobs = await run({ transport, now })
  assert.equal(jobs.length, 11)
  assert.equal(jobs[0].nativeCollectionEvidence.closingInventoryMatches, false)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})
