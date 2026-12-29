import assert from 'node:assert/strict'
import test from 'node:test'
import { runCurrentDrLal } from './currentNative.js'

import {
  CAREER_PAGE_URL,
  createDrLalPathlabsScraper,
  validateNoOpeningsPage,
} from './script.js'

test('the current native reader stops at an upstream access challenge', async () => {
  for (const header of ['cf-mitigated', 'x-amzn-waf-action']) {
    const requests = []
    const fetchImpl = async (url, init) => {
      requests.push(url)
      assert.equal(init.credentials, 'omit')
      assert.equal(init.method, 'GET')
      const response = new Response(null, { status: 200, headers: { [header]: 'challenge' } })
      Object.defineProperty(response, 'url', { value: url })
      return response
    }

    await assert.rejects(runCurrentDrLal({ fetchImpl }), {
      accessChallenge: true,
      httpStatus: 200,
      failureKind: 'blocked_or_access_denied',
      abortRetries: true,
      lifecycleCleanupAllowed: false,
    })
    assert.deepEqual(requests, [CAREER_PAGE_URL])
  }
})

const applicationOnlyPage = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Submit Your CV to Dr Lal PathLabs</title>
      <link rel="canonical" href="https://www.lalpathlabs.com/career/submit-your-cv" />
    </head>
    <body>
      <main>
        <h2>Find a Job &amp; Grow Your Career</h2>
        <form>
          <label>Attach your Updated Resume, Max size 2MB*</label>
          <button type="submit">Submit</button>
        </form>
      </main>
    </body>
  </html>
`

test('historical application-only markup is not proof of a current empty vacancy inventory', async () => {
  const scraper = createDrLalPathlabsScraper()

  assert.equal(CAREER_PAGE_URL, 'https://www.lalpathlabs.com/career/submit-your-cv')
  assert.equal(validateNoOpeningsPage(applicationOnlyPage), true)

  await assert.rejects(scraper.run({fetchText:async()=>applicationOnlyPage}),/Original HTTP metadata is required/)
})
