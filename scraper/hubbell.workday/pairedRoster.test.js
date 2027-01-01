import assert from 'node:assert/strict'
import test from 'node:test'
import { NATIVE_CONFIG, run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const root = NATIVE_CONFIG.origin + '/'
const search = root + 'search/'
const second = search + '?startrow=1'
const tenant = '<script>const cfg={"ssoCompanyId":"Hubbell"}</script>'
const listing = (index, title) => `${tenant}<span class="paginationLabel">Results ${index} - ${index} of 2</span>
  <table><tr class="data-row"><td><a class="jobTitle-link" href="/job/Test-Role/${index}/">${title}</a></td>
  <td><span class="jobLocation">Cambridge, MA, US</span></td></tr></table>
  ${index === 1 ? `<a href="${second}">Next page</a>` : ''}`

function replay({ changeSecondPage = false } = {}) {
  const requests = []
  const fetchText = async (url, options) => {
    requests.push([url, options.cache])
    if (url === NATIVE_CONFIG.home) return `<a href="${root}">Careers</a>`
    if (url === root) return `<a href="${search}">Search careers</a>`
    if (url === search) return listing(1, 'Inventory Coordinator')
    if (url === second) return listing(2, changeSecondPage && options.cache === 'no-store' ? 'New Vacancy' : 'Supply Analyst')
    assert.fail('Unexpected Hubbell request ' + url)
  }
  return { requests, fetchText }
}

test('Hubbell rereads every roster page before qualifying a scoped India zero', async () => {
  const fixture = replay()
  const jobs = await run(fixture)
  assert.deepEqual(fixture.requests, [
    [NATIVE_CONFIG.home, undefined], [root, undefined], [search, undefined], [second, undefined],
    [search, 'no-store'], [second, 'no-store'],
  ])
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('a changed second page cannot qualify Hubbell inventory even when the first page matches', async () => {
  const fixture = replay({ changeSecondPage: true })
  await assert.rejects(run(fixture), /Native inventory changed during capture/)
  assert.deepEqual(fixture.requests.at(-1), [second, 'no-store'])
})
