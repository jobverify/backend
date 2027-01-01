import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
import { readIndiaOfficeRelationship } from '../../scraper/ncsitechnologiespvtltd/currentIndia.js'

const loadModule = async () => {
  try {
    return await import('../../scraper/ncsitechnologiespvtltd/script.js')
  } catch {
    assert.fail('Expected NCSI Technologies Pvt Ltd scraper module at ../../scraper/ncsitechnologiespvtltd/script.js')
  }
}

const verifiedCareersHtml = `
<!doctype html>
<html>
  <head>
    <title>NCS Careers and Jobs | Working at NCS | NCS India</title>
    <link rel="canonical" href="https://www.ncs.co/en-in/careers/">
  </head>
  <body>
    <a href="https://careers.in.ncs-i.com/ncsi/jobslist">View all jobs</a>
  </body>
</html>
`

const officesHtml = `
  <head>
    <title>NCS Regional Offices - Locations &amp; Contact | NCS IN</title>
    <link rel="canonical" href="https://www.ncs.co/en-in/about-us/regional-offices/">
  </head>
  <body><div class="office">
    <h3>NCS India</h3><p>NCSI Technologies (India) Private Limited, Pune-411057, India</p>
  </div></body>
`

const incapsulaIncidentHtml = 'Request unsuccessful. Incapsula incident ID: 742000230051442402-35943808254739916'
const incapsulaResourceShellHtml = `
<html style="height:100%">
  <head>
    <META NAME="ROBOTS" CONTENT="NOINDEX, NOFOLLOW">
    <script type="text/javascript" src="/_Incapsula_Resource?SWUDNSAI=31"></script>
  </head>
</html>
`

test('NCSI recognizes the official India careers handoff and holds an incomplete text replay', async () => {
  const ncsi = await loadModule()

  assert.equal(ncsi.SOURCE, 'ncsitechnologiespvtltd')
  assert.equal(ncsi.CAREERS_URL, 'https://www.ncs.co/en-in/careers/')
  assert.equal(ncsi.hasVerifiedCareersPageSignal(verifiedCareersHtml), true)
  assert.equal(ncsi.hasVerifiedCareersPageSignal('<title>NCSI Careers</title><h1>Join our renowned team</h1>'), false)

  const jobs = await ncsi.createNcsitechnologiespvtltdScraper().run({
    fetchText: async url => {
      assert.equal(url, ncsi.CAREERS_URL)
      return verifiedCareersHtml
    },
  })

  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs)?.status, 'coverage-gap')
})

test('NCSI requires the official Pune office to identify the Indian recruiting entity', () => {
  assert.equal(readIndiaOfficeRelationship(officesHtml),
    'NCS India NCSI Technologies (India) Private Limited, Pune-411057, India')
  assert.throws(() => readIndiaOfficeRelationship(officesHtml.replace('NCSI Technologies (India) Private Limited', 'Network Consulting Services, Inc.')),
    { failureKind: 'coverage_gap' })
})

test('NCSI classifies the current Incapsula incident page as blocked access', async () => {
  const ncsi = await loadModule()

  assert.equal(ncsi.hasIncapsulaIncidentSignal(incapsulaIncidentHtml), true)
  assert.equal(ncsi.hasIncapsulaIncidentSignal(incapsulaResourceShellHtml), true)

  const jobs = await ncsi.createNcsitechnologiespvtltdScraper({
    now: () => '2026-09-14T00:00:00.000Z',
  }).run({
    fetchText: async () => incapsulaResourceShellHtml,
  })

  assert.deepEqual(jobs, [])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence?.status, 'coverage-gap')
  assert.equal(evidence?.surface, ncsi.CAREERS_URL)
  assert.equal(evidence?.firstParty, false)
  assert.equal(evidence?.listingComplete, false)
})
