import assert from 'node:assert/strict'
import test from 'node:test'

import { EMPLOYER_URL, FIRST_PARTY_ROOT_URL, LISTING_URL, run } from './script.js'

const home = `<html><title>TaxBuddy</title><main>TaxBuddy</main><script type="application/ld+json">${JSON.stringify({
  '@type': 'Organization', name: 'Taxbuddy', url: FIRST_PARTY_ROOT_URL, sameAs: [EMPLOYER_URL],
})}</script></html>`
const identity = '<h1>TaxBuddy.com</h1><main data-semaphore-content-urn="urn:li:organization:14564264">'
  + '<a data-tracking-control-name="about_website" href="https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Ftaxbuddy.com">TaxBuddy</a></main>'

function replay(pages) {
  const calls = []
  const result = run({ fetchImpl: async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert(pages.has(url), 'An undeclared search was requested')
    const response = new Response(pages.get(url), { status: 200, headers: { 'content-type': 'text/html' } })
    return Object.defineProperty(response, 'url', { value: url })
  } })
  return { result, calls }
}

test('TaxBuddy verifies current structured employer identity without guessing a recruiting search', async () => {
  const { result, calls } = replay(new Map([[FIRST_PARTY_ROOT_URL, home], [EMPLOYER_URL, identity]]))
  await assert.rejects(result, error => {
    assert.equal(error.linkedEmployerEvidence.organizationId, '14564264')
    assert.equal(error.linkedEmployerEvidence.listingDeclared, false)
    assert.equal(error.linkedEmployerEvidence.observedIndiaSearchEmpty, null)
    assert.equal(error.inventoryEvidence.reportedTotal, null)
    return true
  })
  assert.deepEqual(calls, [FIRST_PARTY_ROOT_URL, EMPLOYER_URL])
})

test('TaxBuddy retains an explicitly declared scoped no-match search without establishing a company total', async () => {
  const declared = `${identity}<a href="${LISTING_URL.replace('&', '&amp;')}">See TaxBuddy jobs in India</a>`
  const empty = '<h1>We couldn’t find a match for Jobs jobs in India</h1><input name="f_C" value="14564264" checked>'
  const { result, calls } = replay(new Map([[FIRST_PARTY_ROOT_URL, home], [EMPLOYER_URL, declared], [LISTING_URL, empty]]))
  await assert.rejects(result, error => {
    assert.equal(error.linkedEmployerEvidence.listingDeclared, true)
    assert.equal(error.linkedEmployerEvidence.observedIndiaSearchEmpty, true)
    assert.equal(error.inventoryEvidence.reportedTotal, null)
    assert.equal(error.inventoryEvidence.lifecycleCleanupAllowed, false)
    return true
  })
  assert.deepEqual(calls, [FIRST_PARTY_ROOT_URL, EMPLOYER_URL, LISTING_URL])
})

test('TaxBuddy stops on an observed HTTP 429 without consuming the denial body', async () => {
  let calls = 0
  let bodies = 0
  await assert.rejects(run({ fetchImpl: async url => {
    calls++
    return { url, status: 429, headers: new Headers({ 'retry-after': '120' }), text: async () => { bodies++; return '' } }
  } }), error => {
    assert.equal(error.status, 429)
    assert.equal(error.abortRetries, true)
    assert.equal(error.retainedResponses[0].retryAfter, '120')
    assert.equal(error.inventoryEvidence.reportedTotal, null)
    return true
  })
  assert.equal(calls, 1)
  assert.equal(bodies, 0)
})
