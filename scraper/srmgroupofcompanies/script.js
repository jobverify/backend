import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'srmgroupofcompanies'
export const COMPANY = 'SRM Group of Companies'
export const GROUP_SURFACE_URL = 'https://www.srmtech.com/who-we-are/'
export const CAREERS_PAGE_URL = 'https://www.srmtech.com/careers/'
export const CAREERS_HANDOFF_URL = 'https://careers.srmtech.com/jobs/Careers'
export const AFFILIATE_EMPLOYER = 'SRM Technologies'
export const OFFICIAL_SURFACE_URLS = [
  GROUP_SURFACE_URL,
  CAREERS_PAGE_URL,
  CAREERS_HANDOFF_URL,
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const verifiedSurfaceSummary = 'The current SRM Technologies Group profile describes the relationship with SRM Group. Its Careers page and declared public Zoho board identify SRM Technologies as the recruiting publisher. A Group-wide hiring declaration and vacancy totals remain unverified, and lifecycle cleanup is disabled.'

const GROUP_SURFACE_SIGNALS = [
  'Founded in 1998 as part of the SRM Group',
  'About SRM Group',
  'A billion-dollar conglomerate with a formidable presence in the fields of education, transport, engineering, hospitality, infotainment and healthcare.',
  'SRM Group is known for its integrity, ethical practice and transparency',
  'Healthier Tomorrow',
]

const CAREERS_PAGE_SIGNALS = [
  'Become A Part Of Our Growth Journey',
  'Featured Roles',
  'Why SRM Tech?',
  'Join a Certified Great Place to Work!',
  'View Open Positions',
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const hasInputWithId = (html, id) =>
  new RegExp(`<input\\b(?=[^>]*\\bid=["']${id}["'])[^>]*>`, 'i').test(String(html ?? ''))

export const hasOfficialGroupSurfaceSignal = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return /<title>\s*About Us\s*\|\s*Our Markets\s*\|\s*Our Partners\s*\|\s*SRM Technologies\s*<\/title>/i.test(page)
    && GROUP_SURFACE_SIGNALS.every((signal) => text.includes(signal))
}

export const hasOfficialCareersPageSignal = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return /<title>\s*Careers\s*\|\s*Work Culture\s*\|\s*SRM Technologies\s*<\/title>/i.test(page)
    && page.includes(CAREERS_HANDOFF_URL)
    && CAREERS_PAGE_SIGNALS.every((signal) => text.includes(signal))
}

export const hasOfficialSrmTechnologiesBoardSignal = (html = '') => {
  const page = String(html ?? '')

  return /<title>\s*Careers\s*\|\s*Job Opportunities\s*\|\s*SRM Technologies\s*<\/title>/i.test(page)
    && hasInputWithId(page, 'pageJson')
    && hasInputWithId(page, 'moduleMeta')
    && hasInputWithId(page, 'jobs')
    && page.includes(CAREERS_HANDOFF_URL)
    && /SRM Technologies/i.test(page)
}

const fail = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false, ...fields,
})

const fetchExactPublicPage = async (url, init, fetchImpl) => {
  const response = await fetchImpl(url, { ...init, headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' } })
  const access = isHttpAccessChallenge(response) || response.headers.get('x-vercel-mitigated') === 'challenge'
    || [401, 403, 406, 407, 423, 429, 451].includes(response.status)
    || /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i.test(response.headers.get('location') ?? '')
  if (access || response.status !== 200 || response.url !== url) {
    void response.body?.cancel().catch(() => {})
    throw fail(`exact public response returned HTTP ${response.status}`, {
      status: response.status, httpStatus: response.status, requestedUrl: url, responseUrl: response.url,
      failureKind: access ? 'blocked_or_access_denied' : response.status >= 500 ? 'network_or_timeout' : 'surface_drift_or_fail_closed',
    })
  }
  return response
}

const readPublisher = async (reader, url, title, canonicalRequired = true) => {
  const page = await reader.read(url)
  const { titles } = activeHead(page.body)
  if (titles.some(value => /^(?:Just a moment|Access Denied|Forbidden|Verify You Are Human|Attention Required)\b/i.test(value))) {
    throw fail('public publisher access restricted', { status: page.status, requestedUrl: url, failureKind: 'blocked_or_access_denied' })
  }
  const document = readNativeDocument(page.body)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (titles.length !== 1 || titles[0] !== title || (canonicalRequired && canonicals.length !== 1)
    || canonicals.some(node => node.attrs.href !== url) || document.nodes(node => node.tag === 'base').length) {
    throw fail(`exact recruiting publisher identity changed at ${url}`, { status: page.status, requestedUrl: url })
  }
  return document
}

const confirmedHiringLinks = (document, url, allowed) => {
  const links = document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string'
    && URL.canParse(node.attrs.href, url)).map(node => ({ url: new URL(node.attrs.href, url).href, label: document.text(node) }))
    .filter(link => /^https?:\/\//.test(link.url) && /\b(?:careers?|hiring|jobs?|vacancies|positions|open roles)\b/i.test(link.label))
  if (links.some(link => !allowed.includes(link.url))) throw fail('new hiring authority requires verification', { requestedUrl: url })
  return links
}

const readGroupAndAffiliate = async reader => {
  const group = await readPublisher(reader, GROUP_SURFACE_URL, 'About Us | Our Markets | Our Partners | SRM Technologies')
  const about = group.nodes(node => /^h[1-4]$/.test(node.tag) && group.text(node) === 'About SRM Group')
  const history = group.nodes(node => node.tag === 'p' && /^Founded in 1998 as part of the SRM Group, SRM Technologies began\b/.test(group.text(node)))
  const groupLinks = confirmedHiringLinks(group, GROUP_SURFACE_URL, [CAREERS_PAGE_URL])
  if (about.length !== 1 || history.length !== 1 || !groupLinks.some(link => link.label === 'Careers')) {
    throw fail('verified SRM Group history or related Careers declaration changed')
  }
  const careers = await readPublisher(reader, CAREERS_PAGE_URL, 'Careers | Work Culture | SRM Technologies')
  const affiliateLinks = confirmedHiringLinks(careers, CAREERS_PAGE_URL, [CAREERS_PAGE_URL, CAREERS_HANDOFF_URL])
  const boardLabels = [...new Set(affiliateLinks.filter(link => link.url === CAREERS_HANDOFF_URL).map(link => link.label))].sort()
  if (!boardLabels.length) throw fail('verified SRM Technologies board declaration changed')
  return { groupHistory: group.text(history[0]), boardLabels }
}

const holdGroupScope = (pagesFetched, now, proof) => {
  const jobs = attachInventoryEvidence([], { status: 'coverage-gap', surface: CAREERS_PAGE_URL,
    firstParty: false, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, verifiedAt: now(),
    reason: 'verified-related-srm-technologies-publisher-without-srm-group-hiring-authority' })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    affiliateEmployerName: AFFILIATE_EMPLOYER, affiliateCareersPortalUrl: CAREERS_HANDOFF_URL, groupProfileUrl: GROUP_SURFACE_URL,
    groupHiringAuthorityVerified: false, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null,
    lifecycleCleanupAllowed: false, proof,
  } })
  return jobs
}

const runCurrentPublisher = async (options, now) => {
  const reader = createFirstPartyDocumentReader({ ...options,
    fetchImpl: (url, init) => fetchExactPublicPage(url, init, options.fetchImpl ?? fetch),
  }, { source: SOURCE, urls: OFFICIAL_SURFACE_URLS })
  try {
    const opening = await readGroupAndAffiliate(reader)
    const board = await readPublisher(reader, CAREERS_HANDOFF_URL, 'Careers | Job Opportunities | SRM Technologies', false)
    if (!['pageJson', 'moduleMeta', 'jobs'].every(id => board.nodes(node => node.tag === 'input' && node.attrs.id === id).length === 1)) {
      throw fail('declared SRM Technologies board identity changed')
    }
    const closing = await readGroupAndAffiliate(reader)
    if (JSON.stringify(opening) !== JSON.stringify(closing)) throw fail('Group history or affiliate declaration changed during closing')
    reader.check()
    return holdGroupScope(reader.stats().requests, now, { opening, closing, affiliatePublisherTitle: 'Careers | Job Opportunities | SRM Technologies' })
  } finally { reader.close() }
}

export const getRunnerMetadata = () => ({
  name: SOURCE,
  dryRunFile: 'jobs.json',
  provider: {
    source: SOURCE,
    companyName: COMPANY,
    companyCareerPage: CAREERS_PAGE_URL,
    groupProfileUrl: GROUP_SURFACE_URL,
    affiliateCareersPortalUrl: CAREERS_HANDOFF_URL,
    affiliateEmployerName: AFFILIATE_EMPLOYER,
    authoritativeCurrentPublication: true,
    adapter: 'script',
    atsPlatform: 'zoho-recruit-exact-brand-mismatch',
    countryFilter: 'India',
    parser: 'custom-script',
    paginationStrategy: 'matched-group-profile-and-affiliate-publisher-reads',
    extractionStrategy: 'verified-group-history+declared-affiliate-employer-board+unverified-group-inventory',
    normalizationProfile: 'engineering-default',
    companyDomain: 'srmtech.com',
    verifiedOn: '2026-12-29',
    sourceScopeComplete: false,
    companyIndiaTotal: null,
    companyGlobalTotal: null,
    lifecycleCleanupAllowed: false,
    verifiedSurfaceSummary,
  },
})

export const createSrmGroupOfCompaniesScraper = () => ({
  async run({ fetchText, now = () => new Date().toISOString(), ...options } = {}) {
    if (!fetchText || options.fetchImpl) return runCurrentPublisher(options, now)
    const groupSurfaceHtml = await fetchText(GROUP_SURFACE_URL)
    if (!hasOfficialGroupSurfaceSignal(groupSurfaceHtml)) {
      throw new Error('SRM Group of Companies verified SRM Group surface no longer matches the known first-party page')
    }

    const careersPageHtml = await fetchText(CAREERS_PAGE_URL)
    if (!hasOfficialCareersPageSignal(careersPageHtml)) {
      throw new Error('SRM Group of Companies verified SRM careers page no longer matches the official first-party handoff page')
    }

    const handoffBoardHtml = await fetchText(CAREERS_HANDOFF_URL)
    if (!hasOfficialSrmTechnologiesBoardSignal(handoffBoardHtml)) {
      throw new Error('SRM Group of Companies public SRM Technologies careers board changed or no longer matches the trusted brand-mismatch surface')
    }

    return holdGroupScope(3, now, null)
  },
})

export const run = async (options = {}) => createSrmGroupOfCompaniesScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
