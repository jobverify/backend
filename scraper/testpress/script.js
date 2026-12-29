import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'testpress'
export const COMPANY = 'Testpress Tech Labs'
export const HOMEPAGE_URL = 'https://testpress.tech/'
export const ABOUT_URL = 'https://testpress.tech/about-us/'
export const CAREERS_URL = 'https://testpress.tech/careers/'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const CAREERS_TITLE = 'Apply for Software Developer'
const RECRUITMENT_INVITATION = 'Join us as Software Developer'
const JOB_LIST_HEADING = /^(?:current(?: job)? openings|open positions|job openings|open roles|vacancies)$/i
const ACCESS_TITLE = /<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|Verify you are human)/i

function brandDocument(html, url, expectedTitle) {
  const document = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const legalFooters = document.nodes(node => node.tag === 'footer' && node.attrs.id === 'colophon')
  const siteNames = metas.filter(meta => meta.property === 'og:site_name')
  if (titles.length !== 1 || !expectedTitle.test(titles[0]) || canonical.length !== 1 || canonical[0].attrs.href !== url
    || siteNames.length !== 1 || siteNames[0].content !== 'Testpress' || document.nodes(node => node.tag === 'base').length
    || legalFooters.length !== 1 || !document.text(legalFooters[0]).includes(COMPANY)) return null
  return document
}

function exactDeclaredLink(document, label, target, base) {
  const anchors = document.nodes(node => node.tag === 'a' && document.text(node) === label)
  return anchors.length > 0 && anchors.every(node => URL.canParse(node.attrs.href, base)
    && new URL(node.attrs.href, base).href === target)
}

function hasHeading(document, text, scope) {
  return document.nodes(node => /^h[1-4]$/.test(node.tag) && document.text(node) === text, scope).length > 0
}

const careersArticle = document => {
  const articles = document.nodes(node => node.tag === 'article' && node.attrs.id === 'post-1070')
  return articles.length === 1 ? articles[0] : null
}

export function hasOfficialHomepageSignal(html) {
  const document = brandDocument(html, HOMEPAGE_URL, /\|\s*Testpress$/)
  return Boolean(document && exactDeclaredLink(document, RECRUITMENT_INVITATION, CAREERS_URL, HOMEPAGE_URL)
    && exactDeclaredLink(document, 'About Us', ABOUT_URL, HOMEPAGE_URL))
}

export function hasOfficialAboutSignal(html) {
  const document = brandDocument(html, ABOUT_URL, /^About Us - Testpress$/)
  return Boolean(document && hasHeading(document, 'Journey of Testpress')
    && hasHeading(document, 'Birth of Testpress Online Exam Software (2014)')
    && exactDeclaredLink(document, RECRUITMENT_INVITATION, CAREERS_URL, ABOUT_URL))
}

function inspectIntake(html) {
  const document = brandDocument(html, CAREERS_URL, /^Careers - Testpress$/)
  const article = document && careersArticle(document)
  if (!article || !hasHeading(document, CAREERS_TITLE, article) || !hasHeading(document, 'Skills we expect', article)
    || !hasHeading(document, 'Who should join us?', article)) return null
  return { document, article }
}

export const hasOfficialCareersSignal = html => Boolean(inspectIntake(html))

function outboundApplication(document, article) {
  const anchors = document.nodes(node => node.tag === 'a' && document.text(node) === 'Join us now', article)
  if (anchors.length !== 1 || !URL.canParse(anchors[0].attrs.href)) return null
  const url = new URL(anchors[0].attrs.href)
  return url.origin === 'https://zfrmz.com' && !url.username && !url.password && !url.search && !url.hash
    && /^\/[a-zA-Z0-9]{8,128}$/.test(url.pathname) ? url.href : null
}

export function extractOutboundApplyUrl(html) {
  const intake = inspectIntake(html)
  return intake ? outboundApplication(intake.document, intake.article) : null
}

function containsJobPosting(document) {
  return document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && !node.attrs.src)
    .some(node => {
      try {
        const value = JSON.parse(node.raw)
        const records = Array.isArray(value) ? value : Array.isArray(value?.['@graph']) ? value['@graph'] : [value]
        return records.some(row => [row?.['@type']].flat().includes('JobPosting'))
      } catch {
        return false
      }
    })
}

function publicJobListingSignal(document, article) {
  return containsJobPosting(document) || Boolean(article && document.nodes(node => /^h[1-4]$/.test(node.tag)
    && JOB_LIST_HEADING.test(document.text(node)), article).length)
}

export function hasPublicJobListingSignal(html) {
  const document = readNativeDocument(html)
  return publicJobListingSignal(document, careersArticle(document))
}

export const createTestpressScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchImpl = globalThis.fetch, signal } = {}) {
    const reader = createFirstPartyDocumentReader({
      signal,
      fetchImpl: (url, init) => fetchImpl(url, { ...init, headers: { ...init.headers, 'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' } }),
    }, { source: SOURCE, urls: [HOMEPAGE_URL, ABOUT_URL, CAREERS_URL] })
    let stage = HOMEPAGE_URL
    const read = async url => {
      stage = url
      const page = await reader.read(url)
      if (page.headers['cf-mitigated'] === 'challenge' || page.headers['x-amzn-waf-action'] === 'challenge'
        || ACCESS_TITLE.test(page.body)) {
        throw firstPartyFailure(SOURCE, 'Testpress publisher access challenge', { failureKind: 'blocked_or_access_denied', status: page.status })
      }
      return page.body
    }
    let publisherVerified = false
    let intakeVerified = false
    let declaredApplicationUrl = null
    let publicVacancyDataObserved = false
    const held = (reason, terminal) => {
      const jobs = []
      const { receipts } = reader.stats()
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
        source: SOURCE, publisherVerified, intakeVerified, intakeTitle: intakeVerified ? 'Software Developer' : null,
        declaredApplicationUrl, applicationAvailabilityVerified: false, publicVacancyDataObserved,
        roleLocation: null, rolePostingDate: null, companyGlobalTotal: null, companyIndiaTotal: null,
        ...(terminal ? { terminal } : {}), sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      } })
      return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: stage, firstParty: publisherVerified,
        listingComplete: false, pagesFetched: receipts.filter(receipt => receipt.status !== null).length,
        lifecycleCleanupAllowed: false, verifiedAt: now(), reason })
    }
    try {
      if (!hasOfficialHomepageSignal(await read(HOMEPAGE_URL))) return held('testpress-current-homepage-identity-unverified')
      if (!hasOfficialAboutSignal(await read(ABOUT_URL))) return held('testpress-current-about-identity-unverified')
      publisherVerified = true
      const html = await read(CAREERS_URL)
      const intake = inspectIntake(html)
      if (!intake) return held('testpress-current-careers-intake-unverified')
      intakeVerified = true
      publicVacancyDataObserved = publicJobListingSignal(intake.document, intake.article)
      if (publicVacancyDataObserved) return held('testpress-new-public-vacancy-data-requires-verification')
      declaredApplicationUrl = outboundApplication(intake.document, intake.article)
      if (!declaredApplicationUrl) return held('testpress-current-intake-application-handoff-unverified')
      return held('testpress-software-developer-intake-vacancy-inventory-unverified')
    } catch (error) {
      signal?.throwIfAborted()
      const reason = error.failureKind === 'blocked_or_access_denied' ? 'testpress-public-access-boundary'
        : 'testpress-current-publisher-response-unverified'
      return held(reason, { url: stage, status: error.status ?? null, reason: error.message })
    } finally {
      reader.close()
    }
  },
})

export const run = async (options = {}) => createTestpressScraper(options).run(options)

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
