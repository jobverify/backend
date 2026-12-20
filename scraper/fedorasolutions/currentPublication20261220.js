import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createCurrentReader, need } from './currentRead20261220.js'

const SOURCE = 'fedorasolutions', CONFIGURED = 'https://www.ifedora.com/careers/', CAREERS = 'https://ifedora.com/careers/', CONTACT = 'https://ifedora.com/contact/'
const EMAIL = 'recruitment@ifedora.com'
const one = (nodes, label) => { need(nodes.length === 1, 'missing/ambiguous current ' + label); return nodes[0] }
function publication(html, kind) {
  const raw = readNativeDocument(html), visible = readVisibleNativeDocument(html, { strict: true }), expectedURL = kind === 'careers' ? CAREERS : CONTACT
  const title = one(raw.nodes(n => n.tag === 'title'), kind + ' title').raw; rejectAccessInterstitial(title)
  const canonical = one(raw.nodes(n => n.tag === 'link' && n.attrs.rel === 'canonical'), kind + ' canonical').attrs.href
  need(title === (kind === 'careers' ? 'Careers - iFedora.com' : 'Contact - iFedora.com') && canonical === expectedURL, 'current ' + kind + ' identity/canonical changed')
  const root = one(visible.nodes(n => n.tag === 'root'), kind + ' root'), text = visible.text(root), links = visible.nodes(n => n.tag === 'a' && n.attrs.href)
  need(/Fedora Healthcare Solutions/.test(text) && /Fedora Solutions provides comprehensive medical revenue management services/.test(text), 'current employer identity changed')
  need(links.some(n => n.attrs.href === 'mailto:' + EMAIL && visible.text(n) === EMAIL), 'current recruitment email identity changed')
  if (kind === 'careers') {
    need(/Join the Fedora team!/.test(text) && /Interested candidates are invited to submit their resume to recruitment@ifedora\.com/.test(text), 'current resume intake changed')
    need(links.some(n => n.attrs.href === CONTACT && /^contact$/i.test(visible.text(n))), 'current literal Contact navigation changed')
  } else {
    need(links.some(n => n.attrs.href === CAREERS && /^careers$/i.test(visible.text(n))), 'current contact-to-careers navigation changed')
    need(/Please do not use this form to inquire about job vacancies or to apply for roles at Fedora/.test(text), 'current contact recruitment direction changed')
  }
  const recruitingLinks = links.filter(n => /careers?|\bjobs?\b|recruit|vacanc|opening|hiring|apply/i.test(n.attrs.href + ' ' + visible.text(n)))
    .map(n => ({ url: new URL(n.attrs.href, expectedURL).href, text: visible.text(n), qualifiedVacancy: false }))
  return { title, canonical, company: 'Fedora Healthcare Solutions', intakeEmail: EMAIL, contactURL: CONTACT, careersURL: CAREERS,
    headings: visible.nodes(n => /^h[1-6]$/.test(n.tag)).map(n => ({ tag: n.tag, text: visible.text(n) })), recruitingLinks,
    nativeSchemas: raw.nodes(n => n.tag === 'script' && /ld\+json/i.test(n.attrs.type ?? '')).map(n => n.raw),
    embeds: visible.nodes(n => ['iframe', 'object', 'embed'].includes(n.tag)).map(n => ({ tag: n.tag, attrs: { ...n.attrs } })) }
}

export async function runCurrentPublication(options, entry) {
  const io = createCurrentReader(options, [[CONFIGURED, 'html'], [CAREERS, 'html'], [CONTACT, 'html']], { entry, maxReads: 6, redirects: { [CONFIGURED]: { status: 301, target: CAREERS } } })
  const audit = { source: SOURCE, configuredSurface: CONFIGURED, originalDocuments: [], resumeIntake: null,
    recordKind: 'hiring-signals', observedRecordCount: 0, observedVacancyCount: 0, qualifiedIndiaJobs: 0, companyIdentityQualified: false,
    sourceListingComplete: false, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
    programmesExecuted: false, formsSubmitted: false, closingIdentityMatched: false,
    qualificationHold: 'The current employer careers and declared Contact pages publish generic resume-email intake, not a vacancy inventory or a complete India/company hiring scope. Original native declarations are retained without visiting application links or submitting forms. No company-zero or lifecycle cleanup authorization follows from no qualified jobs.' }
  let ready = false
  try {
    for (const phase of ['opening', 'closing']) {
      const first = await io.read(CONFIGURED), careers = first.status === 301 ? await io.read(CAREERS) : first
      const careersRecord = { url: first.status === 301 ? CAREERS : CONFIGURED, phase, kind: 'careers', originalHTML: careers.text, bodySHA256: careers.sha256, status: careers.status }
      audit.originalDocuments.push(careersRecord); careersRecord.model = publication(careers.text, 'careers'); Object.assign(audit, { resumeIntake: { email: EMAIL, generic: true, country: null }, observedRecordCount: 1 }); io.check()
      const contact = await io.read(careersRecord.model.contactURL), contactRecord = { url: CONTACT, phase, kind: 'contact', originalHTML: contact.text, bodySHA256: contact.sha256, status: contact.status }
      audit.originalDocuments.push(contactRecord); contactRecord.model = publication(contact.text, 'contact'); io.check()
    }
    Object.assign(audit, { companyIdentityQualified: true, closingIdentityMatched: true, transport: io.stats() })
    const jobs = []
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: CONFIGURED, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: io.stats().requests, reportedTotal: null, indiaFacetCount: null, verifiedAt: null, reason: audit.qualificationHold })
    io.check(); ready = true; return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.assign(error, { softFailure: true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
      Object.defineProperty(error, 'nativeCollectionEvidence', { value: { ...audit, transport: io.stats() }, configurable: true })
    }
    throw error
  } finally { io.close({ checkCompletion: ready }) }
}
function rejectAccessInterstitial(title) {
  if (/^(?:Checking your browser before redirecting\.?|Just a moment\.{0,3}|Verify you are human)$/i.test(title.trim())) {
    throw Object.assign(new Error('Fedora Solutions public page access challenge (HTTP 200): ' + title), { status: 200, httpStatus: 200, accessChallenge: true, abortRetries: true, softFailure: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied', sourceScopeComplete: false, lifecycleCleanupAllowed: false })
  }
}
