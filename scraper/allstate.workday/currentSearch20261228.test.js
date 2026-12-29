import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { extractSearchConfiguration, JOBS_SEARCH_URL, run } from './script.js'

const html = gunzipSync(readFileSync(new URL('./test-data/current-search-20261228.html.gz', import.meta.url))).toString('utf8')
const select2Url = 'https://www.allstate.jobs/wp-content/plugins/cws/js/select2.min.js?ver=e9b04e27edc6865caae726bd70917d87'

test('Allstate December 28 search binds the existing public Workday India feed', () => {
  assert.deepEqual(extractSearchConfiguration(html), {
    apiBaseUrl: 'https://jobsapi-internal.m-cloud.io/api/',
    organizationId: '2030',
    filters: ['ats_portalid:Workday-MuleAPI-External', 'is_internal:allstate_careers'],
    limit: 10,
  })
})

test('Allstate rejects mixed deployments and added executable declarations', () => {
  const mixed = html.replace(select2Url, select2Url.replace('e9b04e27edc6865caae726bd70917d87', '3017a4a7df3165c891a4adae80f1e0c8'))
  const injected = html.replace('</body>', '<script>CWS.jobs.set_options({org_id:"9999"})</script></body>')
  for (const altered of [mixed, injected]) {
    assert.notEqual(altered, html)
    assert.throws(() => extractSearchConfiguration(altered), /public search program execution binding changed/)
  }
})

test('Allstate still requires the active India filter', () => {
  const altered = html.replace('value="India"', 'value="Canada"')
  assert.notEqual(altered, html)
  assert.throws(() => extractSearchConfiguration(altered), /active India search surface changed/)
})

test('Allstate checks the current client bytes before requesting the native feed', async () => {
  const requests = []
  await assert.rejects(run({
    fetchText: async url => {
      requests.push(url)
      return html
    },
    fetchJsonpText: async url => {
      requests.push(url)
      return '/* changed client */'
    },
  }), /current search client changed/)
  assert.deepEqual(requests, [JOBS_SEARCH_URL, select2Url])
})
