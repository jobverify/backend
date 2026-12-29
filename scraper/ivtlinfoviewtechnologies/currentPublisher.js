import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const incomplete = { failureKind: 'coverage_gap', abortRetries: true, softFailure: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
const hold = message => Object.assign(new Error(`IVTL Infoview Technologies ${message}`), incomplete)
const brand = 'Works Applications India'
const displayedAddress = 'wai-hr@worksap.co.jp'
const declaredMailto = 'mailto:hr-office@ivtlinfoview.co.jp'
const hiringLabel = /\b(?:careers?|jobs?|vacanc(?:y|ies)|current openings?|open (?:roles?|positions?)|join (?:us|our team)|work with us|recruit(?:ing|ment)|hiring)\b/i
const hiringPath = /[/.](?:careers?|jobs?|vacancies|recruitment|current-openings)(?:[/?#.]|$)/i

function denied(response, url, accessChallenge) {
  return Object.assign(buildHttpError(response, url), {
    ...incomplete, failureKind: 'blocked_or_access_denied', accessChallenge, upstreamOutage: true,
  })
}

async function readPage(url, { fetchImpl, signal }) {
  const page = await boundedDeclaredPublicGet(url, {
    signal, overflowError: hold('public publisher exceeded the body limit'),
    fetchImpl: async (target, options) => {
      const response = await fetchImpl(target, { ...options, credentials: 'omit' })
      const challenge = isHttpAccessChallenge(response)
      const error = challenge || accessStatuses.has(response.status) ? denied(response, url, challenge)
        : response.status !== 200 ? Object.assign(buildHttpError(response, url), incomplete) : null
      if (error) {
        void disposeResponseBody(response, { bestEffort: true, reason: error }).catch(() => {})
        throw error
      }
      return response
    },
  })
  const response = { ...page, headers: new Headers(page.headers) }
  const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
  if (/<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|Request unsuccessful)|\b_?cf_chl_opt\b/i.test(html)) {
    throw denied(response, url, true)
  }
  if (page.url !== url || !/^text\/html\b/i.test(page.headers['content-type'] ?? '')) {
    throw hold('public publisher response no longer matches the requested HTML route')
  }
  return html
}

function qualifyPage(html, url, expectedTitle) {
  const document = readNativeDocument(html)
  const visible = readVisibleNativeDocument(html, { strict: true })
  const { titles, metas } = activeHead(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const names = metas.filter(meta => meta.property === 'og:site_name')
  const mains = visible.nodes(node => node.tag === 'main' && node.attrs.id === 'main')
  if (titles.length !== 1 || titles[0] !== expectedTitle || canonical.length !== 1 || canonical[0].attrs.href !== url
    || names.length !== 1 || names[0].content !== brand || mains.length !== 1) {
    throw hold('current first-party publisher identity changed')
  }
  const links = document.nodes(node => node.tag === 'a' && node.attrs.href)
  const hiringLink = node => hiringLabel.test(`${document.text(node)} ${node.attrs['aria-label'] ?? ''}`) || hiringPath.test(node.attrs.href)
  const hiringFrame = node => hiringLabel.test(node.attrs.title ?? '') || hiringPath.test(node.attrs.src ?? '')
  const postings = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /"JobPosting"/.test(node.raw ?? ''))
  if (links.some(hiringLink) || visible.frames().some(hiringFrame) || postings.length
    || visible.nodes(node => node.tag === 'form').length || activeRecruitmentNavigationDeclarations(html).length) {
    throw hold('current public declaration requires a new recruiting scope review')
  }
  return { document, visible, main: mains[0], links }
}

export async function readIvtlContact({ source, homepage, contactPage, fetchImpl, signal, now }) {
  const homeHtml = await readPage(homepage, { fetchImpl, signal })
  const home = qualifyPage(homeHtml, homepage, `Home - ${brand}`)
  const homeText = home.visible.text(home.main)
  if (!['Works Applications (India)', 'Formerly known as Infoview', 'Talk to our experts right away!'].every(phrase => homeText.includes(phrase))) {
    throw hold('registered Infoview employer identity changed')
  }
  const declarations = new Set(home.links.filter(node => home.document.text(node) === 'Contact').map(node => node.attrs.href))
  if (declarations.size !== 1 || !declarations.has(contactPage)) throw hold('verified contact declaration changed')

  const contactHtml = await readPage(contactPage, { fetchImpl, signal })
  const contact = qualifyPage(contactHtml, contactPage, `Contact - ${brand}`)
  const headings = contact.document.nodes(node => node.tag === 'h1' || node.tag === 'h2', contact.main).map(contact.visible.text)
  const hrContacts = contact.document.nodes(node => node.tag === 'a'
    && (node.attrs.href === declaredMailto || contact.visible.text(node) === displayedAddress), contact.main)
  if (!headings.includes('Contact us') || !headings.includes('Works Application (India)') || hrContacts.length !== 1
    || hrContacts[0].attrs.href !== declaredMailto || contact.visible.text(hrContacts[0]) !== displayedAddress) {
    throw hold('public contact identity or HR contact changed')
  }

  const jobs = attachInventoryEvidence([], {
    status: 'coverage-gap', surface: homepage, firstParty: true, listingComplete: false, pagesFetched: 2,
    reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), lifecycleCleanupAllowed: false,
    reason: 'ivtl-current-declared-contact;vacancy-and-company-inventory-unverified',
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source, contactPage, hrContact: { displayedAddress, declaredMailto, addressesAgree: declaredMailto.slice('mailto:'.length) === displayedAddress },
    sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
  } })
  return jobs
}
