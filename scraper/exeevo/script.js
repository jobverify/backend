import path from 'path'
import { fileURLToPath } from 'url'
import { CAREER_PAGE_URL, runCurrentPublisher } from './currentPublisher.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { CAREER_PAGE_URL }
export const BAMBOOHR_JOBS_URL = 'https://exeevo.bamboohr.com/jobs/'

export const hasOfficialCareersSignal = (html) =>
  /Careers Designed to Empower\s*\|\s*Exeevo|Current Job Openings/i.test(html || '')

export const hasEmptyOpeningsSignal = (html) =>
  /There are no roles open at this time\./i.test(html || '')

export const hasBambooHrHandoff = (html) =>
  /https:\/\/exeevo\.bamboohr\.com\/jobs\/|career opportunities/i.test(html || '')

export const createExeevoScraper = () => ({
  async run(options = {}) {
    if (!options.fetchText) return runCurrentPublisher(options)
    const { fetchText } = options
    const html = await fetchText(CAREER_PAGE_URL)

    if (!hasOfficialCareersSignal(html)) {
      throw new Error('Exeevo careers page no longer matches the verified official public surface')
    }

    if (!hasBambooHrHandoff(html)) {
      throw new Error('Exeevo careers page no longer exposes the verified BambooHR handoff')
    }

    if (!hasEmptyOpeningsSignal(html)) {
      throw new Error('Exeevo careers page no longer matches the verified no-open-roles surface')
    }

    return []
  },
})

export const run = async (options = {}) => createExeevoScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  console.log(`Running Exeevo scraper standalone (${isDryRun ? 'dry-run' : 'live'})...`)
  const jobs = await run()
  console.log(`\nTotal India jobs scraped: ${jobs.length}`)

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
    console.log(`Dry run - wrote ${jobs.length} jobs to jobs.json`)
  } else {
    const result = await saveToDB(jobs, 'exeevo')
    console.log('DB result:', result)
    process.exit(0)
  }
}
