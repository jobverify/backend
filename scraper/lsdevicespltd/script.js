import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence, mapJobsWithInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { run as runLifeSigns } from '../lifesigns/script.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'lsdevicespltd'
export const COMPANY = 'LS Devices (P) Ltd'
export const CAREERS_URL = 'https://www.lifesigns.us/careers/'
export const LEGAL_URL = 'https://www.lifesigns.us/terms-of-service/'

const fetchLegalPage = async ({ fetchImpl, signal }) => {
  const transport = createBoundedPublicCareerTransport({
    source: SOURCE, fetchImpl, signal, allowedURL: (target, method) => method === 'GET' && target === LEGAL_URL,
  })
  try {
    return await transport.fetchText(LEGAL_URL)
  } finally {
    transport.close()
  }
}

export const hasOfficialLegalIdentitySignal = (html) => {
  const page = String(html ?? '')
  const text = page.replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
  return /<title>\s*Terms of Service\s*\|\s*Lifesigns(?:\s*\|\s*Lifesigns)?\s*<\/title>/i.test(page)
    && /LS DEVICES PRIVATE LIMITED/i.test(text)
    && /UNDER THE BRAND\s*[‘'“"]?LIFESIGNS/i.test(text)
    && /OPERATES THE WEBSITE\s*\[www\.lifesigns\.us\]/i.test(text)
}

export const createLSDevicesScraper = () => ({
  async run({ fetchText, fetchLifeSignsJobs = runLifeSigns, fetchImpl, signal } = {}) {
    const legalHtml = fetchText ? await fetchText(LEGAL_URL) : await fetchLegalPage({ fetchImpl, signal })
    if (!hasOfficialLegalIdentitySignal(legalHtml)) {
      throw new Error('LS Devices legal identity is no longer verified on LifeSigns')
    }

    const jobs = await fetchLifeSignsJobs({ fetchImpl, signal })
    const inventory = readInventoryEvidence(jobs)
    if (!Array.isArray(jobs) || jobs.some((job) =>
      job?.source !== 'lifesigns' || job.company !== 'LifeSigns' || !job.jobId
      || job.country !== 'India' && !(inventory?.listingComplete === false && job.country == null && job.nativeGeographyQualified === false)
    )) {
      throw new Error('LS Devices LifeSigns role inventory changed shape')
    }

    const qualifiedJobs = jobs.filter(job => job.country === 'India' && job.nativeGeographyQualified !== false)
    const scopedJobs = qualifiedJobs.length === jobs.length ? jobs
      : (inventory ? attachInventoryEvidence(qualifiedJobs, inventory) : qualifiedJobs)
    return mapJobsWithInventoryEvidence(scopedJobs, (job) => ({
      ...job,
      company: COMPANY,
      source: SOURCE,
      jobId: `${SOURCE}-${job.jobId}`,
      companyCareerPage: CAREERS_URL,
      companyDomain: 'lifesigns.us',
      atsPlatform: 'official-company-careers',
    }))
  },
})

export const run = async (options = {}) => createLSDevicesScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()
  if (isDryRun) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE, { replaceExisting: false })
}
