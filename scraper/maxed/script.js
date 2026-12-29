import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'maxed'
export const COMPANY = 'MaxEd'
export const HOMEPAGE_URL = 'https://maxed.in/'
export const PAGE_SITEMAP_URL = 'https://maxed.in/page-sitemap.xml'
export const INTERNSHIP_URL = 'https://maxed.in/internship/'
export const COMPANY_DOMAIN = 'maxed.in'
export const SHARED_APPLY_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdxey-T9eLNQxKTxrORZ7A4kOSRa1kls0rZQIyXlV8KDXUUfw/viewform'
export const MISSING_ROUTE_URLS = [
  'https://maxed.in/careers/',
  'https://maxed.in/jobs/',
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const JOB_TITLE = 'Internship Program'
const JOB_DESCRIPTION =
  'Launch your career with the MaxEd Internship Program across market research, data analytics, and HR operations. The verified public program highlights hands-on learning, mentorship, diverse exposure, networking opportunities, and career development.'
const CURRENT_HOMEPAGE_TITLE = 'Market Research Company in South India | MaxEd'
const CURRENT_INTERNSHIP_TITLE = 'Internship in Market Research, Data Analytics & HR | MaxEd'
const CURRENT_PROGRAM_TRACKS = ['Market Research', 'Data Analytics', 'HR & Operations']

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#x([0-9a-f]+);/gi, (_, codePoint) => String.fromCodePoint(Number.parseInt(codePoint, 16)))
  .replace(/&#(\d+);/g, (_, codePoint) => String.fromCodePoint(Number.parseInt(codePoint, 10)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;|&#038;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&ndash;|&#8211;|&mdash;|&#8212;/gi, '-')

const normalizeWhitespace = (value) => decodeHtmlEntities(String(value ?? ''))
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim() || null

const stripTags = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<(br|\/p|\/div|\/section|\/article|\/li|\/ul|\/ol|\/h[1-6])\b[^>]*>/gi, '\n')
  .replace(/<(p|div|section|article|li|ul|ol|h[1-6])\b[^>]*>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')

const normalizeVisibleText = (value) => normalizeWhitespace(stripTags(value)) || ''

const createTimeoutSignal = (timeoutMs) => {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return undefined
  }

  if (typeof AbortSignal?.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs)
  }

  const controller = new AbortController()
  setTimeout(() => controller.abort(), timeoutMs)
  return controller.signal
}

const defaultFetchPage = async (url, { signal, exactResponse = false } = {}) => {
  const timeout = createTimeoutSignal(15000)
  const response = await fetch(url, {
    redirect: exactResponse ? 'manual' : 'follow',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    signal: signal && timeout ? AbortSignal.any([signal, timeout]) : signal ?? timeout,
  })

  return {
    status: response.status,
    url: response.url,
    headers: { 'cf-mitigated': response.headers.get('cf-mitigated') },
    html: await response.text(),
  }
}

export const hasVerifiedInternshipLink = (html) =>
  /href=["'](?:https:\/\/maxed\.in\/internship\/|\/internship\/)["']/i.test(String(html ?? ''))

const hasHistoricalHomepageSignal = (html) => {
  const page = String(html ?? '')
  const text = normalizeVisibleText(page).toLowerCase()

  return /<title>\s*Research and Consulting\s*\|\s*MaxEd\s*<\/title>/i.test(page)
    && text.includes('cochin, kerala')
    && text.includes('maxed, an initiative from i-mira knowledge solutions offers data analytics and curated market intelligence solutions')
    && text.includes('conducted the largest opinion survey in kerala')
    && text.includes('90+ research projects across kerala, karnataka, tamil nadu, telangana, and andhra pradesh')
    && text.includes('first company to publish kerala-specific industry sector reports')
    && hasVerifiedInternshipLink(page)
}

const currentPublication = (html, url, title, pageName) => {
  try {
    const { titles } = activeHead(html)
    if (titles.length !== 1 || titles[0] !== title) return null
    const document = readNativeDocument(html)
    const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    if (canonicals.length !== 1 || canonicals[0].attrs.href !== url || document.nodes(node => node.tag === 'base').length) return null
    const graph = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && !node.attrs.src)
      .flatMap(node => { const value = JSON.parse(node.raw); return value?.['@graph'] ?? [value] })
    const byId = id => graph.filter(node => node?.['@id'] === id)
    const pages = byId(url + '#webpage')
    const organizations = byId(HOMEPAGE_URL + '#organization')
    const parents = byId(HOMEPAGE_URL + '#parent-organization')
    if (pages.length !== 1 || organizations.length !== 1 || parents.length !== 1) return null
    const [page] = pages, [organization] = organizations, [parent] = parents
    if (page['@type'] !== 'WebPage' || page.name !== pageName || page.url !== url
      || organization['@type'] !== 'Organization' || organization.name !== COMPANY || organization.url !== HOMEPAGE_URL
      || organization.parentOrganization?.['@id'] !== parent['@id']
      || parent['@type'] !== 'Organization' || parent.name !== 'i-miRa Knowledge Solutions') return null
    return { document, graph }
  } catch {
    return null
  }
}

const hasCurrentHomepageSignal = html => {
  const publication = currentPublication(html, HOMEPAGE_URL, CURRENT_HOMEPAGE_TITLE, 'Home')
  if (!publication) return false
  const { document } = publication
  const handoffs = document.nodes(node => node.tag === 'a' && document.text(node) === 'Internship')
  return handoffs.length > 0 && handoffs.every(node => node.attrs.href === INTERNSHIP_URL && !node.attrs.onclick)
}

export const hasOfficialHomepageSignal = html => hasCurrentHomepageSignal(html) || hasHistoricalHomepageSignal(html)

const currentProgramTracks = html => {
  const publication = currentPublication(html, INTERNSHIP_URL, CURRENT_INTERNSHIP_TITLE, 'Internship')
  if (!publication) return null
  const { document, graph } = publication
  if (graph.some(node => [node?.['@type']].flat().includes('JobPosting'))) return null
  const programs = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'mx-int'))
  if (programs.length !== 1) return null
  const [program] = programs
  const sections = document.nodes(node => node.tag === 'section' && document.nodes(heading => heading.tag === 'h2'
    && document.text(heading) === 'Three tracks, real work', node).length === 1, program)
  if (sections.length !== 1) return null
  const tracks = document.nodes(node => node.tag === 'h3', sections[0]).map(node => document.text(node))
  if (tracks.length !== CURRENT_PROGRAM_TRACKS.length || tracks.some((track, index) => track !== CURRENT_PROGRAM_TRACKS[index])) return null
  if (!document.text(program).includes('Apply online through the MaxEd application form')) return null
  const links = document.nodes(node => node.tag === 'a' && node.attrs.href, program)
  const applications = links.filter(node => /^Apply now(?:\s*(?:→|&rarr;))?$/i.test(document.text(node)))
  if (applications.length !== 2 || !applications.every(node => node.attrs.href === SHARED_APPLY_URL && !node.attrs.onclick)) return null
  const contactOnly = links.filter(node => !applications.includes(node)).every(node =>
    node.attrs.href === '/contact-us/' || /^tel:\+?\d+$/.test(node.attrs.href) || /^\/cdn-cgi\/l\/email-protection#[\da-f]+$/i.test(node.attrs.href))
  return contactOnly ? tracks : null
}

export const hasVerifiedPageSitemapSignal = (xml) => {
  const page = String(xml ?? '')

  return /<urlset\b/i.test(page)
    && /<loc>\s*https:\/\/maxed\.in\/\s*<\/loc>/i.test(page)
    && /<loc>\s*https:\/\/maxed\.in\/internship\/\s*<\/loc>/i.test(page)
    && /<loc>\s*https:\/\/maxed\.in\/internship-dashboard\/\s*<\/loc>/i.test(page)
}

export const extractApplyUrl = (html) =>
  normalizeWhitespace(
    String(html ?? '').match(
      /href=["'](https:\/\/docs\.google\.com\/forms\/d\/e\/1FAIpQLSdxey-T9eLNQxKTxrORZ7A4kOSRa1kls0rZQIyXlV8KDXUUfw\/viewform)["']/i,
    )?.[1],
  )

export const hasOfficialInternshipSignal = (html) => {
  const page = String(html ?? '')
  const text = normalizeVisibleText(page).toLowerCase()

  return /<title>\s*Internship(?:2025)?\s*-\s*MaxEd\s*-\s*Best Market Research Agency\s*<\/title>/i.test(page)
    && text.includes('launch your career with the maxed internship program')
    && text.includes('market research, data analytics, and hr operations')
    && text.includes('key benefits of the program')
    && text.includes('hands-on learning')
    && text.includes('mentorship')
    && text.includes('diverse exposure')
    && text.includes('networking opportunities')
    && text.includes('career development')
    && text.includes('your future starts here')
    && extractApplyUrl(page) === SHARED_APPLY_URL
}

export const isVerifiedMissingRoute = ({ status, html } = {}) => {
  const page = String(html ?? '')
  const text = normalizeVisibleText(page).toLowerCase()

  return status === 404
    && /<title>\s*Page not found\s*-\s*MaxEd\s*-\s*Best Market Research Agency\s*<\/title>/i.test(page)
    && text.includes("the page can't be found")
    && text.includes('explore business events services about')
}

const buildInternshipJob = () => ({
  title: JOB_TITLE,
  company: COMPANY,
  department: 'Internship',
  location: 'India',
  city: null,
  country: 'India',
  jobId: 'maxed-internship-program',
  requisitionId: 'maxed-internship',
  sourceUrl: INTERNSHIP_URL,
  applyUrl: SHARED_APPLY_URL,
  employmentType: 'Internship',
  experienceRequired: null,
  minimumQualification: null,
  preferredQualification: null,
  requiredSkills: [],
  postingDate: null,
  closingDate: null,
  jobDescription: JOB_DESCRIPTION,
  remoteStatus: null,
})

export const extractPublicJobs = (html) => {
  if (!hasOfficialInternshipSignal(html)) {
    throw new Error('MaxEd internship page no longer matches the verified official public opportunity surface')
  }

  const applyUrl = extractApplyUrl(html)
  if (applyUrl !== SHARED_APPLY_URL) {
    throw new Error('MaxEd internship page no longer exposes the verified shared Google Form apply route')
  }

  return [buildInternshipJob()]
}

export const createMaxEdScraper = () => ({
  async run({ fetchPage = defaultFetchPage, signal } = {}) {
    signal?.throwIfAborted()
    const homepage = await fetchPage(HOMEPAGE_URL, { signal })
    signal?.throwIfAborted()
    const currentHomepage = homepage.url === HOMEPAGE_URL && hasCurrentHomepageSignal(homepage.html)
    if (homepage.status !== 200 || homepage.headers?.['cf-mitigated'] === 'challenge'
      || (!currentHomepage && !hasHistoricalHomepageSignal(homepage.html))) {
      throw Object.assign(new Error('MaxEd homepage no longer matches the verified official public site'), {
        status: homepage.status, abortRetries: true, lifecycleCleanupAllowed: false,
      })
    }

    if (currentHomepage) {
      const program = await fetchPage(INTERNSHIP_URL, { signal, exactResponse: true })
      signal?.throwIfAborted()
      if (program.status !== 200 || program.url !== INTERNSHIP_URL || program.headers?.['cf-mitigated'] === 'challenge') {
        throw Object.assign(new Error('MaxEd current internship response is unavailable'), {
          status: program.status, abortRetries: true, lifecycleCleanupAllowed: false,
        })
      }
      const tracks = currentProgramTracks(program.html)
      if (!tracks) throw new Error('MaxEd reviewed current internship enrollment changed')
      // The tracks describe a shared program. They have no role-level inventory or apply links.
      const jobs = attachInventoryEvidence([], { status: 'coverage-gap', surface: INTERNSHIP_URL, firstParty: true,
        listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
        verifiedAt: new Date().toISOString(), reason: 'current-maxed-internship-shared-enrollment',
      })
      attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'role-areas',
        observedRecordCount: tracks.length, observedVacancyCount: 0, sourceScopeComplete: false,
      })
      return jobs
    }

    const pageSitemap = await fetchPage(PAGE_SITEMAP_URL, { signal })
    if (pageSitemap.status !== 200 || !hasVerifiedPageSitemapSignal(pageSitemap.html)) {
      throw new Error('MaxEd page sitemap no longer matches the verified official public structure')
    }

    const internshipPage = await fetchPage(INTERNSHIP_URL, { signal })
    if (internshipPage.status !== 200) {
      throw new Error(`MaxEd internship page returned HTTP ${internshipPage.status}`)
    }

    const jobs = extractPublicJobs(internshipPage.html)

    for (const url of MISSING_ROUTE_URLS) {
      const missingRoute = await fetchPage(url, { signal })
      if (!isVerifiedMissingRoute(missingRoute)) {
        throw new Error(`MaxEd missing-route behavior changed materially for ${url}`)
      }
    }

    return jobs.map((job) => ({
      ...job,
      source: SOURCE,
      link: job.applyUrl || job.sourceUrl,
      scrapedAt: new Date().toISOString(),
    }))
  },
})

export const run = async (options = {}) => createMaxEdScraper().run(options)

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
