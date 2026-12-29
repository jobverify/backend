import test from 'node:test'
import assert from 'node:assert/strict'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { CAREERS_URL, EMPLOYER_URL, PROFILE_URL } from './script.js'

const careers = [
  '<link rel="canonical" href="' + CAREERS_URL + '">',
  '<meta property="og:title" content="Join Our Team: Synup Careers | Synup">',
  '<h1>Join us</h1><h2>Careers at Synup</h2>',
  ...Array.from({ length: 2 }, () => '<a href="' + EMPLOYER_URL + '">SEE OPEN POSITIONS</a>'),
].join('')
const company = [
  '<link rel="canonical" href="' + PROFILE_URL + '">',
  '<h1>Synup</h1><div data-semaphore-content-urn="urn:li:organization:9322483"></div>',
  '<a data-tracking-control-name="about_website" href="https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Fsynup.com%2F">Website</a>',
  '<a href="https://www.linkedin.com/jobs/search/">Jobs</a>',
].join('')
const response = (url, body, status = 200, headers = {}) => {
  const result = new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } })
  Object.defineProperty(result, 'url', { value: url })
  return result
}
const registered = () => buildScrapers().find(item => item.name === 'synup')

test('the registered Synup source follows only the exact published employer profile redirect', async () => {
  const calls = []
  const source = registered()
  assert.equal(source.provider.verifiedIndiaJobCount, null)
  assert.equal(source.provider.lifecycleCleanupAllowed, false)
  await assert.rejects(source.run({
    async fetchImpl(url, init) {
      calls.push([url, init.redirect, init.credentials])
      if (url === CAREERS_URL) return response(url, careers)
      if (url === EMPLOYER_URL) return response(url, null, 301, { location: PROFILE_URL })
      assert.equal(url, PROFILE_URL)
      return response(url, company)
    },
  }), error => {
    assert.equal(error.failureKind, 'coverage_gap')
    assert.equal(error.inventoryEvidence.status, 'coverage-gap')
    assert.equal(error.inventoryEvidence.indiaFacetCount, null)
    assert.equal(error.lifecycleCleanupAllowed, false)
    assert.deepEqual(error.retainedResponses.map(row => [row.status, row.bodyComplete]), [[200, true], [301, false], [200, true]])
    assert.equal(error.linkedEmployerEvidence.organizationId, '9322483')
    return true
  })
  assert.deepEqual(calls, [CAREERS_URL, EMPLOYER_URL, PROFILE_URL].map(url => [url, 'manual', 'omit']))
})

test('the declared Synup Jobs route preserves a challenge or changed redirect and stops', async () => {
  const cases = [
    [() => response(EMPLOYER_URL, null, 200, { 'cf-mitigated': 'challenge' }),
      error => error.httpStatus === 200 && error.accessChallenge === true
        && error.failureKind === 'blocked_or_access_denied'],
    [() => response(EMPLOYER_URL, null, 301, { location: 'https://www.linkedin.com/company/other-company' }),
      error => error.httpStatus === 301 && error.responseUrl === EMPLOYER_URL],
  ]
  for (const [reply, expected] of cases) {
    const calls = []
    await assert.rejects(registered().run({
      async fetchImpl(url) {
        calls.push(url)
        return url === CAREERS_URL ? response(url, careers) : reply()
      },
    }), expected)
    assert.deepEqual(calls, [CAREERS_URL, EMPLOYER_URL])
  }
})
