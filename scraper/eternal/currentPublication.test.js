import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { CURRENT_CAREERS_MODULE, CURRENT_CAREERS_URL, ZOMATO_BRAND_URL } from './currentPublication.js'

const expose = (url, body, status = 200, headers = { 'content-type': 'text/html' }) => {
  const response = new Response(body, { status, headers })
  Object.defineProperty(response, 'url', { value: url })
  return response
}
const publisher = ({ title, uri, content }) => [
  '<title>' + title + '</title><link rel="canonical" href="https://eternal.com' + uri + '">',
  '<script type="application/ld+json">{"@type":"Organization","name":"Eternal","url":"https://eternal.com"}</script>',
  '<a href="/careers">Careers</a><a href="/our-businesses/zomato">Zomato</a>',
  content,
].join('')
const careers = publisher({
  title: 'Careers - Hiring at Eternal',
  uri: '/careers',
  content: '<astro-island client="only" ssr props="{}" component-export="default" component-url="'
    + new URL(CURRENT_CAREERS_MODULE).pathname + '"></astro-island>',
})
const get = name => buildScrapers().find(item => item.name === name)

test('both registered sources stop at the original corporate access challenge', async () => {
  for (const name of ['eternal', 'zomato']) {
    const calls = []
    await assert.rejects(get(name).run({
      async fetchImpl(url, init) {
        calls.push([url, init.redirect, init.credentials])
        return expose(url, null, 200, { 'content-type': 'text/html', 'cf-mitigated': 'challenge' })
      },
    }), error => error.httpStatus === 200 && error.accessChallenge === true
      && error.failureKind === 'blocked_or_access_denied'
      && error.nativeCollectionEvidence.originalResponses[0].bodyComplete === false)
    assert.deepEqual(calls, [[CURRENT_CAREERS_URL, 'manual', 'omit']])
  }
})

test('Zomato holds when the brand page drops its explicit relationship', async () => {
  const calls = []
  await assert.rejects(get('zomato').run({
    async fetchImpl(url) {
      calls.push(url)
      const body = url === CURRENT_CAREERS_URL ? careers : publisher({
        title: 'Zomato | Eternal',
        uri: '/our-businesses/zomato',
        content: '<p>Delivery and dining products.</p>',
      })
      return expose(url, body)
    },
  }), /published Zomato and Eternal relationship changed/i)
  assert.deepEqual(calls, [CURRENT_CAREERS_URL, ZOMATO_BRAND_URL])
})

test('Eternal rejects a changed body on the exact declared careers module', async () => {
  const calls = []
  await assert.rejects(get('eternal').run({
    async fetchImpl(url) {
      calls.push(url)
      if (url === CURRENT_CAREERS_URL) return expose(url, careers)
      return expose(url, 'export default "we only accept applications through employee referrals"',
        200, { 'content-type': 'application/javascript' })
    },
  }), /published referral hiring module changed/i)
  assert.deepEqual(calls, [CURRENT_CAREERS_URL, CURRENT_CAREERS_MODULE])
})
