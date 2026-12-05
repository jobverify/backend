import { createHash } from 'node:crypto'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const CURRENT_BODY_SHA256 = '47261d8c39a2662854b598771246920ec500c32d34364b0caf927d27db550b5f'
const HOMEPAGE_URL = 'https://www.jungleegames.com/'

// This complete static publication has no recruiting programme or declared
// careers handoff. Its registered address cannot qualify any role's country.
export const describeCurrentHomepage = html => {
  const bodySHA256 = createHash('sha256').update(html).digest('hex')
  if (bodySHA256 !== CURRENT_BODY_SHA256) return null
  const document = readNativeDocument(html, { sourceRanges: true })
  const titles = document.nodes(node => node.tag === 'title' && node.sourceNamespace === 'html')
  const heroes = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'jg-hero-title'))
  const addresses = document.nodes(node => node.tag === 'p' && document.hasClass(node, 'jg-address'))
  const links = document.nodes(node => node.tag === 'a' && node.sourceNamespace === 'html')
    .map(node => ({ label: document.text(node), declaredTarget: node.attrs.href, resolvedURL: new URL(node.attrs.href, HOMEPAGE_URL).href }))
  if (titles.length !== 1 || titles[0].raw !== 'Junglee Games' || heroes.length !== 1 || addresses.length !== 1
    || !document.text(heroes[0]).includes('All our games have been discontinued.') || links.length !== 5
    || document.nodes(node => ['script', 'form', 'iframe', 'base'].includes(node.tag)).length) {
    throw Error('Junglee Games reviewed whole corporate publication changed')
  }
  return {
    source: 'jungleegames', recordKind: 'corporate-publication-without-recruiting-handoff',
    currentNativePublicationVerified: true, wholeNativeBodyVerified: true, observedRecordCount: 1,
    observedVacancyCount: null, sourceScopeComplete: false, sourceListingComplete: false,
    companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
    applicationURLRead: false, applicationSubmissions: 0, websiteJavaScriptExecuted: false,
    sourceNativeRaw: [{ requestedUrl: HOMEPAGE_URL, sourceNativeHtml: html, bodySHA256,
      observedPublisherName: 'Junglee Games', corporateStatement: document.text(heroes[0]),
      registeredAddressText: document.text(addresses[0]), activeLinks: links, recruitingDeclarations: [],
      country: null, city: null, legalHiringEmployer: null, jobId: null, fullRoleCriteria: null }],
  }
}
