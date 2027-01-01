import { createFirstPartyHTMLScraper } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { nativeCountryName, oneNative, requireNative } from '../../scraper-support/shared/nativeJobPosting.js'
import { decode, document } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { PORSCHE_ENGINEERING_INDIA_CATALOG as provider } from './catalog.js'

export const EMPLOYER_CAREERS = 'https://www.porscheengineering.com/en/peg/career/'
const PORTAL = 'https://jobs.porsche.com'
const SEARCH = 'https://porsche-beesite-production-gjb.app.beesite.de/search/'
const META = PORTAL + '/script/meta_js.js'
const FOOTER = PORTAL + '/script/standard_footer_scripts.js'
const PUBLISHER_CLIENT = PORTAL + '/script/gjb_scripts.js'
const SETTINGS = PORTAL + '/assets/js/jobboard-pag.config.json'
const DIVISIONS = new Map([
  ['10402', 'Porsche Engineering Services GmbH'],
  ['6920', 'Porsche Engineering Group GmbH'],
  ['10436', 'Porsche Engineering Services North America, Inc.'],
])
const countryAliases = new Map([['Czech Republic', 'Czechia'], ['United States of America', 'United States']])
const PAGE_SIZE = 10
const MAX_POSTINGS = 1000
const ensure = (condition, message) => requireNative(condition, 'Porsche Engineering Job Locator: ' + message)

function isEngineeringLocator(url) {
  const params = url.searchParams
  const divisions = params.getAll('search_criterion_division[]')
  return url.origin === PORTAL && url.pathname === '/index.php' && !url.username && !url.password
    && params.size === DIVISIONS.size + 2 && params.get('ac') === 'search_result'
    && params.get('search_criterion_channel[]') === '12' && divisions.length === DIVISIONS.size
    && [...DIVISIONS.keys()].every(id => divisions.includes(id))
}

function createSourceConfig() {
  const scripts = [META, FOOTER, PUBLISHER_CLIENT]
  let locator, criteria, parameters, sort
  const listingURL = start => {
    const url = new URL(SEARCH)
    url.searchParams.set('data', JSON.stringify({ LanguageCode: 'EN',
      SearchParameters: { FirstItem: start, CountItem: PAGE_SIZE, Sort: [sort], MatchedObjectDescriptor: parameters },
      SearchCriteria: criteria }))
    return url.href
  }

  const handoffs = [
    { url: EMPLOYER_CAREERS, verify(html) {
      const doc = document(html)
      ensure(doc.nodes(n => n.tag === 'h1' && doc.text(n) === 'Discover Your Career at Porsche Engineering').length === 1,
        'the engineering company careers identity changed')
      const links = doc.nodes(n => n.tag === 'a' && URL.canParse(n.attrs.href, EMPLOYER_CAREERS) && doc.text(n) === 'Job Locator')
        .map(n => new URL(n.attrs.href, EMPLOYER_CAREERS)).filter(isEngineeringLocator)
      const board = oneNative(links, 'engineering company’s all-positions search link')
      board.hash = ''; board.searchParams.set('language', '2'); locator = board.href
    } },
    { get url() { return locator }, verify(html) {
      const doc = document(html)
      for (const script of scripts) ensure(doc.nodes(n => n.tag === 'script' && URL.canParse(n.attrs.src, locator)
        && new URL(n.attrs.src, locator).href === script).length === 1, 'the native search client declaration changed')
      const data = oneNative([...html.matchAll(/<(div|span|script)\b[^>]*\bid=["']escapedGjbPrepareSearchCriterion["'][^>]*>([\s\S]*?)<\/\1>/gi)],
        'native engineering organization selection')
      criteria = JSON.parse(decode(data[2]))
      const values = criteria?.[0]?.CriterionValue
      ensure(Array.isArray(criteria) && criteria.length === 1 && criteria[0].CriterionName === 'ParentOrganization'
        && Array.isArray(values) && values.length === DIVISIONS.size && [...DIVISIONS.keys()].every(id => values.includes(id)),
      'the published search does not select the same engineering companies')
    } },
    { url: META, verify(script) {
      ensure(/\bpathJs\s*[:=]\s*["']assets\/js\/["']/.test(script), 'the published settings directory changed')
    } },
    { url: FOOTER, verify(script) {
      ensure(/\bgjbConfigFile\s*=\s*['"]jobboard-['"]\s*\+\s*['"]pag['"]\s*\+\s*['"]\.config\.json['"]/.test(script),
        'the published settings file changed')
    } },
    { url: PUBLISHER_CLIENT, verify(script) {
      ensure(/\bgjbAddress\s*=\s*["']https:\/\/porsche-beesite-production-gjb\.app\.beesite\.de\/["']/.test(script),
        'the Job Locator search endpoint changed')
    } },
    { url: SETTINGS, verify(raw) {
      const { configWidgetContainer: config } = JSON.parse(raw)
      parameters = config?.search?.parameter?.matchedObjectDescriptor?.search
      sort = config?.defaults?.sort
      const fields = ['ID', 'PositionTitle', 'PositionURI', 'ParentOrganization', 'ParentOrganizationName', 'PositionLocation.CountryName', 'PublicationChannel.Id']
      ensure(Array.isArray(parameters) && fields.every(field => parameters.includes(field))
        && config.search.parameter.countItem === PAGE_SIZE && sort?.Criterion === 'PublicationStartDate' && sort.Direction === 'DESC',
      'the Job Locator result fields or page contract changed')
    } },
  ]

  return {
    source: provider.source, companyName: provider.companyName, handoffs,
    get boardURL() { return listingURL(1) },
    recheckAllListingPages: true,
    sameReadIdentity(from, to) { return from === to },
    expectedContentType(url) {
      return url === SETTINGS || url.startsWith(SEARCH) ? 'application/json' : scripts.includes(url) ? 'text/javascript' : 'text/html'
    },
    validateURL(value) {
      if (value === EMPLOYER_CAREERS || value === locator || value === SETTINGS || scripts.includes(value)) return
      const url = new URL(value)
      const first = JSON.parse(url.searchParams.get('data') || 'null')?.SearchParameters?.FirstItem
      ensure(parameters && Number.isSafeInteger(first) && first >= 1 && first <= MAX_POSTINGS && (first - 1) % PAGE_SIZE === 0
        && value === listingURL(first), 'unqualified public inventory request')
    },
    parseListing(raw, url) {
      const payload = JSON.parse(raw), result = payload.SearchResult
      const first = JSON.parse(new URL(url).searchParams.get('data')).SearchParameters.FirstItem
      const total = result?.SearchResultCountAll
      ensure(payload.LanguageCode === 'EN' && Number.isSafeInteger(total) && total >= 0 && total <= MAX_POSTINGS
        && Array.isArray(result.SearchResultItems) && result.SearchResultCount === result.SearchResultItems.length
        && result.SearchResultCount === Math.min(PAGE_SIZE, Math.max(0, total - first + 1)), 'the native search page and total do not reconcile')
      const records = result.SearchResultItems.map(item => {
        const row = item?.MatchedObjectDescriptor, id = row?.ID
        const roleURL = PORTAL + '/index.php?ac=jobad&id=' + id
        ensure(typeof id === 'string' && /^[1-9]\d*$/.test(id) && item.MatchedObjectId === id
          && typeof row.PositionTitle === 'string' && row.PositionTitle.trim() && row.PositionURI === roleURL
          && DIVISIONS.get(row.ParentOrganization) === row.ParentOrganizationName && DIVISIONS.has(row.ParentOrganization)
          && Array.isArray(row.PublicationChannel) && row.PublicationChannel.some(channel => channel?.Id === 12),
        'a role is not tied to the advertised engineering employer and public channel')
        const countries = Array.isArray(row.PositionLocation) ? row.PositionLocation.map(place => {
          const label = place?.CountryName?.trim?.()
          return countryAliases.get(label) || nativeCountryName(label)
        }) : []
        return { id, url: roleURL, title: row.PositionTitle, parent: row.ParentOrganization, countries }
      })
      const pageNumber = (first - 1) / PAGE_SIZE + 1, lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE))
      ensure(pageNumber <= lastPage, 'the result page is beyond the published total')
      return { pageNumber, lastPage, reportedTotal: total, observedRows: records.length, records,
        nextURL: pageNumber < lastPage ? listingURL(first + PAGE_SIZE) : null, terminationKnown: pageNumber === lastPage }
    },
    pageFingerprint(page) {
      const records = [...page.records].sort((a, b) => a.id.localeCompare(b.id))
      return JSON.stringify([page.reportedTotal, records])
    },
    candidateForIndia: () => false,
    isCompleteIndiaScope(result) {
      return result.listingRecords.length > 0 && result.listingRecords.every(row => row.countries.length > 0
        && row.countries.every(country => Boolean(country) && country !== 'India'))
    },
  }
}

export async function runNativeInventory(options) {
  const jobs = await createFirstPartyHTMLScraper(createSourceConfig()).run(options)
  const audit = jobs[Symbol.for('jobverify.native-html-evidence')]
  attachSourceObservationEvidence(jobs, { source: provider.source, recordKind: 'vacancy-rows',
    observedRecordCount: audit.observedListingCount, observedVacancyCount: audit.observedListingCount, sourceScopeComplete: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...jobs.nativeCollectionEvidence,
    publishedLocations: [...new Set(audit.listingRecords.flatMap(row => row.countries))],
    fullyReconciledListing: audit.closingInventoryMatches, lifecycleCleanupAllowed: false,
  } })
  return jobs
}
