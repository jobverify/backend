import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CAREER_PAGE_URL,
  LINKEDIN_JOBS_URL,
  buildSearchUrl,
  createChargebeeScraper,
  pageIndicatesLinkedinOnly,
} from '../../scraper/chargebee/script.js'

test('pageIndicatesLinkedinOnly recognizes Chargebee careers pages that route applicants to LinkedIn', () => {
  const html = `
    <main>
      <h1>Join us. Do good work.</h1>
      <a href="${LINKEDIN_JOBS_URL}">Explore Opportunities</a>
    </main>
  `

  assert.equal(buildSearchUrl(), CAREER_PAGE_URL)
  assert.equal(pageIndicatesLinkedinOnly(html), true)
  assert.equal(pageIndicatesLinkedinOnly('<main>No jobs here</main>'), false)
})

test('run requires a structured current publisher observation and never maps a text-only LinkedIn signal to empty success', async () => {
  const requestedUrls=[]
  await assert.rejects(createChargebeeScraper().run({fetchText:async()=> '<p>Explore our LinkedIn Jobs</p>',fetchPage:async url=>{requestedUrls.push(url);return{url,status:200,headers:{},html:'<p>Explore our LinkedIn Jobs</p>'}}}), /canonical redirect changed/)
  assert.deepEqual(requestedUrls,[CAREER_PAGE_URL])
})
