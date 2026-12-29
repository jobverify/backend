import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { hasPublisherLink, runCurrentPublisherHandoff } from '../../scraper-support/native-sources/currentPublisherHandoff.js'
import { runRecruitmentBatchSource } from '../../scraper-support/utils/recruitmentBatch20261103.js'

export const SOURCE = "cibo"
export const COMPANY = "CIBO"
export const CAREERS_URL = "https://www.cibotechnologies.com/careers"
export const DISPOSITION = 'runtime-verified-recruitment'

const homepage = 'https://www.cibotechnologies.com/'
const terion = 'https://www.terion.ai/'
const announcement = 'https://www.terion.ai/blog/introducing-terion'
const formationTitle = 'Flagship Pioneering Announces Formation of Terion, a Company Delivering the Digital Infrastructure to Power Modern Agriculture'

const publisherProfile = {
  source: SOURCE,
  urls: [CAREERS_URL, homepage, terion, announcement],
  redirects: [[CAREERS_URL, 302, terion], [homepage, 302, terion]],
  async observe({ readDocument, requireRedirect, requireScope }) {
    await requireRedirect(CAREERS_URL, terion, 'CIBO Careers no longer declares the exact Terion homepage')
    await requireRedirect(homepage, terion, 'CIBO’s corporate homepage no longer declares the exact Terion homepage')
    const publisher = await readDocument(terion)
    requireScope(publisher.titles.length === 1 && publisher.titles[0] === 'Terion™ | Actionable intelligence for agriculture.'
      && hasPublisherLink(publisher.document, terion, announcement, /^Read more$/i),
    'The declared Terion publisher or its linked formation announcement changed')

    const notice = await readDocument(announcement)
    const { document } = notice
    requireScope(notice.titles.length === 1 && notice.titles[0] === `${formationTitle} | Terion™`
      && document.nodes(node => node.tag === 'h1' && document.text(node) === formationTitle).length === 1
      && document.nodes(node => node.tag === 'p' && /created through the combination of CIBO Technologies and Indigo Ag[’']s Source business\./
        .test(document.text(node))).length === 1,
    'Terion’s published formation announcement no longer confirms the CIBO Technologies relationship')

    return { surface: terion, reason: 'The declared Terion publisher verifies the CIBO Technologies combination. Separate CIBO vacancy totals remain unknown.',
      observations: { publisher: 'Terion', formationAnnouncement: announcement, verifiedCorporateRelationship: true,
        ciboEmployerScopeVerified: false, companyIndiaTotal: null, companyGlobalTotal: null } }
  },
}

export const run = (options = {}) => {
  if (options.fetchPage || options.fetchJson) return runRecruitmentBatchSource(SOURCE, options)
  return runCurrentPublisherHandoff(options, publisherProfile)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
