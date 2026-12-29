import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const fixturesDir = new URL('../../scraper/jmbaxiheavy/fixtures/current-20261222/', import.meta.url)

const readFixture = (name) => readFileSync(new URL(name, fixturesDir), 'utf8')

const homepageHtml = readFixture('page-1.html')
const careersHtml = readFixture('page-2.html')
const jobSearchHtml = readFixture('page-3.html')
const jobListHtml = readFixture('page-4.html')
const jobListResponse = JSON.parse(readFixture('job-list-empty.json'))

const loadModule = async () => {
  try {
    return await import('../../scraper/jmbaxiheavy/script.js')
  } catch {
    assert.fail('Expected JM Baxi Heavy scraper module at ../../scraper/jmbaxiheavy/script.js')
  }
}

test('JM Baxi Heavy keeps the verified first-party careers surface constants pinned', async () => {
  const jmBaxiHeavy = await loadModule()
  const revisedHomepageHtml = homepageHtml.replace("Here's to creating opportunities.", "India's maritime and trade landscape")
  const alternateJobListTitle = jobListHtml.replace(/<title>\s*Job List \| J M Baxi\s*<\/title>/i, '<title>Job Search | J M Baxi</title>')
  assert.notEqual(revisedHomepageHtml, homepageHtml)
  assert.notEqual(alternateJobListTitle, jobListHtml)

  assert.equal(jmBaxiHeavy.SOURCE, 'jmbaxiheavy')
  assert.equal(jmBaxiHeavy.COMPANY, 'JM Baxi Heavy')
  assert.equal(jmBaxiHeavy.HOMEPAGE_URL, 'https://www.jmbaxi.com/')
  assert.equal(jmBaxiHeavy.CAREERS_URL, 'https://www.jmbaxi.com/career/')
  assert.equal(jmBaxiHeavy.JOB_SEARCH_URL, 'https://www.jmbaxi.com/career/job-search.html')
  assert.equal(
    jmBaxiHeavy.JOB_LIST_URL,
    'https://www.jmbaxi.com/career/job-list.html?home_action=home_search&home_department=Engineering',
  )
  assert.equal(jmBaxiHeavy.JOB_LIST_POST_URL, jmBaxiHeavy.JOB_LIST_URL)
  assert.equal(
    jmBaxiHeavy.RESUME_SUBMIT_URL,
    'https://jmbone.darwinbox.in/ms/candidate/careers/others?apply=1',
  )
  assert.equal(jmBaxiHeavy.hasOfficialHomepageSignal(homepageHtml), true)
  assert.equal(jmBaxiHeavy.hasOfficialHomepageSignal(revisedHomepageHtml), true)
  assert.equal(jmBaxiHeavy.hasCareersPageSignal(careersHtml), true)
  assert.equal(jmBaxiHeavy.hasJobSearchPageSignal(jobSearchHtml), true)
  assert.equal(jmBaxiHeavy.hasJobListShellSignal(jobListHtml), true)
  assert.equal(jmBaxiHeavy.hasJobListShellSignal(alternateJobListTitle), true)
  assert.equal(jmBaxiHeavy.isVerifiedNoJobsResponse(jobListResponse), true)
})

test('JM Baxi Heavy scraper returns no jobs while the verified first-party job board stays empty', async () => {
  const jmBaxiHeavy = await loadModule()
  const requested = []

  const jobs = await jmBaxiHeavy.createJmBaxiHeavyScraper().run({
    fetchText: async (url) => {
      requested.push({ method: 'GET', url })

      if (url === jmBaxiHeavy.HOMEPAGE_URL) return homepageHtml
      if (url === jmBaxiHeavy.CAREERS_URL) return careersHtml
      if (url === jmBaxiHeavy.JOB_SEARCH_URL) return jobSearchHtml
      if (url === jmBaxiHeavy.JOB_LIST_URL) return jobListHtml

      throw new Error(`Unexpected GET URL: ${url}`)
    },
    fetchJson: async (url, options = {}) => {
      requested.push({ method: options.method || 'GET', url, options })

      assert.equal(url, jmBaxiHeavy.JOB_LIST_POST_URL)
      assert.equal(options.method, 'POST')
      assert.equal(options.headers['X-Requested-With'], 'XMLHttpRequest')
      assert.equal(options.headers.Referer, jmBaxiHeavy.JOB_LIST_URL)
      assert.equal(options.body, 'action=joblist&search_by_text=&selectedDepartmentOpt%5B%5D=Engineering&page=1')

      return jobListResponse
    },
  })

  assert.equal(requested.length, 5)
  assert.deepEqual(requested.slice(0, 4), [
    { method: 'GET', url: jmBaxiHeavy.HOMEPAGE_URL },
    { method: 'GET', url: jmBaxiHeavy.CAREERS_URL },
    { method: 'GET', url: jmBaxiHeavy.JOB_SEARCH_URL },
    { method: 'GET', url: jmBaxiHeavy.JOB_LIST_URL },
  ])
  assert.equal(requested[4].method, 'POST')
  assert.equal(requested[4].url, jmBaxiHeavy.JOB_LIST_POST_URL)
  assert.deepEqual(jobs, [])
})

test('JM Baxi Heavy fails closed if the first-party job board starts returning public postings', async () => {
  const jmBaxiHeavy = await loadModule()

  await assert.rejects(
    jmBaxiHeavy.createJmBaxiHeavyScraper().run({
      fetchText: async (url) => {
        if (url === jmBaxiHeavy.HOMEPAGE_URL) return homepageHtml
        if (url === jmBaxiHeavy.CAREERS_URL) return careersHtml
        if (url === jmBaxiHeavy.JOB_SEARCH_URL) return jobSearchHtml
        if (url === jmBaxiHeavy.JOB_LIST_URL) return jobListHtml
        throw new Error(`Unexpected GET URL: ${url}`)
      },
      fetchJson: async () => ({
        ...jobListResponse,
        jobshtml: '<div class="job-card"><a href="/career/job-details.html?id=jm-001">Engineering Manager</a></div>',
        totalPages: 1,
        totalRecords: 1,
      }),
    }),
    /public job postings/i,
  )
})
