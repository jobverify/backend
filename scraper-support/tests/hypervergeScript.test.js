import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const officialCareersHtml = `
  <main>
    <section>
      <p>CAREERS</p>
      <h1>HyperTribe: Lead the change</h1>
      <h2>OPEN POSITIONS</h2>
      <article class="job-card">
        <h3>Full Stack Engineer</h3>
        <p><img alt="Hyperverge Job location"> Bengaluru</p>
        <p><img alt="Hyperverg Job"> Full-time</p>
        <a href="https://www.linkedin.com/jobs/view/123">Apply Now</a>
      </article>
      <article class="job-card">
        <h3>Lead - Machine Learning (NLP)</h3>
        <p><img alt="Hyperverge Job location"> Bangalore</p>
        <p><img alt="Hyperverg Job"> Full-time</p>
        <a href="https://docs.google.com/forms/d/e/example/viewform">Apply Now</a>
      </article>
      <article class="job-card">
        <h3>Product Support/Technical Intern</h3>
        <p><img alt="Hyperverge Job location"> Coimbatore</p>
        <p><img alt="Hyperverg Job"> Intern</p>
        <a href="https://www.linkedin.com/jobs/view/456">Apply Now</a>
      </article>
      <article class="job-card">
        <h3>Customer Success Manager - Vietnam</h3>
        <p><img alt="Hyperverge Job location"> Ho Chi Minh City</p>
        <p><img alt="Hyperverg Job"> Full-time</p>
        <a href="https://www.linkedin.com/jobs/view/789">Apply Now</a>
      </article>
    </section>
  </main>
`

test('HyperVerge retains supplied cards as observations while individual role details are unverified', async () => {
  const hyperverge = await import('../../scraper/hyperverge/script.js')
  const requestedUrls = []

  assert.equal(hyperverge.hasOfficialCareersSignal(officialCareersHtml), true)

  const jobs = await hyperverge.createHyperVergeScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      return officialCareersHtml
    },
  })

  assert.deepEqual(requestedUrls, [hyperverge.CAREERS_URL])
  assert.deepEqual(jobs, [])
  const { positions } = jobs.nativeCollectionEvidence
  assert.equal(positions.length, 3)
  assert.deepEqual(positions.map((position) => position.title), [
    'Full Stack Engineer',
    'Lead - Machine Learning (NLP)',
    'Product Support/Technical Intern',
  ])
  assert.equal(positions[0].authoredWorksite, 'Bengaluru')
  assert.equal(positions[1].authoredWorksite, 'Bangalore')
  assert.equal(positions[2].employmentType, 'Intern')
  assert.equal(positions[0].declaration.url, 'https://www.linkedin.com/jobs/view/123')
  assert.equal(positions[1].declaration.url, 'https://docs.google.com/forms/d/e/example/viewform')
  assert(positions.every(position => position.sourceDetailComplete === false && position.applicationUrlQualified === false))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('HyperVerge refuses to scrape when the official careers surface changes', async () => {
  const hyperverge = await import('../../scraper/hyperverge/script.js')

  await assert.rejects(
    hyperverge.createHyperVergeScraper().run({
      fetchText: async () => '<html><body>Unrelated site</body></html>',
    }),
    /official careers surface/i,
  )
})
