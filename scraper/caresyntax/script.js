import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { hasPublisherLink, runCurrentPublisherHandoff } from '../../scraper-support/native-sources/currentPublisherHandoff.js'
import { runRemainingRecruitmentBatchSource } from '../../scraper-support/utils/remainingRecruitmentBatch20261103.js'
import { PROVIDER_METADATA } from './catalog.js'

export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const DISPOSITION = 'coverage-gap'
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const TRUSPERA_URL = 'https://www.truspera.com/'
export const TRUSPERA_ANNOUNCEMENT_URL = 'https://www.prnewswire.com/news-releases/truspera-advances-procedural-care-with-data-analytics-and-real-world-evidence-302964025.html'

const currentProfile = {
  source: SOURCE,
  urls: [CAREERS_URL, TRUSPERA_URL],
  redirects: [[CAREERS_URL, 301, TRUSPERA_URL]],
  async observe({ readDocument, requireRedirect, requireScope }) {
    await requireRedirect(CAREERS_URL, TRUSPERA_URL, 'The configured Caresyntax publisher no longer declares Truspera')
    const { titles, metas, document } = await readDocument(TRUSPERA_URL)
    requireScope(titles.includes('Truspera | Data in Context. Healthcare Advanced.')
      && metas.some(meta => meta.property === 'og:site_name' && meta.content === 'Truspera')
      && hasPublisherLink(document, TRUSPERA_URL, TRUSPERA_ANNOUNCEMENT_URL, /Truspera Advances Procedural Care/i),
    'The declared Truspera homepage no longer verifies the observed product publisher and announcement')
    const hasRecruitingLink = document.nodes(node => node.tag === 'a' && node.attrs.href
      && /\b(?:careers|jobs|open roles|open positions|vacancies)\b/i.test(document.text(node))).length > 0
    requireScope(!hasRecruitingLink, 'Truspera now declares a recruiting route requiring employer-scope verification')
    return { surface: TRUSPERA_URL, reason: 'truspera-product-publisher-caresyntax-employer-scope-unverified',
      observations: { publisher: 'Truspera', publisherAnnouncement: TRUSPERA_ANNOUNCEMENT_URL,
        caresyntaxEmployerScopeVerified: false } }
  },
}

export function run(options = {}) {
  if (options.fetchText || options.fetchJson) return runRemainingRecruitmentBatchSource(SOURCE, options)
  return runCurrentPublisherHandoff(options, currentProfile)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
