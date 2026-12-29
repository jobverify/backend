import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { BOARD_URL, API_URL, LEGAL_EMPLOYER } from './native.js'

const ENTRY = 'https://www.ultraviolette.com/careers'
const CHUNK = 'https://www.ultraviolette.com/_next/static/chunks/pages/careers-c0ffee.js'
const publisher = '<html><body><script src="/_next/static/chunks/pages/careers-c0ffee.js"></script></body></html>'
const chunk = 'rec_embed_js.load({widget_id:"rec_job_listing_div",page_name:"Careers",source:"CareerSite",site:"https://ultraviolette.zohorecruit.in"});'
const attribute = value => JSON.stringify(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
const board = (layout, jobs) => '<html><head><meta property="og:site_name" content="' + LEGAL_EMPLOYER + '"></head><body>'
  + '<input id="pageJson" value="' + attribute({ detail: { section: { header: { links: [{ linkurl: ENTRY + '/' }] },
    data: [{ blocktype: 'jobs', isenabled: true, layout }] } } }) + '">'
  + '<input id="jobs" value="' + attribute(jobs) + '"></body></html>'

async function registeredAttempt(t, layout, boardJobs) {
  const matches = getScraperCatalog().filter(provider => provider.source === 'ultravioletteautomotive')
  assert.equal(matches.length, 1)
  const provider = matches[0]
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.companyCareerPage, ENTRY)
  assert.equal(provider.modulePath, path.resolve('scraper/ultravioletteautomotive/script.js'))
  const pages = new Map([[ENTRY, publisher], [CHUNK, chunk], [BOARD_URL, board(layout, boardJobs)],
    [API_URL, JSON.stringify({ code: 'success', info: { page_name: 'Careers', layout: 1 }, data: [] })]])
  const calls = [], originalFetch = globalThis.fetch
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input)
    calls.push(url)
    assert(pages.has(url), 'No undeclared request: ' + url)
    assert.equal(init.method, undefined)
    assert.equal(init.redirect, undefined)
    assert.equal(init.credentials, undefined)
    assert(init.signal instanceof AbortSignal)
    assert.deepEqual(Object.fromEntries(new Headers(init.headers)), { accept: 'text/html,application/json', 'user-agent': 'Jobverify/1.0' })
    return Object.defineProperty(new Response(pages.get(url), { status: 200 }), 'url', { value: url })
  }
  let error
  try { await createCatalogScraper(provider).run({ signal: new AbortController().signal }) }
  catch (caught) { error = caught }
  finally {
    globalThis.fetch = originalFetch
    t.diagnostic(JSON.stringify({ fixtureScope: 'Synthetic request-order control; not current inventory evidence', calls }))
  }
  return { error, calls }
}

test('registered unsupported board layout stops before the native API request', async t => {
  const result = await registeredAttempt(t, 2, [])
  assert.match(result.error?.message ?? '', /^Ultraviolette native contract: unreviewed board jobs layout$/)
  assert.deepEqual(result.calls, [ENTRY, CHUNK, BOARD_URL])
})

test('registered supported board layout still fetches API and enforces exact embedded ID parity', async t => {
  const result = await registeredAttempt(t, 1, [{ id: 'synthetic-board-only-id' }])
  assert.match(result.error?.message ?? '', /^Ultraviolette native contract: API\/embedded complete board ID mismatch$/)
  assert.deepEqual(result.calls, [ENTRY, CHUNK, BOARD_URL, API_URL])
})
