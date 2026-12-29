import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import OXYZO_CATALOG from './catalog.js'
import { createCurrentReader, need } from './currentRead20261117.js'

const HOME = OXYZO_CATALOG.homepageUrl
const OLD_CAREERS = OXYZO_CATALOG.historicalCareersPageUrl
const ABOUT = 'https://www.oxyzo.in/about/company'
const HOME_TITLE = 'Customized Financial Solutions for SMEs & Corporate | Oxyzo.in'
const ABOUT_TITLE = 'About Oxyzo | RBI-Registered NBFC for SME & Corporate Lending | India'

const describePublisher = (html, title, url) => {
  const document = readNativeDocument(html)
  const titles = activeHead(html).titles
  const body = document.nodes((node) => node.tag === 'body').map(document.text).join(' ')
  need(titles.length === 1 && titles[0] === title && !document.nodes((node) => node.tag === 'base').length
    && /Oxyzo Financial Services Limited/i.test(body), 'current corporate publisher identity changed')
  const canonicals = document.nodes((node) => node.tag === 'link' && node.attrs.rel === 'canonical')
  const canonical = canonicals.length === 1 && URL.canParse(canonicals[0].attrs.href) ? new URL(canonicals[0].attrs.href).href : null
  const hiringLinks = document.nodes((node) => ['a', 'button'].includes(node.tag)
    && (/\b(?:careers?|jobs|vacancies|open positions|current openings|join our team)\b/i.test(document.text(node))
      || /(?:\/(?:careers?|jobs?|vacancies|join-us)(?:[/?#]|$)|oxyzocareers\.in)/i.test(node.attrs.href || '')))
    .map((node) => ({ text: document.text(node), href: node.attrs.href ?? null }))
  const structuredJobs = document.nodes((node) => node.tag === 'script' && node.attrs.type === 'application/ld+json'
    && /\bJobPosting\b/.test(node.raw || '')).length
  const aboutDeclared = document.nodes((node) => node.tag === 'a' && /^(?:About|About Us)$/i.test(document.text(node))
    && URL.canParse(node.attrs.href, url) && new URL(node.attrs.href, url).href === ABOUT).length > 0
  return { url, title, canonical, hiringLinks, structuredJobs, aboutDeclared }
}

const hasHiringDeclaration = (publisher) => publisher.hiringLinks.length > 0 || publisher.structuredJobs > 0

export async function runCurrentOxyzo(options = {}) {
  const io = createCurrentReader(options, [[HOME, 'html'], [OLD_CAREERS, 'html']],
    { maxReads: 3, roleURL: (url) => url === ABOUT })
  try {
    const opening = describePublisher((await io.read(HOME)).text, HOME_TITLE, HOME)
    if (hasHiringDeclaration(opening)) {
      need(!opening.structuredJobs && opening.hiringLinks.every(({ text, href }) => text === 'Careers'
        && URL.canParse(href) && new URL(href).href === OLD_CAREERS), 'current corporate declared careers target changed')
      await io.read(OLD_CAREERS)
      io.check()
      need(false, 'corporate-declared careers target is newly accessible but its current native inventory, country, criteria and application contract have not been verified')
    }
    need(opening.canonical === HOME && opening.aboutDeclared, 'current corporate About declaration changed')
    io.allowNativeDetail(ABOUT)
    const about = describePublisher((await io.read(ABOUT)).text, ABOUT_TITLE, ABOUT)
    need(about.canonical === ABOUT && !hasHiringDeclaration(about), 'current corporate About recruitment declaration changed')
    const closing = describePublisher((await io.read(HOME)).text, HOME_TITLE, HOME)
    need(closing.canonical === opening.canonical && closing.aboutDeclared && !hasHiringDeclaration(closing),
      'closing corporate declared careers target changed')
    io.check()

    const jobs = []
    const { receipts, requests, decodedBytes } = io.stats()
    const audit = { source: OXYZO_CATALOG.source, documents: [opening, about, closing], requests, decodedBytes,
      receipts: receipts.map(({ requestedURL, method, status, finalURL, bodyBytes, bodySHA256 }) => ({
        requestedURL, method, status, finalURL, bodyBytes, bodySHA256,
      })), declaredCareersUrl: null, companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false,
      lifecycleCleanupAllowed: false }
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: HOME, firstParty: true,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: requests, reportedTotal: null, indiaFacetCount: null,
      reason: 'matched-corporate-publisher-and-about-without-current-declared-recruitment-inventory' })
  } finally {
    io.close()
  }
}
