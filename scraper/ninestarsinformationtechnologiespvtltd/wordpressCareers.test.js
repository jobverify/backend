import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { HOMEPAGE_URL, run } from './script.js'
import { WORDPRESS_CAREERS_URL } from './wordpressCareers.js'

const CLIENT = 'https://www.ninestarsglobal.com/wp-content/themes/ninestars-v9/assets/js/app.js?ver=1.0.25'
const TITLE = 'Creative/Graphic Designer'
const legal = '<footer><p>Ninestars Information Technologies Private Limited</p></footer>'
const page = (url, title, content) => `<html><head><title>${title}</title><link rel="canonical" href="${url}">
  <meta property="og:url" content="${url}"><script src="${CLIENT}"></script></head><body>${content}${legal}</body></html>`
const homepage = page(HOMEPAGE_URL, 'Ninestars | AI-Powered Automation for Life Sciences and Enterprise',
  `<nav><a href="${WORDPRESS_CAREERS_URL}">Career</a></nav>`)
const careerPage = contents => page(WORDPRESS_CAREERS_URL, 'Career | Ninestars',
  `<main><section id="open-positions"><h2>Open Positions</h2>${contents}</section></main>`)
const card = ({ location = 'Bengaluru', id = 'creative-graphic-designer', hidden = false } = {}) =>
  `<article${hidden ? ' class="hidden"' : ''} data-job><h3>${TITLE}</h3><p>${location} · 1-3 Years · Full-Time</p>
    <button type="button" data-toggle-job>View details</button>
    <div class="hidden" data-job-details>
      <div><p>Prepare digital and print campaign assets.</p></div>
      <div><p>Responsibilities</p><p>Produce graphics and presentations.</p></div>
      <div><p>Skills</p><p>Figma, Adobe Photoshop</p></div>
      <div><p>Education</p><p>Design degree (preferred)</p></div>
      <div><p>Preferred</p><p>Experience working across teams.</p></div>
    </div>
    <button type="button" data-apply data-job-id="${id}" data-job-title="${TITLE}" data-job-location="${location}">Apply Now</button>
  </article>`

const replay = packets => {
  const seen = []
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    const packet = packets[seen.length]
    seen.push(url)
    assert.equal(url, packet?.[0])
    const response = new Response(packet[1], { status: packet[2] ?? 200, headers: { 'Content-Type': 'text/html' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  return { seen, fetchImpl }
}

test('Ninestars verifies one current Bengaluru role and preserves its full authored criteria', async () => {
  const listing = careerPage(card() + card({ location: 'Bengaluru', hidden: true }))
  const transport = replay([[HOMEPAGE_URL, homepage], [WORDPRESS_CAREERS_URL, listing], [WORDPRESS_CAREERS_URL, listing]])
  const jobs = await run(transport)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceExperienceRequired, '1-3 Years')
  assert.equal(jobs[0].sourceEmploymentType, 'Full-Time')
  assert.deepEqual(jobs[0].requiredSkills, ['Figma', 'Adobe Photoshop'])
  assert.match(jobs[0].sourceDescription, /Prepare digital and print campaign assets/)
  assert.match(jobs[0].sourceDescription, /Produce graphics and presentations/)
  assert.match(jobs[0].preferredQualification, /Design degree \(preferred\)/)
  assert.match(jobs[0].preferredQualification, /Experience working across teams/)
  assert.equal(jobs[0].minimumQualification, null)
  assert.equal(jobs[0].applicationUrlIsGeneric, true)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.deepEqual(transport.seen, [HOMEPAGE_URL, WORDPRESS_CAREERS_URL, WORDPRESS_CAREERS_URL])
})

test('Ninestars holds a location with unverified India scope', async () => {
  const listing = careerPage(card({ location: 'Remote' }))
  const transport = replay([[HOMEPAGE_URL, homepage], [WORDPRESS_CAREERS_URL, listing], [WORDPRESS_CAREERS_URL, listing]])
  const jobs = await run(transport)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs.nativeCollectionEvidence.heldNativeRecords[0].location, 'Remote')
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
})

test('Ninestars rejects a conflicting job title in the displayed card and authored role attributes', async () => {
  const listing = careerPage(card().replace(`data-job-title="${TITLE}"`, 'data-job-title="Stale opening"'))
  const transport = replay([[HOMEPAGE_URL, homepage], [WORDPRESS_CAREERS_URL, listing]])
  await assert.rejects(run(transport), /publication ID conflicts/i)
  assert.deepEqual(transport.seen, [HOMEPAGE_URL, WORDPRESS_CAREERS_URL])
})

test('Ninestars rejects authored criteria that change between the paired reads', async () => {
  const listing = careerPage(card())
  const closing = listing.replace('Prepare digital and print campaign assets.', 'A changed criterion.')
  const transport = replay([[HOMEPAGE_URL, homepage], [WORDPRESS_CAREERS_URL, listing], [WORDPRESS_CAREERS_URL, closing]])
  await assert.rejects(run(transport), /cards changed between opening and closing/i)
})

test('Ninestars stops at an access challenge on the declared WordPress career page', async () => {
  const challenge = '<html><head><title>Just a moment</title></head><body>Verification</body></html>'
  const transport = replay([[HOMEPAGE_URL, homepage], [WORDPRESS_CAREERS_URL, challenge]])
  await assert.rejects(run(transport), error => error.status === 200 && error.accessChallenge === true)
  assert.deepEqual(transport.seen, [HOMEPAGE_URL, WORDPRESS_CAREERS_URL])
})
