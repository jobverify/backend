import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCurrentWestsideCorporate } from './currentCorporate.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'westside'
export const COMPANY = 'Westside'
export const FIRST_PARTY_ROOT_URL = 'https://www.westside.com/'

const CAREER_LINK_PATTERN =
  /<a\b[^>]+href=["'][^"']*(?:careers?|jobs?|join-us|work-with-us|vacancies?|openings?)[^"']*["']/i

const PUBLIC_JOBS_PLATFORM_PATTERN =
  /(jobs\.lever\.co|boards\.greenhouse\.io|job-boards\.greenhouse\.io|ashbyhq\.com|myworkdayjobs|workdayjobs|smartrecruiters|jobvite|linkedin\.com\/jobs\/|zohorecruit|darwinbox|successfactors)/i

export const hasVerifiedOfficialSurface = (html = '') => {
  const page = String(html ?? '')
  return /<title>[^<]*\bWestside\b[^<]*<\/title>/i.test(page)
    && /\bWestside\b/i.test(page)
    && !CAREER_LINK_PATTERN.test(page)
    && !PUBLIC_JOBS_PLATFORM_PATTERN.test(page)
}

export const createWestsideScraper = () => ({
  async run(options = {}) {
    return runCurrentWestsideCorporate({ source: SOURCE, retail: FIRST_PARTY_ROOT_URL }, options)
  },
})

export const run = async (options = {}) => createWestsideScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE, { replaceExisting: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
  }
}
