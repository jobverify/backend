import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { hasCurrentIndiaCareersHandoff, runCurrentIndiaDelegation } from './currentIndia.js'

import { NCSI_TECHNOLOGIES_PVT_LTD_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = NCSI_TECHNOLOGIES_PVT_LTD_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage

export const hasVerifiedCareersPageSignal = hasCurrentIndiaCareersHandoff

export const hasIncapsulaIncidentSignal = (html = '') =>
  /Request unsuccessful\.\s*Incapsula incident ID:/i.test(String(html ?? ''))
  || /\/_Incapsula_Resource\b/i.test(String(html ?? ''))

export const createNcsitechnologiespvtltdScraper = (defaults = {}) => ({
  async run(passed = {}) {
    const { fetchText, ...options } = { ...defaults, ...passed }
    if (!fetchText || options.fetchImpl) return runCurrentIndiaDelegation(options)

    const careersHtml = await fetchText(CAREERS_URL, { signal: options.signal })
    const denied = hasIncapsulaIncidentSignal(careersHtml)
    if (!denied && !hasVerifiedCareersPageSignal(careersHtml)) {
      throw new Error('NCSI Technologies India: The text response lacks the official India careers handoff.')
    }
    return attachInventoryEvidence([], {
      status: 'coverage-gap', surface: CAREERS_URL, firstParty: false, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 1,
      reason: denied ? 'The India careers text response contains an access challenge.' : 'The supplied text contains the India careers handoff. The native public inventory remains unverified.',
    })
  },
})

export const run = async (options = {}) => createNcsitechnologiespvtltdScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()

  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
