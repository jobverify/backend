import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CAREERS_URL, LEGACY_SALESFORCE_SEARCH, runCurrentInformatica } from './currentPublication.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'informatica'
export const COMPANY = 'Informatica'
export { CAREERS_URL, LEGACY_SALESFORCE_SEARCH as REDIRECT_TARGET_URL }
const REDIRECT_TARGET_URL = LEGACY_SALESFORCE_SEARCH

const REDIRECT_STATUS_CODES = new Set([301, 302, 307, 308])

export const isVerifiedRedirectLocation = (value) => {
  try {
    const url = new URL(String(value ?? ''))

    return url.origin === 'https://careers.salesforce.com'
      && url.pathname === '/en/jobs/'
      && url.searchParams.get('search') === 'informatica'
      && url.searchParams.get('pagesize') === '20'
  } catch {
    return false
  }
}

export const hasVerifiedRedirectShell = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Salesforce Jobs\s*\|\s*Salesforce\s*<\/title>/i.test(page)
    && /Find your career in the Salesforce ecosystem\./i.test(page)
    && /More Salesforce Brands/i.test(page)
}

export const createInformaticaScraper = () => ({
  async run(options = {}) {
    if (!options.fetchPage) return runCurrentInformatica(options)
    const { fetchPage } = options
    const careersRedirect = await fetchPage(CAREERS_URL, { manualRedirect: true })

    if (
      !REDIRECT_STATUS_CODES.has(Number(careersRedirect?.status))
      || !isVerifiedRedirectLocation(careersRedirect?.headers?.location)
    ) {
      throw new Error('Informatica official careers redirect no longer matches the verified first-party surface')
    }

    const redirectedPage = await fetchPage(REDIRECT_TARGET_URL)

    if (
      redirectedPage?.status !== 200
      || !hasVerifiedRedirectShell(redirectedPage?.html)
    ) {
      throw new Error('Informatica redirected official jobs shell no longer matches the verified public surface')
    }

    return []
  },
})

export const run = async (options = {}) => createInformaticaScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
