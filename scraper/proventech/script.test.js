import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CAREERS_ROUTE_URLS, CAREERS_URL, COMPANY, HOMEPAGE_URL, SOURCE, createProventechScraper } from './script.js'

const footer = '<footer><p>© 2026 ProvenTech Pvt. Ltd. All rights reserved.</p></footer>'
const homepage = '<title>ProvenTech</title><a href="' + CAREERS_URL + '">Career</a>' + footer
const careers = '<title>ProvenTech</title><h1>Careers at Proven Tech</h1>'
  + '<div id="join-us-main"><input id="resume-file" type="file"></div>'
  + '<h3 class="titleJob">job Opportunities</h3><div class="jobsList">'
  + '<div class="address"><h3>SAP ABAP Developer</h3><p class="mb-0">Software Engineer<br>Full Time<br>Hyderabad.</p></div>'
  + '</div>' + footer

test('Proventech registers the official public corporate and Careers URLs', () => {
  assert.equal(SOURCE, 'proventech')
  assert.equal(COMPANY, 'Proventech')
  assert.equal(HOMEPAGE_URL, 'https://proventech.in/')
  assert.equal(CAREERS_URL, 'https://proventech.in/index?temp=career')
  assert.deepEqual(CAREERS_ROUTE_URLS, [CAREERS_URL])
})

test('Proventech retains matching published cards and the shared resume declaration as observations', async () => {
  const requestedUrls = []
  const jobs = await createProventechScraper().run({
    fetchPage: async url => {
      requestedUrls.push(url)
      assert([HOMEPAGE_URL, CAREERS_URL].includes(url))
      return { status: 200, url, html: url === HOMEPAGE_URL ? homepage : careers }
    },
  })

  assert.deepEqual(requestedUrls, [HOMEPAGE_URL, CAREERS_URL, CAREERS_URL])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(readSourceObservationEvidence(jobs, SOURCE).observedVacancyCount, 1)
  const [card] = jobs.nativeCollectionEvidence.opening
  assert.equal(card.title, 'SAP ABAP Developer')
  assert.equal(card.country, 'India')
  assert.equal(card.individualApplicationUrl, null)
  assert.equal(jobs.nativeCollectionEvidence.sharedResumeDeclarationUrl, CAREERS_URL)
})

test('Proventech rejects a changed role roster and verifies no later routes', async () => {
  let reads = 0
  await assert.rejects(createProventechScraper().run({ fetchPage: async url => {
    if (url === HOMEPAGE_URL) return { status: 200, url, html: homepage }
    assert.equal(url, CAREERS_URL)
    reads += 1
    return { status: 200, url, html: reads === 1 ? careers : careers.replace('SAP ABAP Developer', 'Lead Developer') }
  } }), /role cards changed during closing/)
  assert.equal(reads, 2)
})
