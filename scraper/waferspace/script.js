import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { hasPublisherLink, runCurrentPublisherHandoff } from '../../scraper-support/native-sources/currentPublisherHandoff.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'waferspace'
export const COMPANY = 'Wafer Space'
export const HOMEPAGE_URL = 'https://waferspace.com/'
export const REDIRECT_TARGET_URL = 'https://www.acldigital.com/industries/semiconductor'
export const CAREERS_URL = 'https://waferspace.com/careers'
export const JOBS_URL = 'https://waferspace.com/jobs'
export const ACL_CAREERS_URL = 'https://www.acldigital.com/careers'
export const ACL_INDIA_JOBS_URL = 'https://recruitment.acldigital.com/'
export const DECLARED_ACL_CAREERS_URL = 'https://www.acldigital.com/careers/'
export const DECLARED_ACL_INDIA_SEARCH_URL = 'https://recruitment.acldigital.com/Search/'

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bopen positions\b/i,
  /\bjob openings\b/i,
  /\bsearch jobs\b/i,
  /\bapply now\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /zohorecruit/i,
]

const NOT_FOUND_SIGNAL_PATTERNS = [
  /\b404\b/i,
  /\bpage not found\b/i,
  /\bnot found\b/i,
  /\bcannot find\b/i,
  /\bdoesn'?t exist\b/i,
]

const WAFERSPACE_HIRING_SIGNAL_PATTERNS = [
  /\bwafer\s*space careers\b/i,
  /\bwafer\s*space jobs\b/i,
  /\bjoin wafer\s*space\b/i,
  /jobs\.lever\.co\/waferspace/i,
  /boards\.greenhouse\.io\/waferspace/i,
  /ashbyhq\.com\/waferspace/i,
  /myworkdayjobs.*waferspace/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;|&lsquo;|&#x27;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const isOfficialWaferSpaceUrl = (value) => {
  try {
    const hostname = new URL(value || HOMEPAGE_URL).hostname.toLowerCase()
    return hostname === 'waferspace.com' || hostname === 'www.waferspace.com'
  } catch {
    return false
  }
}

export const hasPublicJobsSignal = (html) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasWaferSpaceSpecificHiringSignal = (html) =>
  WAFERSPACE_HIRING_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasOfficialRedirectTargetSignal = (page = {}) => {
  if (Number(page.status) !== 200) {
    return false
  }

  if ((page.url || '') !== REDIRECT_TARGET_URL) {
    return false
  }

  const normalized = normalizeWhitespace(page.html).toLowerCase()
  return normalized.includes('innovative solutions for semiconductor industry')
    && normalized.includes('from design to silicon, power the future with our full-cycle vlsi expertise')
    && normalized.includes('leading complete vlsi design and production with our spec-to-silicon excellence')
    && normalized.includes('acl digital')
}

export const isVerifiedMissingCareersRoute = (page = {}) => {
  if (!isOfficialWaferSpaceUrl(page.url)) {
    return false
  }

  if (hasPublicJobsSignal(page.html) || hasWaferSpaceSpecificHiringSignal(page.html)) {
    return false
  }

  if (Number(page.status) === 404) {
    return true
  }

  const normalized = normalizeWhitespace(page.html).toLowerCase()
  return NOT_FOUND_SIGNAL_PATTERNS.some((pattern) => pattern.test(normalized))
}

export const hasGenericAclCareersHandoff = (html) => {
  const page = String(html ?? '')

  return /careers\s*-\s*acl digital/i.test(page)
    && /jobs in india/i.test(page)
    && /https:\/\/recruitment\.acldigital\.com\//i.test(page)
    && /jobs in the usa/i.test(page)
}

const currentProfile = {
  source: SOURCE,
  urls: [HOMEPAGE_URL, REDIRECT_TARGET_URL, DECLARED_ACL_CAREERS_URL, ACL_CAREERS_URL, DECLARED_ACL_INDIA_SEARCH_URL],
  redirects: [[HOMEPAGE_URL, 301, REDIRECT_TARGET_URL], [DECLARED_ACL_CAREERS_URL, 301, ACL_CAREERS_URL]],
  async observe({ readDocument, requireRedirect, requireScope }) {
    await requireRedirect(HOMEPAGE_URL, REDIRECT_TARGET_URL, 'Wafer Space no longer declares the observed ACL Digital publisher')
    const semiconductor = await readDocument(REDIRECT_TARGET_URL)
    requireScope(semiconductor.titles.some(title => /semiconductor industry\s*\|\s*ACL Digital$/i.test(title))
      && hasPublisherLink(semiconductor.document, REDIRECT_TARGET_URL, DECLARED_ACL_CAREERS_URL, /^(?:join the team|careers)$/i),
    'The ACL Digital semiconductor page no longer declares the observed Careers link')
    await requireRedirect(DECLARED_ACL_CAREERS_URL, ACL_CAREERS_URL, 'The declared ACL Digital Careers canonical URL changed')
    const careers = await readDocument(ACL_CAREERS_URL)
    requireScope(careers.titles.includes('Careers - ACL Digital')
      && hasPublisherLink(careers.document, ACL_CAREERS_URL, DECLARED_ACL_INDIA_SEARCH_URL, /^jobs in India$/i),
    'ACL Digital Careers no longer declares the observed Jobs in India search')
    const india = await readDocument(DECLARED_ACL_INDIA_SEARCH_URL)
    requireScope(india.titles.includes('ACL Digital') && india.titles.includes('Job Portal'),
      'The declared India search no longer identifies the ACL Digital job portal')
    const documents = [semiconductor.document, careers.document, india.document]
    requireScope(!documents.some(document => document.nodes(node => node.tag === 'body')
      .some(node => /\bWafer\s+Space\b/i.test(document.text(node)))),
    'An observed ACL Digital recruiting surface names Wafer Space and needs a separate employer inventory check')
    const hasEmptySearchCopy = india.document.nodes(node => node.tag === 'body')
      .some(node => /\bno jobs found\b/i.test(india.document.text(node)))
    return { surface: DECLARED_ACL_INDIA_SEARCH_URL,
      reason: 'current-acl-digital-india-search-wafer-space-employer-scope-unverified',
      observations: { publisher: 'ACL Digital', publisherIndiaSearch: DECLARED_ACL_INDIA_SEARCH_URL,
        hasEmptySearchCopy, waferSpaceEmployerScopeVerified: false } }
  },
}

export const createWaferSpaceScraper = () => ({
  async run(options = {}) {
    const { fetchPage } = options
    if (!fetchPage) return runCurrentPublisherHandoff(options, currentProfile)
    const homepage = await fetchPage(HOMEPAGE_URL)

    if ((homepage.url || '') === REDIRECT_TARGET_URL
      && (hasPublicJobsSignal(homepage.html) || hasWaferSpaceSpecificHiringSignal(homepage.html))) {
      throw new Error('Wafer Space official redirect target now appears to expose hiring content')
    }

    if (!hasOfficialRedirectTargetSignal(homepage)) {
      throw new Error('Wafer Space official homepage redirect no longer matches the verified public surface')
    }

    const careersPage = await fetchPage(CAREERS_URL)
    if (!isVerifiedMissingCareersRoute(careersPage)) {
      throw new Error('Wafer Space /careers no longer matches the verified missing-route surface')
    }

    const jobsPage = await fetchPage(JOBS_URL)
    if (!isVerifiedMissingCareersRoute(jobsPage)) {
      throw new Error('Wafer Space /jobs no longer matches the verified missing-route surface')
    }

    const aclCareersPage = await fetchPage(ACL_CAREERS_URL)
    if (!hasGenericAclCareersHandoff(aclCareersPage.html)) {
      throw new Error('ACL Digital careers handoff no longer matches the verified generic parent-company surface')
    }

    if (hasWaferSpaceSpecificHiringSignal(aclCareersPage.html)) {
      throw new Error('ACL Digital careers handoff now appears to mention Wafer Space-specific hiring')
    }

    const aclIndiaJobsPage = await fetchPage(ACL_INDIA_JOBS_URL)
    if (!/ACL Digital/i.test(String(aclIndiaJobsPage.html ?? ''))) {
      throw new Error('ACL Digital India jobs portal no longer matches the verified parent-company identity')
    }

    if (hasWaferSpaceSpecificHiringSignal(aclIndiaJobsPage.html)) {
      throw new Error('ACL Digital India jobs portal now appears to expose Wafer Space-specific hiring')
    }

    return []
  },
})

export const run = async (options = {}) => createWaferSpaceScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  console.log(`Running Wafer Space scraper standalone (${isDryRun ? 'dry-run' : 'live'})...`)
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
