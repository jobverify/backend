import test from 'node:test'
import assert from 'node:assert/strict'
import { runNative } from './native.js'
import { APPLICATION, CAREERS, HOME } from './parser.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const home = '<html><body><a href="/careers">Careers</a></body></html>'
const careers = location => '<html><body><h1>Current Vacancies in Epson India - Apply Now!</h1>'
 + '<article><span itemprop="name">Position: Presales Engineer Location: ' + location + '</span>'
 + '<button aria-controls="publishedRole" data-target="#publishedRole" data-element_id="87">Details</button>'
 + '<div id="publishedRole" itemprop="text"><p>Evaluate customer requirements and prepare implementation proposals for regional sales and support teams.</p>'
 + '<a href="' + APPLICATION + '">Apply by email</a></div></article></body></html>'

const transportFor = closingLocation => {
 const calls = []
 const transport = async (url, options) => {
  const fresh = options.headers['Cache-Control'] === 'no-cache'
  calls.push({ url, fresh })
  const body = url === HOME ? home : careers(fresh ? closingLocation : 'Delhi')
  return { url, status: 200, headers: { 'content-type': 'text/html' }, body: Buffer.from(body), bodyComplete: true }
 }
 return { calls, transport }
}

test('Epson verifies the regional roster across two reads and preserves the published application', async () => {
 const { calls, transport } = transportFor('Delhi')
 const jobs = await runNative({ transport })
 assert.equal(jobs.length, 1)
 assert.equal(jobs[0].sourceDetailComplete, true)
 assert.equal(jobs[0].applyUrl, APPLICATION)
 assert.equal(jobs[0].persistenceApplicationFallbackURL, CAREERS + '#publishedRole')
 assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
 assert.deepEqual(calls, [
  { url: HOME, fresh: false }, { url: CAREERS, fresh: false },
  { url: HOME, fresh: true }, { url: CAREERS, fresh: true },
 ])
})

test('Epson rejects changed native worksites at the same public role fragment', async () => {
 const { transport } = transportFor('Mumbai')
 await assert.rejects(runNative({ transport }), /roster changed/)
})
