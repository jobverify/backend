import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const HOMEPAGE_URL = 'https://www.optym.com/'
export const CAREERS_URL = 'https://www.optym.com/careers'
const LINKEDIN_JOBS_URL = 'https://www.linkedin.com/company/optym-/jobs/'

const PUBLIC_LISTING_PATTERN = /<(?:article|li|div|section)[^>]+(?:job[-\s_]?(?:card|listing|result)|career[-\s_]?(?:listing|opening)|opening[-\s_]?(?:card|item)|position[-\s_]?(?:card|item))[^>]*>|<a[^>]+href=["'][^"']*(?:jobs\.lever\.co|boards\.greenhouse\.io|ashbyhq\.com|myworkdayjobs|workdayjobs|smartrecruiters|\/(?:jobs|careers)\/[^"']+)["'][^>]*>[^<]*(?:apply|view|details|role|opening)|\b(?:current openings?|job openings?|requisition id|job id)\b/i

const hasLegacyHomepageSignal = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Transportation\s+Optimization\s+Software\s*\|\s*Optym\s*<\/title>/i.test(page)
    && /The best move,\s*out of billions\./i.test(page)
    && /We help transportation companies across road and rail make better decisions about their freight/i.test(page)
    && /drivers routed daily/i.test(page)
    && /Roadrunner/i.test(page)
}

const hasCanonical = (document, url) => {
  const links = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return links.length === 1 && URL.canParse(links[0].attrs.href) && new URL(links[0].attrs.href).href === url
}

const hasCurrentHomepageSignal = (html) => {
  const { titles, metas } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== 'Transportation Optimization Software | Optym'
    || !metas.some(meta => meta.property === 'og:title' && meta.content === titles[0])) return false

  const document = readNativeDocument(html)
  return hasCanonical(document, HOMEPAGE_URL)
    && document.nodes(node => node.tag === 'h1' && document.text(node) === 'The best move, out of billions.').length === 1
    && document.nodes(node => node.tag === 'a' && URL.canParse(node.attrs.href, HOMEPAGE_URL)
      && new URL(node.attrs.href, HOMEPAGE_URL).href === CAREERS_URL && /\bCareers\b/.test(document.text(node))).length > 0
}

export const hasOfficialHomepageSignal = html => hasLegacyHomepageSignal(html) || hasCurrentHomepageSignal(html)

const hasLinkedInJobHandoff = html => {
  const document = readNativeDocument(html)
  return hasCanonical(document, CAREERS_URL)
    && document.nodes(node => node.tag === 'a' && node.attrs.href === LINKEDIN_JOBS_URL
      && document.text(node) === 'See open roles').length === 1
}

export const hasOfficialCareersSignal = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Careers at Optym\s*\|\s*Join Our Team\s*<\/title>/i.test(page)
    && /Build your career in logistics technology\. Explore open roles and see how you can help optimize global transportation at Optym\./i.test(page)
    && /Optym is where amazing people \(like you\) do their best work\./i.test(page)
    && /Optymers around the world/i.test(page)
    && /See open roles/i.test(page)
}

export const pageExposesPublicJobListings = (html) => (
  PUBLIC_LISTING_PATTERN.test(String(html ?? ''))
)

const defaultFetchText = (url) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': 'Mozilla/5.0 (compatible; JobverifyCareerScraper/1.0)',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: 'optym',
  timeoutMs: 15000,
})

export const createOptymScraper = () => ({
  async run({ fetchText = defaultFetchText } = {}) {
    const homepageHtml = await fetchText(HOMEPAGE_URL)
    const legacyHomepage = hasLegacyHomepageSignal(homepageHtml)
    const currentHomepage = !legacyHomepage && hasCurrentHomepageSignal(homepageHtml)
    if (!legacyHomepage && !currentHomepage) {
      throw new Error('Optym homepage no longer matches the verified official public site')
    }

    const careersHtml = await fetchText(CAREERS_URL)
    if (!hasOfficialCareersSignal(careersHtml)) {
      throw new Error('Optym careers page no longer matches the verified official public site shape')
    }

    if (pageExposesPublicJobListings(careersHtml)) {
      throw new Error('Optym careers page now appears to expose public job listings')
    }

    if (currentHomepage) {
      if (!hasLinkedInJobHandoff(careersHtml)) throw Error('Optym current careers handoff changed')
      return attachInventoryEvidence([], {
        status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
        pagesFetched: 2, reportedTotal: null, indiaFacetCount: null, lifecycleCleanupAllowed: false,
        verifiedAt: new Date().toISOString(), reason: 'current-optym-careers-delegates-to-unverified-external-inventory',
      })
    }

    return []
  },
})

export const run = async (options = {}) => createOptymScraper().run(options)
