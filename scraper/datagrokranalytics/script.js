import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const SOURCE = 'datagrokranalytics'
export const COMPANY = 'Datagrokr Analytics'
export const HOMEPAGE_URL = 'https://www.datagrokr.co/'
export const INTERNSHIP_URL = 'https://www.datagrokr.co/internship'

const APPLICATION_CONTACT = 'mailto:hrteam@datagrokr.co?subject=Internship%20application'

const defaultFetchPage = async (url, { signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: Error('DataGrokr public page exceeded the read boundary'),
    fetchImpl: (request, init) => fetch(request, { ...init, credentials: 'omit', cache: 'no-store' }),
  })
  const html = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(response.bodyBase64, 'base64'))
  return { ...response, html }
}

const requireCurrentPage = (page, requestedUrl) => {
  const blocked = [401, 402, 403, 406, 407, 429, 451].includes(page?.status)
    || page?.headers?.['cf-mitigated'] === 'challenge'
    || /cf-chl-|challenge-platform|verify you are human/i.test(page?.html ?? '')
  if (blocked || page?.status !== 200 || page.url !== requestedUrl || typeof page.html !== 'string') {
    throw Object.assign(new Error('DataGrokr public page did not qualify ' + requestedUrl), {
      failureKind: blocked ? 'blocked_or_access_denied' : 'source_inventory_unavailable',
      abortRetries: true,
    })
  }
  return page.html
}

const hasPublisherSignal = html => {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const publisher = document.nodes(node => node.tag === 'footer')
    .some(node => document.text(node).includes('Engineering office: DataGrokr Analytics Private Limited'))
  const internship = document.nodes(node => node.tag === 'a' && /^(?:Internship|See Careers)/i.test(document.text(node)))
    .some(node => URL.canParse(node.attrs.href, HOMEPAGE_URL) && new URL(node.attrs.href, HOMEPAGE_URL).href === INTERNSHIP_URL)
  return titles.length === 1 && titles[0] === 'DataGrokr | Data Modernization, AI & Cloud Engineering'
    && canonicals.length === 1 && canonicals[0].attrs.href === HOMEPAGE_URL && publisher && internship
}

const hasInternshipSignal = html => {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const headings = document.nodes(node => /^h[1-6]$/.test(node.tag)).map(document.text)
  const contact = document.nodes(node => node.tag === 'a'
    && node.attrs.href === APPLICATION_CONTACT && document.text(node) === 'Apply now')
  const vacancyMarkup = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
    && /"JobPosting"/.test(node.raw ?? ''))
  return titles.length === 1 && titles[0] === 'Internship | DataGrokr'
    && headings.includes('How the six months breaks down') && headings.includes('How to apply')
    && contact.length === 1 && vacancyMarkup.length === 0
}

export const createDatagrokrAnalyticsScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchPage = defaultFetchPage, signal } = {}) {
    signal?.throwIfAborted()
    const homepage = requireCurrentPage(await fetchPage(HOMEPAGE_URL, { signal }), HOMEPAGE_URL)
    if (!hasPublisherSignal(homepage)) throw Error('DataGrokr current corporate identity or internship link changed')
    signal?.throwIfAborted()
    const internship = requireCurrentPage(await fetchPage(INTERNSHIP_URL, { signal }), INTERNSHIP_URL)
    if (!hasInternshipSignal(internship)) throw Error('DataGrokr current internship intake changed')
    signal?.throwIfAborted()

    const jobs = attachInventoryEvidence([], {
      status: 'coverage-gap',
      surface: INTERNSHIP_URL,
      firstParty: true,
      listingComplete: false,
      pagesFetched: 2,
      lifecycleCleanupAllowed: false,
      verifiedAt: now(),
      reason: 'current-employer-internship-program-and-general-application-contact',
    })
    attachSourceObservationEvidence(jobs, {
      source: SOURCE,
      recordKind: 'hiring-signals',
      observedRecordCount: 1,
      observedVacancyCount: 0,
      sourceScopeComplete: false,
      companyGlobalTotal: null,
      companyIndiaTotal: null,
    })
    return jobs
  },
})

export const run = async (options = {}) => createDatagrokrAnalyticsScraper().run(options)
