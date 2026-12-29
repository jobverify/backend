import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createOfficialAtsRecoveryScraper } from '../../scraper-support/utils/officialAtsRecovery.js'
import { PROVIDER_METADATA as provider } from './catalog.js'
import { CAREERS_URL, FEED_URL, runCurrentLearnUpon } from './currentNative.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const SOURCE = provider.source
export const COMPANY = provider.companyName
export { CAREERS_URL }
export const DISPOSITION = 'runtime-official-ats-recovery'
export const run = (options = {}) => {
  const recovery = createOfficialAtsRecoveryScraper(provider)
  if (options.fetchPage || options.fetchJson) return recovery.run(options)
  return runCurrentLearnUpon(options, ({ html, feed, signal }) => recovery.run({ signal,
    fetchPage: async url => {
      if (url !== CAREERS_URL) throw Error('LearnUpon publisher route is outside the retained response')
      return { url, status: 200, html }
    },
    fetchJson: async url => {
      if (url !== FEED_URL) throw Error('LearnUpon native feed route is outside the retained response')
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
