import { hasPublisherLink, runCurrentPublisherHandoff } from '../../scraper-support/native-sources/currentPublisherHandoff.js'

export const SOURCE = 'cibersitesindia'
export const COMPANY = 'CIBERsites India'
export const HOMEPAGE_URL = 'https://www.ciber.com/'
export const CAREERS_URL = 'https://www.ciber.com/careers'
export const EXACT_NAME_HOST_URL = 'https://www.cibersites.com/'
export const EXACT_NAME_INDIA_HOST_URL = 'https://www.cibersitesindia.com/'
export const REDIRECT_TARGET_URL = 'https://www.htcinc.com/'
export const HTC_CAREERS_URL = 'https://www.htcinc.com/careers/'

export const PROVIDER_METADATA = {
  source: SOURCE,
  companyName: COMPANY,
  officialBrandName: 'CIBERsites India',
  adapter: 'script',
  modulePath: '../../scraper/cibersitesindia/script.js',
  homepageUrl: HOMEPAGE_URL,
  companyCareerPage: CAREERS_URL,
  atsPlatform: 'official-htc-careers-handoff',
  countryFilter: 'India',
  paginationStrategy: 'exact-ciber-publisher-to-declared-htc-careers',
  extractionStrategy: 'current-htc-careers-cibersites-india-employer-scope-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'ciber.com',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary:
    'The exact CIBER corporate and Careers URLs both declare HTC Global Services. Its homepage publishes the HTC Careers page. Current CIBERsites India vacancy authority and totals remain unknown.',
  dryRunFile: 'cibersitesindia/jobs.json',
}

const normalizeFinalUrl = (value) => {
  try {
    const normalized = new URL(String(value ?? ''))
    normalized.hash = ''
    return normalized.toString()
  } catch {
    return null
  }
}

export const isExpectedHtcRedirect = (response = {}) =>
  Number(response?.status) === 200 && normalizeFinalUrl(response?.url) === REDIRECT_TARGET_URL

export const isExpectedUnreachableSurface = (response = {}) =>
  Boolean(response?.error) || !Number.isFinite(Number(response?.status))

const currentProfile = {
  source: SOURCE,
  urls: [CAREERS_URL, HOMEPAGE_URL, REDIRECT_TARGET_URL, HTC_CAREERS_URL],
  redirects: [[CAREERS_URL, 302, REDIRECT_TARGET_URL], [HOMEPAGE_URL, 302, REDIRECT_TARGET_URL]],
  async observe({ readDocument, requireRedirect, requireScope }) {
    await requireRedirect(CAREERS_URL, REDIRECT_TARGET_URL, 'CIBER Careers no longer declares the observed HTC homepage')
    await requireRedirect(HOMEPAGE_URL, REDIRECT_TARGET_URL, 'The CIBER homepage no longer declares the same HTC publisher')
    const homepage = await readDocument(REDIRECT_TARGET_URL)
    requireScope(homepage.titles.some(title => /\|\s*HTC Global Services$/i.test(title))
      && hasPublisherLink(homepage.document, REDIRECT_TARGET_URL, HTC_CAREERS_URL, /^careers$/i),
    'The HTC Global Services homepage no longer declares the observed Careers page')
    const careers = await readDocument(HTC_CAREERS_URL)
    requireScope(careers.titles.some(title => /^Careers\b.*\bHTC$/i.test(title))
      && careers.document.nodes(node => /^h[1-3]$/.test(node.tag) && careers.document.text(node) === 'Current Opportunities').length > 0,
    'The declared Careers page no longer identifies the HTC opportunities publisher')
    requireScope(!careers.document.nodes(node => node.tag === 'body')
      .some(node => /\bCIBERsites\b|\bCIBER India\b/i.test(careers.document.text(node))),
    'HTC Careers names CIBERsites in a recruiting context that needs separate employer scope verification')
    return { surface: HTC_CAREERS_URL, reason: 'htc-careers-cibersites-india-employer-scope-unverified',
      observations: { publisher: 'HTC Global Services', cibersitesIndiaEmployerScopeVerified: false } }
  },
}

export const run = async (options = {}) => {
  const { fetchPage } = options
  if (!fetchPage) return runCurrentPublisherHandoff(options, currentProfile)
  const homepage = await fetchPage(HOMEPAGE_URL)
  if (!isExpectedHtcRedirect(homepage)) {
    throw new Error('CIBERsites India verified exact-name homepage redirect changed materially')
  }

  const careersPage = await fetchPage(CAREERS_URL)
  if (!isExpectedHtcRedirect(careersPage)) {
    throw new Error('CIBERsites India verified exact-name careers redirect changed materially')
  }

  const exactNameHost = await fetchPage(EXACT_NAME_HOST_URL)
  if (!isExpectedUnreachableSurface(exactNameHost)) {
    throw new Error('CIBERsites India exact-name public host became reachable; replace the fail-closed sentinel with a verified scraper')
  }

  const exactNameIndiaHost = await fetchPage(EXACT_NAME_INDIA_HOST_URL)
  if (!isExpectedUnreachableSurface(exactNameIndiaHost)) {
    throw new Error('CIBERsites India exact-name India host became reachable; replace the fail-closed sentinel with a verified scraper')
  }

  return []
}

