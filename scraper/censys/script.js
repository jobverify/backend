import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createOfficialAtsRecoveryScraper } from '../../scraper-support/utils/officialAtsRecovery.js'
import { PROVIDER_METADATA as provider } from './catalog.js'
import { CAREERS_URL, FEED_URL, runCurrentBoard } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = provider.source
export const COMPANY = provider.companyName
export { CAREERS_URL }
export const DISPOSITION = 'runtime-official-ats-recovery'
export const run = (options = {}) => {
  const recovery = createOfficialAtsRecoveryScraper(provider)
  if (options.fetchPage || options.fetchJson) return recovery.run(options)
  return runCurrentBoard(options, ({ publisher, feed, signal }) => recovery.run({ signal,
    fetchPage: async url => {
      if (url !== CAREERS_URL) throw Error('Censys publisher route is outside the retained response')
      return { url, status: 200, html: publisher }
    },
    fetchJson: async url => {
      if (url !== FEED_URL) throw Error('Censys board route is outside the retained response')
      return feed
    },
  }))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
