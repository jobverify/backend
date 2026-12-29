import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { runCurrentPublisherHandoff } from '../../scraper-support/native-sources/currentPublisherHandoff.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { runRemainingRecruitmentBatchSource } from '../../scraper-support/utils/remainingRecruitmentBatch20261103.js'

export const SOURCE = "convey"
export const COMPANY = "Convey"
export const CAREERS_URL = "https://www.getconvey.com/"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Current extraction is implemented; complete and empty company inventories remain unverified.'

const project44Origin = 'https://project44.com/'
const project44Canonical = 'https://www.project44.com/'
const publisherProfile = {
  source: SOURCE,
  urls: [CAREERS_URL, project44Origin, project44Canonical],
  redirects: [[CAREERS_URL, 301, project44Origin], [project44Origin, 301, project44Canonical]],
  async observe({ readDocument, requireRedirect, requireScope }) {
    await requireRedirect(CAREERS_URL, project44Origin, 'Convey no longer declares the exact project44 homepage')
    await requireRedirect(project44Origin, project44Canonical, 'project44 no longer declares its exact canonical homepage')
    const { titles, document } = await readDocument(project44Canonical)
    const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    const graph = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
      const { value, validJSON } = readLiteralModel(node.raw)
      requireScope(validJSON, 'The declared project44 publisher schema changed')
      return value?.['@graph'] ?? []
    })
    const organizations = graph.filter(record => [record?.['@type']].flat().includes('Organization')
      && record?.name === 'project44' && record?.url === project44Canonical)
    requireScope(titles.length === 1 && titles[0] === 'Decision Intelligence Platform | project44'
      && canonicals.length === 1 && canonicals[0].attrs.href === project44Canonical && organizations.length === 1,
    'The declared project44 canonical publisher identity changed')

    return { surface: project44Canonical, reason: 'Convey declares the current project44 corporate homepage. Separate Convey vacancy totals remain unknown.',
      observations: { publisher: 'project44', conveyEmployerScopeVerified: false, companyIndiaTotal: null, companyGlobalTotal: null } }
  },
}

export const run = (options = {}) => {
  if (options.fetchPage || options.fetchJson) return runRemainingRecruitmentBatchSource(SOURCE, options)
  return runCurrentPublisherHandoff(options, publisherProfile)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
