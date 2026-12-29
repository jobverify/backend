import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, activeIframeSources, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const HOMEPAGE_URL = 'https://graycommit.com/'
export const CAREERS_URL = 'https://www.graycommit.com/careers'
export const REDIRECT_HOMEPAGE_URL = 'https://www.graycommit.com/'
export const APPLY_URL = 'https://forms.gle/JRRyEqayaV32F3xC7'
export const COMPANY = 'Graycommit'
export const SOURCE = 'graycommit'
export const VERIFIED_ON = '2026-12-29'

const PRODUCT_TITLE = 'Graycommit Go: stock screener for NSE and US stocks'
const PRODUCT_OPERATOR = 'Ritlo Technologies Private Limited'
const ACCESS_STATUSES = new Set([401, 403, 429, 451])
const ACCESS_TITLE = /<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|Verify you are human)/i
const ACCESS_PATH = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const HIRING_URL = /(?:^|\/)(?:careers?|jobs?|openings|vacanc(?:ies|y)|recruitment|apply)(?:[/?#_.-]|$)|greenhouse\.io|jobs\.lever\.co|ashbyhq\.com|darwinbox|myworkdayjobs/i
const HIRING_LABEL = /\b(?:job openings|open positions|open roles|current openings|apply now|join our team|we(?:'re| are) hiring)\b|^(?:careers?|jobs?|openings|vacancies|apply)$/i

const INDIA_CITY_ALIASES = new Map([
  ['bangalore', 'Bangalore'],
  ['bengaluru', 'Bangalore'],
])

const normalizeText = (value) => String(value ?? '')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim() || null

const toAbsoluteUrl = (value, baseUrl = CAREERS_URL) => {
  const normalized = normalizeText(value)
  if (!normalized) return null

  try {
    return new URL(normalized, baseUrl).href
  } catch {
    return null
  }
}

const slugify = (value) => normalizeText(value)
  ?.toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '') || null

const normalizeCity = (value) => {
  const normalized = normalizeText(value)?.toLowerCase()
  if (!normalized) return null
  return INDIA_CITY_ALIASES.get(normalized) || null
}

const normalizeLocation = (value) => {
  const city = normalizeCity(value)
  if (!city) return null

  return {
    city,
    location: `${city}, India`,
    country: 'India',
  }
}

export const hasOfficialCareersSignal = (html) => {
  const page = String(html ?? '')

  return /graycommit/i.test(page)
    && /careers/i.test(page)
    && /apply\s+now/i.test(page)
    && new RegExp(APPLY_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(page)
}

export const extractBundleUrl = (html, pageUrl = CAREERS_URL) =>
  toAbsoluteUrl(
    String(html ?? '').match(/<script[^>]+src=["']([^"']*\/_expo\/static\/js\/web\/entry-[^"']+\.js)["']/i)?.[1]
    || String(html ?? '').match(/<script[^>]+src=["']([^"']*entry-[^"']+\.js)["']/i)?.[1],
    pageUrl,
  )

export const hasOfficialCareersShellSignal = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Graycommit\s*<\/title>/i.test(page)
    && /<div\s+id=["']root["']>\s*<\/div>/i.test(page)
    && /Use static rendering with Expo Router/i.test(page)
    && Boolean(extractBundleUrl(page, CAREERS_URL))
}

export const hasPublicCareersBundleSignal = (bundleText) => {
  const page = String(bundleText ?? '')

  return /careers/i.test(page)
    || /apply\s+now/i.test(page)
    || /forms\.gle|docs\.google\.com/i.test(page)
    || /current openings|open positions/i.test(page)
}

export const hasVerifiedNoPublicCareersSignal = (bundleText) => {
  const page = String(bundleText ?? '')

  return /graycommit/i.test(page)
    && !hasPublicCareersBundleSignal(page)
}

const extractArticleBlocks = (html) => [...String(html ?? '').matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)]
  .map((match) => match[1])

const extractCurrentCardJobs = (html) => {
  const jobs = []
  const source = String(html ?? '')

  for (const match of source.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const applyLabel = normalizeText(match[2])
    if (!/^apply now$/i.test(applyLabel || '')) continue

    const applyUrl = normalizeText(match[1])
    const prefix = source.slice(Math.max(0, match.index - 2500), match.index)
    const suffix = source.slice(match.index, Math.min(source.length, match.index + 2000))

    const title = [...prefix.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi)]
      .map((entry) => normalizeText(entry[1]))
      .filter(Boolean)
      .at(-1)

    const location = [...prefix.matchAll(/(?:icon-map-pin|map-pin)[\s\S]*?(?:<\/svg>|<\/span>)\s*([^<]+)\s*<\/div>/gi)]
      .map((entry) => normalizeText(entry[1]))
      .filter(Boolean)
      .at(-1)

    const locationData = normalizeLocation(location)
    const jobDescription = [...suffix.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((entry) => normalizeText(entry[1]))
      .filter(Boolean)
      .find((value) => !/ready to join our mission|current openings/i.test(value)) || null

    if (!title || !locationData || !applyUrl) continue

    const jobId = `${SOURCE}-${slugify(title)}-${slugify(locationData.city)}`
    jobs.push({
      title,
      company: COMPANY,
      department: null,
      location: locationData.location,
      city: locationData.city,
      country: locationData.country,
      jobId,
      requisitionId: jobId,
      sourceUrl: CAREERS_URL,
      applyUrl,
      employmentType: null,
      experienceRequired: null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription,
    })
  }

  return jobs
}

export const extractJobCards = (html) => {
  const articleJobs = extractArticleBlocks(html)
    .map((articleHtml) => {
      const title = normalizeText(articleHtml.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i)?.[1])
      const paragraphs = [...articleHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
        .map((match) => normalizeText(match[1]))
        .filter(Boolean)
      const locationData = normalizeLocation(paragraphs[0])
      const jobDescription = paragraphs[1] || null
      const applyUrl = normalizeText(
        articleHtml.match(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>\s*apply\s+now\s*<\/a>/i)?.[1],
      )

      if (!title || !locationData || !applyUrl) return null

      const jobId = `${SOURCE}-${slugify(title)}-${slugify(locationData.city)}`

      return {
        title,
        company: COMPANY,
        department: null,
        location: locationData.location,
        city: locationData.city,
        country: locationData.country,
        jobId,
        requisitionId: jobId,
        sourceUrl: CAREERS_URL,
        applyUrl,
        employmentType: null,
        experienceRequired: null,
        minimumQualification: null,
        preferredQualification: null,
        requiredSkills: [],
        postingDate: null,
        closingDate: null,
        jobDescription,
      }
    })
    .filter(Boolean)

  const jobsById = new Map(articleJobs.map((job) => [job.jobId, job]))
  for (const job of extractCurrentCardJobs(html)) {
    jobsById.set(job.jobId, job)
  }

  return [...jobsById.values()]
}

const readPublicPage = async (url, { fetchImpl = globalThis.fetch, signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: Error('Graycommit public response exceeds its body budget'),
    fetchImpl: (destination, init) => fetchImpl(destination, { ...init, credentials: 'omit', cache: 'no-store', headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    } }),
  })
  return { status: response.status, url: response.url, headers: response.headers,
    html: Buffer.from(response.bodyBase64, 'base64').toString('utf8') }
}

function hasAccessStop(page) {
  return ACCESS_STATUSES.has(Number(page.status)) || page.headers?.['cf-mitigated']?.toLowerCase() === 'challenge'
    || page.headers?.['x-amzn-waf-action']?.toLowerCase() === 'challenge'
    || ACCESS_TITLE.test(page.html) || ACCESS_PATH.test(page.headers?.location ?? '')
}

const resolvesTo = (href, base, destination) => typeof href === 'string' && URL.canParse(href, base)
  && new URL(href, base).href === destination

function isGraycommitProductHomepage(page, url) {
  if (page.status !== 200 || page.url !== url || !/^text\/html\b/i.test(page.headers?.['content-type'] ?? '')
    || activeIframeSources(page.html).length > 0 || activeRecruitmentNavigationDeclarations(page.html).length > 0
    || /"@type"\s*:\s*"JobPosting"/i.test(page.html)) return false

  const document = readNativeDocument(page.html)
  const head = activeHead(page.html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const footers = document.nodes(node => node.tag === 'footer')
  const main = document.nodes(node => node.tag === 'main')
  if (head.titles.length !== 1 || head.titles[0] !== PRODUCT_TITLE
    || !head.metas.some(meta => meta.property === 'og:site_name' && meta.content === COMPANY)
    || canonicals.length !== 1 || !resolvesTo(canonicals[0].attrs.href, url, HOMEPAGE_URL)
    || main.length !== 1 || footers.length !== 1 || document.nodes(node => node.tag === 'base').length > 0
    || !document.text(footers[0]).includes(`Operated by ${PRODUCT_OPERATOR}`)) return false

  const isProduct = document.nodes(node => node.tag === 'h1' && document.text(node) === 'Data, not tips. For the stocks you own.', main[0]).length === 1
  const hiringSignals = document.nodes(node => ['a', 'button', 'form', 'h1', 'h2', 'h3'].includes(node.tag)
    && (HIRING_LABEL.test([document.text(node), node.attrs['aria-label'], node.attrs.title].filter(Boolean).join(' '))
      || ['href', 'action', 'data-href', 'data-url'].some(key => HIRING_URL.test(node.attrs[key] ?? ''))))
  return isProduct && hiringSignals.length === 0
}

function holdsGraycommitInventory(surface, pagesFetched, verifiedAt, reason) {
  return attachInventoryEvidence([], { status: 'coverage-gap', firstParty: true, surface, pagesFetched, verifiedAt,
    listingComplete: false, lifecycleCleanupAllowed: false, reportedTotal: null, indiaFacetCount: null, reason })
}

export const createGraycommitScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchText, fetchImpl, signal } = {}) {
    const readPage = async url => {
      signal?.throwIfAborted()
      const page = fetchText ? { status: 200, url, html: await fetchText(url) } : await readPublicPage(url, { fetchImpl, signal })
      signal?.throwIfAborted()
      if (hasAccessStop(page)) {
        throw Object.assign(new Error(`Graycommit public access boundary for ${url} (HTTP ${page.status})`), {
          status: page.status, failureKind: 'blocked_or_access_denied', softFailure: true, upstreamOutage: true, abortRetries: true,
        })
      }
      return page
    }

    const careersPage = await readPage(CAREERS_URL)
    if (careersPage.status === 307 && careersPage.url === CAREERS_URL
      && resolvesTo(careersPage.headers?.location, CAREERS_URL, REDIRECT_HOMEPAGE_URL)) {
      const redirectHome = await readPage(REDIRECT_HOMEPAGE_URL)
      if (!isGraycommitProductHomepage(redirectHome, REDIRECT_HOMEPAGE_URL)) {
        throw new Error('Graycommit verified product publisher or recruitment surface changed')
      }
      const canonicalHome = await readPage(HOMEPAGE_URL)
      if (!isGraycommitProductHomepage(canonicalHome, HOMEPAGE_URL)) {
        throw new Error('Graycommit verified canonical product publisher or recruitment surface changed')
      }
      return holdsGraycommitInventory(HOMEPAGE_URL, 3, now(),
        'graycommit-careers-redirects-to-verified-product-site;india-and-company-vacancy-scope-unknown')
    }

    if (careersPage.status !== 200 || careersPage.url !== CAREERS_URL) {
      throw new Error('Graycommit official careers surface changed; refusing to scrape')
    }
    const careersHtml = careersPage.html

    if (hasOfficialCareersSignal(careersHtml)) {
      const jobs = extractJobCards(careersHtml)

      if (jobs.length === 0) {
        throw new Error('Graycommit verified careers page no longer exposes the expected India opening')
      }

      return jobs.map((job) => ({
        ...job,
        source: SOURCE,
        link: job.applyUrl,
        scrapedAt: now(),
      }))
    }

    if (!hasOfficialCareersShellSignal(careersHtml)) {
      throw new Error('Graycommit official careers surface changed; refusing to scrape')
    }

    const bundleUrl = extractBundleUrl(careersHtml, CAREERS_URL)
    const bundle = new URL(bundleUrl)
    if (bundle.origin !== new URL(CAREERS_URL).origin || bundle.username || bundle.password || bundle.search || bundle.hash
      || !/^\/_expo\/static\/js\/web\/entry-[0-9a-f]+\.js$/i.test(bundle.pathname)
      || readNativeDocument(careersHtml).nodes(node => node.tag === 'script' && resolvesTo(node.attrs.src, CAREERS_URL, bundleUrl)).length !== 1) {
      throw new Error('Graycommit verified careers shell bundle declaration changed')
    }
    const bundlePage = await readPage(bundleUrl)
    if (bundlePage.status !== 200 || bundlePage.url !== bundleUrl) {
      throw new Error('Graycommit verified careers shell bundle response changed')
    }
    const bundleText = bundlePage.html

    if (hasPublicCareersBundleSignal(bundleText)) {
      throw new Error('Graycommit careers surface now exposes public listings and needs a structured scraper')
    }

    if (!hasVerifiedNoPublicCareersSignal(bundleText)) {
      throw new Error('Graycommit verified careers shell changed; refusing to assume no public jobs')
    }

    return holdsGraycommitInventory(CAREERS_URL, 2, now(),
      'graycommit-historical-expo-shell-without-public-listings;india-and-company-vacancy-scope-unknown')
  },
})

export const run = async ({ now, ...options } = {}) => createGraycommitScraper({ now }).run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  console.log(`Running Graycommit scraper standalone (${isDryRun ? 'dry-run' : 'live'})...`)
  const jobs = await run()
  console.log(`\nTotal India jobs scraped: ${jobs.length}`)
  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
    console.log(`Dry run - wrote ${jobs.length} jobs to jobs.json`)
  } else {
    const result = await saveToDB(jobs, SOURCE)
    console.log('DB result:', result)
    process.exit(0)
  }
}
