import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { VERTEX_GLOBAL_SERVICES_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = VERTEX_GLOBAL_SERVICES_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const HOME_URL = PROVIDER_METADATA.homepageUrl
export const VISIBILITY_CSS_URL = 'https://vertexglobalservices.com/wp-content/plugins/elementor/assets/css/frontend.min.css?ver=4.4.4'
const VISIBILITY_CSS_SHA256 = '0a5d398672e25dc7f020f69df92a985481b248a60e301fee232d0c8afd648dc5'
const CONSULTATION_URL = new URL('/get-a-consultation/', HOME_URL).href
const BREAKPOINT_CLASSES = ['elementor-hidden-mobile', 'elementor-hidden-tablet', 'elementor-hidden-desktop']

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value = '') => String(value)
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const fail = (message, details = {}) => Object.assign(new Error(message), {
  abortRetries: true,
  failureKind: 'surface_drift_or_fail_closed',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  ...details,
})

const defaultFetchText = async (url, { fetchImpl = fetch, signal } = {}) => {
  const css = url === VISIBILITY_CSS_URL
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: fail('Vertex public response exceeds the read bound', { requestedUrl: url }),
    fetchImpl: (request, options) => fetchImpl(request, {
      ...options,
      credentials: 'omit',
      headers: { 'User-Agent': USER_AGENT, Accept: css ? 'text/css' : 'text/html,application/xhtml+xml' },
    }),
  })
  const body = Buffer.from(response.bodyBase64, 'base64').toString('utf8')
  const details = { requestedUrl: url, finalUrl: response.url, status: response.status }
  if (response.headers['cf-mitigated'] === 'challenge' || response.headers['x-amzn-waf-action'] === 'challenge'
    || [401, 403, 406, 407, 429, 451].includes(response.status)
    || /<title[^>]*>\s*(?:Just a moment|Access Denied|Forbidden)\b/i.test(body)) {
    throw fail('Vertex public publisher access blocked', { ...details, failureKind: 'blocked_or_access_denied' })
  }
  if (response.status >= 500 || response.status === 408) {
    throw fail(`Vertex public publisher returned HTTP ${response.status}`, {
      ...details, failureKind: 'network_or_timeout', abortRetries: false,
    })
  }
  const mime = css ? /^text\/css(?:;|$)/i : /^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i
  if (response.status !== 200 || response.url !== url || !mime.test(response.headers['content-type'] ?? '')) {
    throw fail('Vertex exact public publisher status, URL or representation changed', details)
  }
  return body
}

export const hasContradictoryCareersSignal = (html = '') => {
  const normalized = normalizeWhitespace(html)
  return normalized.includes('Team Unstoppables - Join Us!')
    && normalized.includes('Open Positions')
    && normalized.includes('Join the Finovate Family')
    && /execor/i.test(normalized)
}

const publisherDocument = (html, url, title) => {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles.length === 1 && titles[0] === title && canonicals.length === 1 && canonicals[0].attrs.href === url
    && document.nodes(node => node.tag === 'base').length === 0 ? document : null
}

const responsiveElements = (document) => {
  const visible = []
  const suppressed = []
  const visit = (node, elementor = false, hidden = false) => {
    if (typeof node === 'string' || node.inert) return
    const withinElementor = elementor || document.hasClass(node, 'elementor')
    const hiddenHere = hidden || (withinElementor && BREAKPOINT_CLASSES.every(name => document.hasClass(node, name)))
    if (hiddenHere) suppressed.push(node)
    else visible.push(node)
    for (const child of node.children) visit(child, withinElementor, hiddenHere)
  }
  for (const root of document.nodes(node => node.tag === 'root')) visit(root)
  return { visible, suppressed }
}

const hrefIs = (node, url) => node.tag === 'a' && typeof node.attrs.href === 'string' && URL.canParse(node.attrs.href, CAREERS_URL)
  && new URL(node.attrs.href, CAREERS_URL).href === url

const carriesRecruitmentLink = (node, document) => {
  if (node.tag !== 'a' || typeof node.attrs.href !== 'string' || !URL.canParse(node.attrs.href, CAREERS_URL)) return false
  const link = new URL(node.attrs.href, CAREERS_URL)
  if (!['http:', 'https:'].includes(link.protocol) || link.href.split('#')[0] === CAREERS_URL) return false
  return /\b(?:careers?|jobs?|openings?|vacanc(?:y|ies)|hiring|apply)\b/i.test(`${link.pathname} ${document.text(node)}`)
    || /(?:workdayjobs\.com|greenhouse\.io|lever\.co|ashbyhq\.com|darwinbox\.|zohorecruit\.|smartrecruiters\.com)/i.test(link.hostname)
}

const readCurrentCareers = (document) => {
  const { visible, suppressed } = responsiveElements(document)
  const hasTeam = visible.some(node => /^h[1-3]$/.test(node.tag) && document.text(node) === 'Team Unstoppables - Join Us!')
  const sheet = visible.filter(node => node.tag === 'link' && node.attrs.id === 'elementor-frontend-css'
    && node.attrs.rel === 'stylesheet' && node.attrs.href === VISIBILITY_CSS_URL && node.attrs.media === 'all')
  const panel = suppressed.find(node => node.attrs.id === 'open-positions')
  const templateOnly = panel && document.text(panel).includes('Join the Finovate Family')
    && document.nodes(node => node.tag === 'a' && node.attrs.href, panel).length === 0
  const hiddenConsultation = suppressed.some(node => hrefIs(node, CONSULTATION_URL) && document.text(node) === 'View Opportunities')
  if (!hasTeam || sheet.length !== 1 || !templateOnly || !hiddenConsultation) return null

  const forms = visible.filter(node => node.tag === 'form' && document.hasClass(node, 'wpcf7-form')
    && node.attrs.method?.toLowerCase() === 'post' && node.attrs['aria-label'] === 'Contact form'
    && /^\/about\/careers\/#wpcf7-[\w-]+$/.test(node.attrs.action ?? ''))
  const form = forms.length === 1 ? forms[0] : null
  const hasCV = form && visible.some(node => node.tag === 'input' && node.attrs.type === 'file'
    && node.attrs.name === 'file-209user-cv' && document.nodes(candidate => candidate === node, form).length === 1)
  const hasRoster = visible.some(node => ['awsm-job-listings', 'awsm-job-item', 'awsm-job-listing'].some(name => document.hasClass(node, name))
    || node.tag === 'script' && node.attrs.type === 'application/ld+json' && /"@type"\s*:\s*"JobPosting"/.test(node.raw ?? '')
    || carriesRecruitmentLink(node, document))
  return hasCV && !hasRoster ? { genericCvIntake: true, hiddenTemplate: true, hiddenConsultation: true } : null
}

const hasOfficialHome = html => {
  const document = publisherDocument(html, HOME_URL, 'Vertex Global Services - Passion for Excellence')
  return document && responsiveElements(document).visible.some(node => hrefIs(node, CAREERS_URL) && document.text(node) === 'Join Us')
}

const coverageGap = (pagesFetched, reason, verifiedAt, audit) => {
  const jobs = attachInventoryEvidence([], {
    status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched, verifiedAt, reason,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source: SOURCE, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null,
    lifecycleCleanupAllowed: false, ...audit,
  } })
  return jobs
}

export const createVertexGlobalServicesScraper = () => ({
  async run({ fetchImpl, signal, fetchText = (url) => defaultFetchText(url, { fetchImpl, signal }),
    now = () => new Date().toISOString() } = {}) {
    const careersHtml = await fetchText(CAREERS_URL)
    const publisher = publisherDocument(careersHtml, CAREERS_URL, 'Careers - Vertex Global Services')
    const current = publisher && readCurrentCareers(publisher)
    if (!publisher && hasContradictoryCareersSignal(careersHtml)) {
      return coverageGap(1, 'historical-contradictory-careers-publication', now(), { historicalTemplate: true })
    }
    if (!current) throw fail('Vertex Global Services careers page no longer matches the verified intake surface')
    if (!hasOfficialHome(await fetchText(HOME_URL))) throw fail('Vertex official homepage no longer declares the reviewed careers page')
    const stylesheet = await fetchText(VISIBILITY_CSS_URL)
    if (createHash('sha256').update(stylesheet).digest('hex') !== VISIBILITY_CSS_SHA256) {
      throw fail('Vertex declared responsive visibility stylesheet changed')
    }
    return coverageGap(3, 'current-vertex-generic-cv-intake-vacancy-inventory-unverified', now(), {
      ...current, officialPublisher: HOME_URL, careersPage: CAREERS_URL, visibilityStylesheet: VISIBILITY_CSS_URL,
    })
  },
})

export const run = async (options = {}) => createVertexGlobalServicesScraper(options).run(options)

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
