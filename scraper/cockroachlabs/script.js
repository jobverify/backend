import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPublishingGapAtsScraper } from '../../scraper-support/utils/publishingGapAts.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS_URL, FEED_URL, runCurrentBoard } from './currentBoard.js'

export const PROVIDER_METADATA = {
  "source": "cockroachlabs",
  "companyName": "Cockroach Labs",
  "atsPlatform": "greenhouse",
  "boardToken": "cockroachlabs",
  "companyCareerPage": CAREERS_URL
}
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export { CAREERS_URL }
export const run = async (options = {}) => {
  const native = createPublishingGapAtsScraper(PROVIDER_METADATA)
  if (options.fetchJson || options.fetchPage) {
    const jobs = await native.run(options)
    return attachInventoryEvidence(jobs, { ...readInventoryEvidence(jobs), lifecycleCleanupAllowed: false })
  }
  return runCurrentBoard(options, (feed, signal) => native.run({ signal, fetchJson: async url => {
    if (url !== FEED_URL) throw Error('Cockroach Labs mapping requested an unverified board')
    return feed
  } }))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
