import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { COMPANY, HOMEPAGE_URL, runCurrentBoard, SOURCE } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { COMPANY, HOMEPAGE_URL, SOURCE }

const stripTags = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const hasOfficialHomepageSignal = (html = '') => {
  const text = stripTags(html)
  return /\bSimple Energy\b/i.test(text)
    && text.includes('U29309KA2019PTC127859')
    && /\bSimple One\b/i.test(text)
}

export const createSimpleEnergyScraper = () => ({
  async run(options = {}) {
    if (!options.fetchText) return runCurrentBoard(options)
    const html = await options.fetchText(HOMEPAGE_URL)
    if (!hasOfficialHomepageSignal(html)) {
      throw new Error('Simple Energy homepage no longer matches the verified first-party surface')
    }

    // A body-only caller can verify the homepage but cannot certify the live job board.
    return []
  },
})

export const run = async (options = {}) => createSimpleEnergyScraper().run(options)

const isDirectExecution = process.argv[1]
  ?.replaceAll('\\', '/')
  .endsWith('/scraper/simpleenergy/script.js')

if (isDirectExecution) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
