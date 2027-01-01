import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const careersShellHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Ray Business Technologies Careers - Discover a World of Opportunities</title>
  </head>
  <body>
    <h4>Search Jobs</h4>
    <h1>Careers</h1>
    <a href="/about-us/careers/current-openings">Current Openings</a>
    <p>Ray Business Technologies Pvt. Ltd. is an equal opportunities employer.</p>
    <p>Working with us is not a job. It&#39;s a journey.</p>
    <div class="panel panel-default">
      <div class="panel-heading">
        <h4>Senior AI/ML Engineer<small>Experience: 5+ Years</small></h4>
      </div>
      <div class="panel-collapse collapse">
        <div class="panel-body circle-dot black-dot">
          <p>Location: Hyderabad, India</p>
          <p>Employment Type: Full-time</p>
          <p>Apply Online or Mail your CVs to [email&#160;protected]</p>
        </div>
      </div>
    </div>
    <div class="panel panel-default">
      <div class="panel-heading">
        <h4>Dotnet Developer<small>Experience: 4-7 Years</small></h4>
      </div>
      <div class="panel-collapse collapse">
        <div class="panel-body circle-dot black-dot">
          <p>Location: Indore (Work from Office)</p>
          <p>Employment Type: Full-time</p>
          <p>Apply Online or Mail your CVs to [email&#160;protected]</p>
        </div>
      </div>
    </div>
    <div class="panel panel-default">
      <div class="panel-heading">
        <h4>Software Developer<small>Experience: 5 Years</small></h4>
      </div>
      <div class="panel-collapse collapse">
        <div class="panel-body circle-dot black-dot">
          <p>Work Location: Plano, TX (and various unanticipated client locations throughout the U.S.)</p>
          <p>Employment Type: Full-time</p>
        </div>
      </div>
    </div>
  </body>
</html>
`

const loadProviderModule = async () => {
  try {
    return await import('../../scraper/raybusinesstechnologies/provider.js')
  } catch {
    assert.fail('Expected Ray Business Technologies provider module at ../../scraper/raybusinesstechnologies/provider.js')
  }
}

const loadScriptModule = async () => {
  try {
    return await import('../../scraper/raybusinesstechnologies/script.js')
  } catch {
    assert.fail('Expected Ray Business Technologies scraper module at ../../scraper/raybusinesstechnologies/script.js')
  }
}

test('Ray Business Technologies describes the public roster and holds incomplete worksite coverage', async () => {
  const providerModule = await loadProviderModule()
  const scriptModule = await loadScriptModule()

  assert.equal(providerModule.provider.companyCareerPage, 'https://raybiztech.com/about-us/careers/current-openings')
  assert.equal(providerModule.provider.paginationStrategy, 'paired-first-party-accordion-list')
  assert.equal(providerModule.provider.zeroResultPolicy, 'coverage-gap')
  assert.equal(providerModule.provider.lifecycleCleanupAllowed, false)

  assert.equal(scriptModule.SOURCE, providerModule.provider.source)
  assert.equal(scriptModule.COMPANY, providerModule.provider.companyName)
  assert.equal(scriptModule.CAREERS_URL, providerModule.provider.companyCareerPage)
  assert.deepEqual(scriptModule.PROVIDER_METADATA, providerModule.provider)
})

test('Ray Business Technologies uses authored worksites and leaves unpublished employment types unknown', async () => {
  const ray = await loadScriptModule()
  const description = 'Build and maintain application integrations for sales and support. Coordinate requirements with a delivery team, review deployment plans, and support existing application services in Hyderabad.'
  const panel = (fragment, title, worksite) => `
    <div class="panel-default">
      <h4><a href="#${fragment}" data-toggle="collapse">${title}</a></h4>
      <div class="panel-collapse" id="${fragment}"><div class="panel-body">
        ${worksite}<p>${description}</p>
        <a href="/about-us/careers/apply-online">Apply Online</a>
      </div></div>
    </div>`
  const html = `
    <head><title>Ray Business Technologies Careers - Discover a World of Opportunities</title></head>
    <body><p>Ray Business Technologies Pvt. Ltd. is an equal opportunities employer.</p>
      <section id="careersSection"><div id="accordion" class="panel-group">
        ${panel('integrations', 'Integrations Developer', '<p>Location: Hyderabad &amp; Philippines</p><p>Experience: 4+ years</p>')}
        ${panel('support', 'Support Developer', '')}
      </div></section>
    </body>`
  const replies = []
  const jobs = await ray.run({
    fetchImpl: async (url, request) => {
      replies.push(url)
      assert.equal(request.method, 'GET')
      return Object.defineProperty(new Response(html, { headers: { 'Content-Type': 'text/html' } }), 'url', { value: url })
    },
  })

  assert.deepEqual(replies, [ray.CAREERS_URL, ray.CAREERS_URL])
  assert.equal(jobs.length, 1)
  assert.deepEqual(jobs[0].locations, ['Hyderabad, India'])
  assert.equal(jobs[0].jobId, 'integrations-developer-hyderabad-india-philippines')
  assert.equal(jobs[0].sourceNativeLocations[1].country, 'Philippines')
  assert.equal(jobs[0].employmentType, null)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.deepEqual(jobs.nativeCollectionEvidence.unresolvedRoles.map(role => role.title), ['Support Developer'])
  assert.equal(readInventoryEvidence(jobs)?.status, 'coverage-gap')
})

test('Ray Business Technologies validates the verified careers shell and extracts public India openings', async () => {
  const ray = await loadScriptModule()

  assert.equal(ray.hasOfficialCareersShellSignal(careersShellHtml), true)
  assert.equal(ray.hasTrustworthyPublicJobsSignal(careersShellHtml), true)
  assert.deepEqual(
    ray.extractJobs(careersShellHtml).map((job) => [job.title, job.location, job.jobId, job.applyUrl]),
    [
      [
        'Senior AI/ML Engineer',
        'Hyderabad, India',
        'senior-ai-ml-engineer-hyderabad-india',
        'https://raybiztech.com/about-us/careers/apply-online',
      ],
      [
        'Dotnet Developer',
        'Indore, India',
        'dotnet-developer-indore-india',
        'https://raybiztech.com/about-us/careers/apply-online',
      ],
    ],
  )

  const jobs = await ray.run({
    fetchText: async (url) => {
      assert.equal(url, ray.CAREERS_URL)
      return careersShellHtml
    },
  })

  assert.equal(jobs.length, 2)
  assert.deepEqual(
    jobs.map((job) => [job.title, job.location, job.companyCareerPage, job.companyDomain, job.atsPlatform]),
    [
      [
        'Senior AI/ML Engineer',
        'Hyderabad, India',
        'https://raybiztech.com/about-us/careers/current-openings',
        'raybiztech.com',
        'official-company-careers',
      ],
      [
        'Dotnet Developer',
        'Indore, India',
        'https://raybiztech.com/about-us/careers/current-openings',
        'raybiztech.com',
        'official-company-careers',
      ],
    ],
  )
})

test('Ray Business Technologies fails closed if the verified shell drifts or openings disappear', async () => {
  const ray = await loadScriptModule()

  await assert.rejects(
    ray.run({
      fetchText: async () => '<html><body><h1>Jobs</h1></body></html>',
    }),
    /trusted first-party surface/i,
  )

  await assert.rejects(
    ray.run({
      fetchText: async () => `
        <!doctype html>
        <html>
          <head>
            <title>Ray Business Technologies Careers - Discover a World of Opportunities</title>
          </head>
          <body>
            <h4>Search Jobs</h4>
            <h1>Careers</h1>
            <a href="/about-us/careers/current-openings">Current Openings</a>
            <p>Working with us is not a job. It&#39;s a journey.</p>
          </body>
        </html>
      `,
    }),
    /public accordion openings/i,
  )
})
