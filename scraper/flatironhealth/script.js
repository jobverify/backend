import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createOfficialAtsRecoveryScraper } from '../../scraper-support/utils/officialAtsRecovery.js'
import { PROVIDER_METADATA as provider } from './catalog.js'
import { CAREERS_URL, FEED_URL, POSITIONS_URL, runCurrentBoard } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = provider.source
export const COMPANY = provider.companyName
export { CAREERS_URL }
export const DISPOSITION = 'runtime-official-ats-recovery'
export const run = (options = {}) => {
  const recovery = createOfficialAtsRecoveryScraper(provider)
  if (options.fetchPage || options.fetchJson) return recovery.run(options)
  return runCurrentBoard(options, ({ publisher, positions, witness, feed, signal }) => {
    const pages = new Map([[CAREERS_URL, publisher], [POSITIONS_URL, positions], [witness.url, witness.html]])
    return recovery.run({ signal,
      fetchPage: async url => ({ url, status: pages.has(url) ? 200 : 404, html: pages.get(url) ?? '' }),
      fetchJson: async url => {
        if (url !== FEED_URL) throw Error('Flatiron Health board route is outside the retained response')
        return feed
      },
    })
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
