import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'ubayog'
export const COMPANY = 'Ubayog'
export const HOMEPAGE_URL = 'https://ubayog.com/'
export const ABOUT_URL = 'https://ubayog.com/about'
export const CONTACT_URL = 'https://ubayog.com/contact'
const LEGAL_OPERATOR = 'Loveall Innovations Pvt Ltd'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#x([0-9a-f]+);/gi, (_, codePoint) => String.fromCodePoint(Number.parseInt(codePoint, 16)))
  .replace(/&#(\d+);/g, (_, codePoint) => String.fromCodePoint(Number.parseInt(codePoint, 10)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&apos;|&rsquo;|&#39;/gi, "'")
  .replace(/&mdash;|&ndash;/gi, '-')

const normalizeWhitespace = (value) => decodeHtmlEntities(value)
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const stripTags = (value) => normalizeWhitespace(
  String(value ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' '),
)

const normalizeMarkup = (value) => normalizeWhitespace(
  String(value ?? '')
    .replace(/\u2019/g, "'")
    .replace(/[\u2013\u2014]/g, '-'),
)

const defaultFetchPage = async (url, { fetchImpl = fetch, signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: new Error('Ubayog publisher exceeded the public read bound'),
    fetchImpl: (request, init) => fetchImpl(request, {
      ...init,
      credentials: 'omit',
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
    }),
  })

  return {
    status: response.status,
    url: response.url,
    accessChallenge: response.headers['cf-mitigated'] === 'challenge' || response.headers['x-amzn-waf-action'] === 'challenge',
    html: Buffer.from(response.bodyBase64, 'base64').toString('utf8'),
  }
}

const officialCurrentDocument = (html, title, heading, canonical) => {
  const { titles } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== title) return null
  const document = readNativeDocument(html)
  if (document.nodes(node => node.tag === 'base').length) return null
  if (canonical) {
    const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    if (canonicals.length !== 1 || canonicals[0].attrs.href !== canonical) return null
  }
  if (!document.nodes(node => node.tag === 'h1').some(node => heading.test(document.text(node)))) return null
  return document
}

const hasOperatorFooter = document => document.nodes(node => node.tag === 'footer')
  .some(node => document.text(node).includes(LEGAL_OPERATOR))

export const hasOfficialHomepageSignal = (html) => {
  const current = officialCurrentDocument(html, 'Ubayog | AI-Native Asset Marketplace', /^Turn what['’]s idle into income$/i)
  if (current && hasOperatorFooter(current)) return true
  const markup = normalizeMarkup(html)
  const text = stripTags(html).toLowerCase()

  return /<title>\s*Ubayog\s*\|\s*AI-Native Asset Marketplace\s*<\/title>/i.test(markup)
    && text.includes('turn your unused things into income')
    && text.includes("find what you need. list what you don't.")
    && text.includes('the autonomous ai ecosystem that works 24/7')
    && text.includes("hi! i'm yogu")
    && text.includes('how ubayog works')
    && text.includes('loveall innovations pvt ltd')
}

export const hasOfficialAboutSignal = (html) => {
  const current = officialCurrentDocument(html, 'About Ubayog | Ubayog', /^India['’]s AI-Powered Resource Marketplace\s*\.$/i, ABOUT_URL)
  if (current && current.nodes(node => node.tag === 'p').some(node =>
    current.text(node).includes(`Ubayog is operated by ${LEGAL_OPERATOR}, building in India.`))) return true
  const markup = normalizeMarkup(html)
  const text = stripTags(html).toLowerCase()

  return /<title>\s*Ubayog\s*\|\s*AI-Native Asset Marketplace\s*<\/title>/i.test(markup)
    && text.includes('understanding ubayog')
    && text.includes("ubayog is india's first ai-native asset marketplace")
    && text.includes('your personal ai broker, lawyer, negotiator, and logistics manager')
    && text.includes('verified users')
    && text.includes('secure communication')
    && text.includes('multiple business models')
}

export const hasOfficialContactSignal = (html) => {
  const current = officialCurrentDocument(html, 'Contact Us | Ubayog', /^Let['’]s Connect$/i, CONTACT_URL)
  if (current && hasOperatorFooter(current) && current.nodes(node => node.tag === 'a'
    && node.attrs.href === 'mailto:support@ubayog.com' && current.text(node).includes('support@ubayog.com')).length > 0) return true
  const markup = normalizeMarkup(html)
  const text = stripTags(html).toLowerCase()

  return /<title>\s*Ubayog\s*\|\s*AI-Native Asset Marketplace\s*<\/title>/i.test(markup)
    && text.includes("let's connect")
    && text.includes('have questions about ubayog? need help setting up an ai agent?')
    && text.includes('support@ubayog.com')
    && text.includes('+91 8050850580')
    && text.includes('loveall innovations pvt ltd')
}

export const hasVerifiedNotFoundSignal = (html) => {
  const markup = normalizeMarkup(html)
  const text = stripTags(html).toLowerCase()

  return /<title>\s*Ubayog\s*\|\s*AI-Native Asset Marketplace\s*<\/title>/i.test(markup)
    && text.includes('404')
    && text.includes('oops! page not found')
    && text.includes("yogu searched everywhere but couldn't find this page.")
    && text.includes("let's get you back on track.")
    && text.includes('go home')
    && text.includes('explore marketplace')
}

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /\bcareers?\b/i,
  /\bjobs?\b/i,
  /\bhiring\b/i,
  /\bopen(?:ing|ings)\b/i,
  /\bjoin our team\b/i,
  /\bwork with us\b/i,
  /jobs\.lever\.co/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /recruitee/i,
  /zohorecruit/i,
  /freshteam/i,
  /darwinbox/i,
  /apply now/i,
  /current openings/i,
]

export const hasUnexpectedPublicJobsSignal = (html) => {
  const markup = normalizeMarkup(html)
  return PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(markup))
}

const fail = (message, evidence) => Object.assign(new Error(message), {
  abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false, ...evidence,
})

export const createUbayogScraper = () => ({
  async run({ fetchPage = defaultFetchPage, fetchImpl, signal, now = () => new Date() } = {}) {
    const receipts = []
    const read = async (url, label, matcher) => {
      signal?.throwIfAborted()
      const page = await fetchPage(url, { fetchImpl, signal })
      signal?.throwIfAborted()
      const status = page?.status
      const finalUrl = page?.url ?? page?.finalUrl
      const accessChallenge = page?.accessChallenge || /<title[^>]*>\s*Just a moment|\bcf-chl-|\bchallenge-platform\b/i.test(page?.html ?? '')
      if (accessChallenge || [401, 403, 406, 407, 429, 451].includes(status)) {
        throw fail(`Ubayog ${label} access blocked`, { failureKind: 'blocked_or_access_denied', status, requestedUrl: url, finalUrl })
      }
      if (status !== 200 || finalUrl !== url || !matcher(page?.html) || hasUnexpectedPublicJobsSignal(page.html)) {
        throw fail(`Ubayog verified official ${label} no longer matches the trusted publisher`, {
          failureKind: 'surface_drift_or_fail_closed', status, requestedUrl: url, finalUrl,
        })
      }
      receipts.push({ url, finalUrl, status })
      return page.html
    }
    const homepage = await read(HOMEPAGE_URL, 'homepage', hasOfficialHomepageSignal)
    const document = readNativeDocument(homepage)
    if (document.nodes(node => node.tag === 'base').length) throw fail('Ubayog homepage changed the navigation base')
    const informationPages = [
      { url: ABOUT_URL, label: 'about page', link: 'About Us', matcher: hasOfficialAboutSignal },
      { url: CONTACT_URL, label: 'contact page', link: 'Contact Us', matcher: hasOfficialContactSignal },
    ]
    for (const page of informationPages) {
      if (document.nodes(node => node.tag === 'a' && document.text(node) === page.link && URL.canParse(node.attrs.href, HOMEPAGE_URL)
        && new URL(node.attrs.href, HOMEPAGE_URL).href === page.url).length) await read(page.url, page.label, page.matcher)
    }
    const jobs = []
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      source: SOURCE, receipts, operator: LEGAL_OPERATOR, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null,
      lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched: receipts.length, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(),
      reason: 'marketplace-publisher-recruitment-inventory-unverified',
    })
  },
})

export const run = async (options = {}) => createUbayogScraper().run(options)

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
