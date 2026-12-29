import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import {
  ARTICLE_APP, bindCurrentArticleApp, bindCurrentJobsApp, censusUrl, CLIENT, HOME, JOBS, JOBS_APP, listingUrl,
  roleDetailUrl, rolePageUrl, SANITY_BRIDGE,
} from './currentSanity.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const SOURCE = 'yanmar'
export const COMPANY = 'YANMAR'
export const HOMEPAGE_URL = HOME
export const JOBS_URL = JOBS
const ARTICLE_CANONICAL = new URL('entry.html', JOBS).href
const FORM_PATH = '/global/support/contact/form/jobs/'
const ACCESS_STATUSES = new Set([401, 403, 429, 451])
const CHALLENGE_TITLE = /<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|Verify you are human)/i
const ACCEPT = {
  html: 'text/html,application/xhtml+xml',
  javascript: 'application/javascript,text/javascript',
  json: 'application/json',
}
const MIME = {
  html: /^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i,
  javascript: /(?:java|ecma)script/i,
  json: /^application\/json(?:;|$)/i,
}

function publisherDocument(html, canonical, title) {
  const document = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const siteNames = metas.filter(meta => meta.property === 'og:site_name')
  const footers = document.nodes(node => node.tag === 'footer' && document.hasClass(node, 'Footer'))
  if (titles.length !== 1 || titles[0] !== title || canonicals.length !== 1 || canonicals[0].attrs.href !== canonical
    || siteNames.length !== 1 || siteNames[0].content !== COMPANY || footers.length !== 1
    || !document.text(footers[0]).includes('YANMAR HOLDINGS CO., LTD.')
    || document.nodes(node => node.tag === 'base').length > 0) return null
  return document
}

export function hasOfficialHomepageSignal(html) {
  const document = publisherDocument(html, HOME, 'YANMAR')
  if (!document) return false
  const anchors = document.nodes(node => node.tag === 'a' && document.text(node) === 'Search Jobs')
  return anchors.length > 0 && anchors.every(node => URL.canParse(node.attrs.href, HOME)
    && new URL(node.attrs.href, HOME).href === JOBS)
}

function hasPublishedClient(html, canonical, title, component) {
  const document = publisherDocument(html, canonical, title)
  if (!document) return false
  const main = document.nodes(node => node.tag === 'main' && node.attrs.id === 'content-container')
  const scripts = document.nodes(node => node.tag === 'script' && node.attrs.src === new URL(CLIENT).pathname)
  return main.length === 1 && scripts.length === 1
    && document.nodes(node => document.hasClass(node, component), main[0]).length === 1
}

export const hasOfficialJobsSignal = html => hasPublishedClient(html, JOBS, 'Search Jobs｜Career｜YANMAR', 'partial-components:jobs')
const hasRoleArticle = html => hasPublishedClient(html, ARTICLE_CANONICAL, 'Search Jobs｜Search Jobs｜Career｜YANMAR', 'partial-components:job-article')

function exactCountry(census, name) {
  const matches = census?.country?.data?.filter(row => row.name === name)
  const row = matches?.[0]
  if (matches?.length !== 1 || !/^[a-z0-9-]+$/.test(row.value) || !Number.isSafeInteger(row.count) || row.count < 0) {
    throw firstPartyFailure(SOURCE, 'YANMAR published country facet is missing or ambiguous for ' + name)
  }
  return { slug: row.value, count: row.count }
}

function verifiedPage(page, number) {
  if (!Number.isSafeInteger(page?.count) || page.count < 0 || !Array.isArray(page.data)
    || page.data.length !== Math.max(0, Math.min(10, page.count - (number - 1) * 10))) {
    throw firstPartyFailure(SOURCE, 'YANMAR public listing count or page shape changed')
  }
  return page
}

function roleIdentity(row) {
  return {
    id: row._id, title: row.title?.trim(), slug: row.slug, date: row.startDate,
    employer: row.company?.name, employerSlug: row.company?.slug?.current, locations: row.workLocation,
  }
}

function sameIndiaRoster(opening, closing) {
  const expected = new Map(opening.map(row => [row._id, JSON.stringify(roleIdentity(row))]))
  return expected.size === opening.length && closing.length === opening.length
    && new Set(closing.map(row => row._id)).size === closing.length
    && closing.every(row => expected.get(row._id) === JSON.stringify(roleIdentity(row)))
}

function descriptiveText(blocks) {
  if (!Array.isArray(blocks)) return ''
  return blocks.filter(block => block?._type === 'block' && Array.isArray(block.children))
    .map(block => block.children.filter(child => child?._type === 'span' && typeof child.text === 'string')
      .map(child => child.text).join('').trim()).filter(Boolean).join('\n')
}

function mappedRole(row, detail, url, timestamp) {
  const identity = roleIdentity(row)
  if (!detail || detail._id !== identity.id || detail.slug !== identity.slug || detail.title?.trim() !== identity.title
    || detail.company !== identity.employer || detail.company_slug !== identity.employerSlug || detail.startDate !== identity.date
    || JSON.stringify(detail.workLocation) !== JSON.stringify(identity.locations)) {
    throw firstPartyFailure(SOURCE, 'YANMAR role detail title, identity, employer, date, or location differs from its public listing')
  }
  const cities = [...new Set(detail.workLocation.filter(location => location.country === 'India').map(location => location.city.trim()).filter(Boolean))]
  if (!cities.length || !/^\d{4}-\d{2}-\d{2}$/.test(detail.startDate) || Number.isNaN(Date.parse(detail.startDate))) {
    throw firstPartyFailure(SOURCE, 'YANMAR role lacks explicit India geography or a valid employer posting date')
  }
  const responsibilities = descriptiveText(detail.jobDescription)
  const requirements = descriptiveText(detail.jobRequirement)
  if (!responsibilities || !requirements) throw firstPartyFailure(SOURCE, 'YANMAR role lacks authored description or criteria')
  const overview = descriptiveText(detail.body)
  const description = [overview, 'Job Description\n' + responsibilities, 'Job Requirement\n' + requirements].filter(Boolean).join('\n\n')
  const formDeclared = !detail.applyPageUrl || URL.canParse(detail.applyPageUrl)
    && new URL(detail.applyPageUrl).origin === new URL(HOME).origin && new URL(detail.applyPageUrl).pathname === FORM_PATH
  return {
    jobId: identity.id, requisitionId: identity.id, title: identity.title, company: identity.employer, source: SOURCE,
    location: cities.join(' / ') + ', India', city: cities[0], country: 'India', department: detail.businessDomain,
    sourceUrl: url, link: url, applyUrl: url, applicationUrlIsGeneric: formDeclared,
    applicationAvailability: { url, status: 'unverified', reasonCode: 'employer-application-handoff-unverified', checkedAt: timestamp },
    applicationHandoff: formDeclared ? 'publisher-job-contact-form' : 'publisher-declared-external-handoff',
    postingDate: detail.startDate, sourcePublicationDate: detail.startDate, closingDate: null,
    sourceDescription: description, jobDescription: description, scrapedAt: timestamp,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

export const createYanmarScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchImpl = globalThis.fetch, signal: callerSignal } = {}) {
    const timeout = AbortSignal.timeout(115000)
    const signal = callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout
    let stage = HOME
    let responses = 0
    let publisherVerified = false
    let globalTotal = null
    let indiaTotal = null
    let japanTotal = null
    let indiaRosterMatched = false
    const heldRoles = []

    const read = async (url, format, rolePage = false) => {
      stage = url
      signal.throwIfAborted()
      if (responses) await delay(500, undefined, { signal })
      const json = format === 'json'
      const reply = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 18000,
        overflowError: firstPartyFailure(SOURCE, 'Published YANMAR response exceeded its body budget'),
        fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store', headers: {
          Accept: ACCEPT[format],
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
          ...(json ? { Origin: new URL(HOME).origin, Referer: new URL('/', HOME).href } : {}),
        } }),
      })
      responses++
      if (reply.url !== url) throw firstPartyFailure(SOURCE, 'Published YANMAR response changed destination')
      const body = Buffer.from(reply.bodyBase64, 'base64').toString('utf8')
      if (ACCESS_STATUSES.has(reply.status) || reply.headers['cf-mitigated'] === 'challenge'
        || reply.headers['x-amzn-waf-action'] === 'challenge' || CHALLENGE_TITLE.test(body)
        || /\/(?:authwall|login|signin|checkpoint)(?:[/?#]|$)/i.test(reply.headers.location ?? '')) {
        throw firstPartyFailure(SOURCE, 'Published YANMAR surface reached an access boundary', {
          failureKind: 'blocked_or_access_denied', status: reply.status,
        })
      }
      if (rolePage && reply.status === 404) return null
      if (reply.status !== 200 || !MIME[format].test(reply.headers['content-type'] ?? '')) {
        throw firstPartyFailure(SOURCE, 'Published YANMAR response status or MIME changed', { status: reply.status })
      }
      if (!json) return body
      const payload = JSON.parse(body)
      if (payload.query !== new URL(url).searchParams.get('query')) {
        throw firstPartyFailure(SOURCE, 'YANMAR query response did not corroborate the exact public request')
      }
      return payload.result
    }

    const coverage = (jobs, reason, terminal) => {
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
        source: SOURCE, publisherVerified, boardGlobalTotal: globalTotal, boardIndiaTotal: indiaTotal, boardJapanTotal: japanTotal,
        companyGlobalTotal: null, companyIndiaTotal: null, companyJapanTotal: null, indiaRosterMatched,
        heldRoles, verifiedIndiaDetails: jobs.length, lifecycleCleanupAllowed: false, sourceScopeComplete: false,
        ...(terminal ? { terminal } : {}),
      } })
      return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: JOBS, firstParty: publisherVerified,
        listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: responses, reportedTotal: globalTotal,
        indiaFacetCount: indiaTotal, verifiedAt: now(), reason })
    }

    try {
      if (!hasOfficialHomepageSignal(await read(HOME, 'html')) || !hasOfficialJobsSignal(await read(JOBS, 'html'))) {
        return coverage([], 'yanmar-canonical-publisher-or-jobs-component-unverified')
      }
      publisherVerified = true
      const client = await read(CLIENT, 'javascript')
      const bridge = await read(SANITY_BRIDGE, 'javascript')
      const app = await read(JOBS_APP, 'javascript')
      const contract = bindCurrentJobsApp(client, bridge, app)
      const census = await read(censusUrl(contract), 'json')
      const india = exactCountry(census, 'India')
      const japan = exactCountry(census, 'Japan')
      const globalPage = verifiedPage(await read(listingUrl(contract), 'json'), 1)
      globalTotal = globalPage.count
      if (india.count > globalTotal || japan.count > globalTotal) {
        throw firstPartyFailure(SOURCE, 'YANMAR country facets exceed the reported board total')
      }
      indiaTotal = india.count
      japanTotal = japan.count

      const readIndia = async () => {
        const rows = []
        for (let page = 1; page <= Math.max(1, Math.ceil(india.count / 10)); page++) {
          const candidate = verifiedPage(await read(listingUrl(contract, india.slug, page), 'json'), page)
          if (candidate.count !== india.count) throw firstPartyFailure(SOURCE, 'YANMAR India facet and published list count disagree')
          rows.push(...candidate.data)
        }
        const ids = new Set(rows.map(row => row._id))
        if (ids.size !== rows.length || rows.some(row => !row._id || !row.title || !row.company?.name
          || !Array.isArray(row.workLocation) || !row.workLocation.some(location => location.country === 'India' && location.city))) {
          throw firstPartyFailure(SOURCE, 'YANMAR India listing lacks unique company, role, or location evidence')
        }
        return rows
      }

      const opening = await readIndia()
      const rolePages = []
      for (const row of opening) {
        const url = rolePageUrl(row.slug)
        const html = await read(url, 'html', true)
        if (html === null || !hasRoleArticle(html) || row.slug.includes('/') || row.slug === 'detail') {
          heldRoles.push({ id: row._id, url, status: html === null ? 404 : 200, reason: 'published-role-article-unverified' })
        } else rolePages.push({ row, url })
      }
      const jobs = []
      if (rolePages.length) {
        const article = bindCurrentArticleApp(client, await read(ARTICLE_APP, 'javascript'))
        for (const { row, url } of rolePages) {
          const details = await read(roleDetailUrl(article, row.slug), 'json')
          try {
            jobs.push(mappedRole(row, details, url, now()))
          } catch (error) {
            heldRoles.push({ id: row._id, url, status: 200, reason: error.message })
          }
        }
      }
      indiaRosterMatched = sameIndiaRoster(opening, await readIndia())
      if (!indiaRosterMatched) return coverage([], 'yanmar-india-opening-closing-roster-changed')
      return coverage(jobs, 'yanmar-published-global-board-india-scope-with-company-coverage-held')
    } catch (error) {
      callerSignal?.throwIfAborted()
      const reason = error.failureKind === 'blocked_or_access_denied' ? 'yanmar-public-access-boundary'
        : 'yanmar-current-board-or-role-scope-unverified'
      return coverage([], reason, { url: stage, status: error.status ?? null, reason: error.message })
    }
  },
})

export const run = async (options = {}) => createYanmarScraper(options).run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
