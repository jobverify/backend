import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const HOMEPAGE_URL = 'https://www.deducetechnologies.com/'
export const CAREERS_URL = 'https://www.deducetechnologies.com/careers'

const OFFICIAL_TITLE_PATTERN =
  /^Deduce\s*(?:-|\u2014)\s*AI-Powered Maps\s*&\s*Location Intelligence(?: Platform)?$/i
const OFFICIAL_DESCRIPTION_PATTERN =
  /\bDeduce\b.*(?:AI-powered|mapping|geospatial|location intelligence|navigation)/i
const OFFICIAL_OG_DESCRIPTION_PATTERN =
  /\bDeduce Technologies\b.*(?:maps|geospatial|computer vision|location intelligence)/i
const CURRENT_PROGRAM_SHA256 = '14850693dd9e8c85ceffacfeee7275c6fb0cfb2c497b2de8dbd3b59d058f0291'
const APPLY_INVITATION_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdpIy90cZXf1CeK36yWfJ4GxcNCsnGa_6hWoQiLQcxOVBtcdg/viewform'

const CAREERS_ROUTE_PATTERN = /(?:title|label|children):"Careers"|link:"\/careers"|path:"\/Careers"/i
const OPEN_POSITIONS_PATTERN = /\bOpen Positions\b/i
const APPLY_NOW_PATTERN = /\bApply Now\b/i
const GOOGLE_FORM_PATTERN = /https:\/\/docs\.google\.com\/forms\/d\/e\/[^"'\s]+\/viewform/i

const PUBLIC_JOB_BOARD_PATTERN =
  /jobs\.lever\.co|boards\.greenhouse\.io|ashbyhq\.com|workable\.com|smartrecruiters|workdayjobs|\bcurrent openings\b|\bjob openings\b|\bjob[-\s_]?(?:card|listing|result)s?\b|\/careers\/[a-z0-9-]+|view job|apply job/i

export const extractBundleUrl = (html, pageUrl = HOMEPAGE_URL) => {
  try {
    const document = readNativeDocument(html), heads = document.nodes(node => node.tag === 'head')
    const modules = document.nodes(node => node.tag === 'script' && node.attrs.type === 'module')
    if (heads.length !== 1 || modules.length !== 1 || !document.nodes(node => node === modules[0], heads[0]).length) return null
    const url = new URL(modules[0].attrs.src, pageUrl)
    return url.origin === new URL(HOMEPAGE_URL).origin && !url.username && !url.password && !url.search && !url.hash
      && /^\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(url.pathname) ? url.href : null
  } catch {
    return null
  }
}

export const hasOfficialHomepageSignal = (html) => {
  const page = String(html ?? '')
  try {
    const document = readNativeDocument(page), head = activeHead(page), heads = document.nodes(node => node.tag === 'head')
    if (heads.length !== 1 || document.nodes(node => node.tag === 'base'
      || node.tag === 'meta' && /refresh/i.test(node.attrs['http-equiv'] || '')).length) return false
    const canonicals = document.nodes(node => node.tag === 'link' && (node.attrs.rel || '').split(/\s+/).includes('canonical'))
    const descriptions = document.nodes(node => node.tag === 'meta' && node.attrs.name === 'description')
    const ogDescriptions = document.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:description')
    return head.titles.length === 1 && OFFICIAL_TITLE_PATTERN.test(head.titles[0])
      && document.nodes(node => node.tag === 'title', heads[0]).length === 1
      && [canonicals, descriptions, ogDescriptions].every(nodes => nodes.length === 1 && document.nodes(node => node === nodes[0], heads[0]).length === 1)
      && canonicals[0].attrs.href === HOMEPAGE_URL
      && OFFICIAL_DESCRIPTION_PATTERN.test(descriptions[0].attrs.content || '')
      && OFFICIAL_OG_DESCRIPTION_PATTERN.test(ogDescriptions[0].attrs.content || '')
      && Boolean(extractBundleUrl(page))
  } catch { return false }
}

export const hasVerifiedApplyOnlyCareersSignal = (bundleText) => {
  const page = String(bundleText ?? '')

  return CAREERS_ROUTE_PATTERN.test(page)
    && OPEN_POSITIONS_PATTERN.test(page)
    && APPLY_NOW_PATTERN.test(page)
    && GOOGLE_FORM_PATTERN.test(page)
}

export const hasPublicJobBoardSignal = (bundleText) =>
  PUBLIC_JOB_BOARD_PATTERN.test(String(bundleText ?? ''))

export const createDeduceTechnologiesScraper = () => ({
  async run(options = {}) {
    options.signal?.throwIfAborted()
    const metadataFree = typeof options.fetchText === 'function'
    let bundleUrl = null
    const io = metadataFree ? null : createBoundedPublicCareerTransport({ ...options, source: 'deducetechnologies',
      allowedURL: (url, method) => method === 'GET' && (url === HOMEPAGE_URL || url === bundleUrl) })
    try {
      const homepageHtml = metadataFree ? await options.fetchText(HOMEPAGE_URL) : await io.fetchText(HOMEPAGE_URL)
      options.signal?.throwIfAborted()

      if (!hasOfficialHomepageSignal(homepageHtml)) {
        throw new Error('Deduce Technologies official public site changed; refusing to assume no public listings')
      }

      bundleUrl = extractBundleUrl(homepageHtml)
      const careersBundleText = metadataFree ? await options.fetchText(bundleUrl) : await io.fetchScript(bundleUrl)
      options.signal?.throwIfAborted()
      const programmeSHA256 = createHash('sha256').update(careersBundleText).digest('hex')
      if (!metadataFree && programmeSHA256 !== CURRENT_PROGRAM_SHA256) {
        throw new Error('Deduce Technologies whole native apply-invitation programme changed')
      }

      if (!hasVerifiedApplyOnlyCareersSignal(careersBundleText)) {
        throw new Error('Deduce Technologies verified apply-only careers surface changed; refusing to assume no public listings')
      }

      if (hasPublicJobBoardSignal(careersBundleText)) {
        throw new Error('Deduce Technologies careers surface now exposes public job listings and needs a structured scraper')
      }
      const invitationTarget = careersBundleText.match(GOOGLE_FORM_PATTERN)?.[0] || null
      if (!metadataFree && invitationTarget !== APPLY_INVITATION_URL) {
        throw new Error('Deduce Technologies whole native apply-invitation programme changed')
      }

      // An invitation and office addresses do not enumerate vacancies or prove
      // company-wide inventory, country scope, legal employer or hiring criteria.
      const jobs = [], audit = { source: 'deducetechnologies', recordKind: 'hiring-signals', observedRecordCount: 1,
        observedVacancyCount: 0, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null,
        lifecycleCleanupAllowed: false, sourceNativeRaw: [{ kind: 'generic-application-invitation', label: 'Apply Now',
          heading: 'Open Positions', declaredTarget: invitationTarget, countryScopeUnresolved: true,
          legalHiringEmployerUnresolved: true, vacancyIdentityUnresolved: true, renderedCriteriaUnresolved: true }],
        programmeSHA256, nativeBundleUrl: bundleUrl, declaredCareersRoute: '/Careers',
        currentWholeProgrammeVerified: !metadataFree, metadataFreeControl: metadataFree,
        websiteJavaScriptExecuted: false, applicationURLRead: false, applicationInteractions: 0 }
      attachSourceObservationEvidence(jobs, audit)
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
      try {
        await options.onAudit?.(structuredClone(audit))
      } finally {
        options.signal?.throwIfAborted()
        io?.signal.throwIfAborted()
      }
      return attachInventoryEvidence(jobs, { status: 'discovery-only', surface: HOMEPAGE_URL, firstParty: !metadataFree,
        listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
        reason: 'generic-application-invitation-only;vacancy-country-legal-employer-and-criteria-unqualified' })
    } finally { io?.close() }
  },
})

export const run = async (options = {}) => createDeduceTechnologiesScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    const { saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else if (readInventoryEvidence(jobs)?.listingComplete !== true) {
    console.error('Deduce Technologies application invitation does not establish qualified vacancy inventory')
    process.exitCode = 1
  } else {
    const { saveToDB } = await import('../../scraper-support/utils/saveToDB.js')
    await saveToDB(jobs, 'deducetechnologies')
  }
}
