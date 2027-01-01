import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { EMPLOYER_CAREERS } from './nativeInventory.js'

const portal = 'https://jobs.porsche.com'
const endpoint = 'https://porsche-beesite-production-gjb.app.beesite.de/search/'
const divisions = ['10402', '6920', '10436']
const locator = portal + '/index.php?ac=search_result&search_criterion_channel%5B%5D=12'
  + divisions.map(id => '&search_criterion_division%5B%5D=' + id).join('')
const criteria = [{ CriterionName: 'ParentOrganization', CriterionValue: divisions }]
const descriptors = ['ID', 'PositionTitle', 'PositionURI', 'ParentOrganization', 'ParentOrganizationName', 'PositionLocation.CountryName', 'PublicationChannel.Id']
const sort = { Criterion: 'PublicationStartDate', Direction: 'DESC' }

function fixture({ mutateRole = row => row } = {}) {
  const calls = [], offsets = []
  const board = '<script src="/script/meta_js.js"></script><script src="/script/standard_footer_scripts.js"></script>'
    + '<script src="/script/gjb_scripts.js"></script><div id="escapedGjbPrepareSearchCriterion">' + JSON.stringify(criteria) + '</div>'
  const sources = new Map([
    [EMPLOYER_CAREERS, ['text/html', '<h1>Discover Your Career at Porsche Engineering</h1><a href="' + locator.replaceAll('&', '&amp;') + '">Job Locator</a>']],
    [locator + '&language=2', ['text/html', board]],
    [portal + '/script/meta_js.js', ['text/javascript', 'window.globalConstants.pathJs = "assets/js/";']],
    [portal + '/script/standard_footer_scripts.js', ['text/javascript', "window.globalConstants.gjbConfigFile = 'jobboard-' + 'pag' + '.config.json';"]],
    [portal + '/script/gjb_scripts.js', ['text/javascript', 'var gjbAddress = "' + endpoint.slice(0, -'search/'.length) + '";']],
    [portal + '/assets/js/jobboard-pag.config.json', ['application/json', JSON.stringify({ configWidgetContainer: {
      defaults: { sort }, search: { parameter: { countItem: 10, matchedObjectDescriptor: { search: descriptors } } },
    } })]],
  ])
  const rows = Array.from({ length: 11 }, (_, index) => {
    const id = String(22500 + index)
    return { ID: id, PositionTitle: 'Development Engineer ' + index, PositionURI: portal + '/index.php?ac=jobad&id=' + id,
      ParentOrganization: '10402', ParentOrganizationName: 'Porsche Engineering Services GmbH', PublicationChannel: [{ Id: 12 }],
      PositionLocation: [{ CountryName: index === 0 ? 'United States of America' : 'Czech Republic' }] }
  })
  const transport = async url => {
    const closing = calls.includes(url)
    calls.push(url)
    let type, body
    if (sources.has(url)) [type, body] = sources.get(url)
    else {
      assert.ok(url.startsWith(endpoint + '?data='), 'Unexpected request ' + url)
      const query = JSON.parse(new URL(url).searchParams.get('data'))
      assert.deepEqual(query.SearchCriteria, criteria)
      assert.deepEqual(query.SearchParameters.MatchedObjectDescriptor, descriptors)
      const start = query.SearchParameters.FirstItem
      offsets.push(start)
      const page = rows.slice(start - 1, start + 9).map(row => mutateRole(structuredClone(row), closing))
      type = 'application/json'
      body = JSON.stringify({ LanguageCode: 'EN', SearchResult: { SearchResultCountAll: rows.length, SearchResultCount: page.length,
        SearchResultItems: page.map(desc => ({ MatchedObjectId: desc.ID, MatchedObjectDescriptor: desc })) } })
    }
    return { url, status: 200, headers: { 'content-type': type }, body: Buffer.from(body), bodyComplete: true }
  }
  return { calls, offsets, transport }
}

async function run(options) {
  const { calls, offsets, transport } = fixture(options)
  const provider = getScraperCatalog().find(provider => provider.source === 'porscheengineeringindia')
  const jobs = await createCatalogScraper(provider).run({ transport })
  return { jobs, calls, offsets }
}

test('Porsche Engineering verifies zero current India postings across the published engineering roster', async () => {
  const { jobs, calls, offsets } = await run()
  const evidence = readInventoryEvidence(jobs)
  assert.deepEqual([...jobs], [])
  assert.deepEqual(offsets, [1, 11, 1, 11])
  assert.equal(calls[0], EMPLOYER_CAREERS)
  assert.equal(evidence.status, 'verified-empty')
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 11)
  assert.deepEqual(jobs.nativeCollectionEvidence.publishedLocations, ['United States', 'Czechia'])
})

test('Porsche Engineering cannot certify zero with an India posting or an unknown worksite', async () => {
  for (const country of ['India', null]) {
    const { jobs } = await run({ mutateRole(row) {
      if (row.ID === '22510') row.PositionLocation[0].CountryName = country
      return row
    } })
    const evidence = readInventoryEvidence(jobs)
    assert.equal(evidence.status, 'coverage-gap')
    assert.equal(evidence.indiaFacetCount, null)
    assert.equal(evidence.lifecycleCleanupAllowed, false)
  }
})

test('Porsche Engineering rejects a foreign tenant row and a change to the final search page', async () => {
  await assert.rejects(run({ mutateRole(row) {
    row.ParentOrganizationName = 'Another Employer'
    return row
  } }), error => error.nativeEvidence?.failures.some(failure => /advertised engineering employer/.test(failure.message)))
  await assert.rejects(run({ mutateRole(row, closing) {
    if (closing && row.ID === '22510') row.PositionTitle += ' updated'
    return row
  } }), error => error.nativeEvidence?.closingInventoryMatches === false)
})
