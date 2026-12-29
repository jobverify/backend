import { readFileSync } from 'node:fs'
import { runReviewedThirdWaveDarwinboxInventory } from '../stanplus/nativeInventory.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { guardPerfiosHandoff } from './publicHandoff.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'perfios'
export const CAREERS_PAGE_URL = 'https://perfios.ai/careers/'
export const DARWINBOX_URL = 'https://perfios.darwinbox.in/'

const nativeSpec = {
  "source": "perfios",
  "company": "Perfios",
  "brand": "Perfios",
  "tenant": "perfios",
  "tenantId": "244",
  "origin": "https://perfios.darwinbox.in",
  "corporateHandoff": "https://perfios.darwinbox.in/ms/candidate/careers/",
  "handoff": "https://perfios.darwinbox.in/ms/candidatev2/main"
}
nativeSpec.review = JSON.parse(readFileSync(new URL('./reviewedNativeScope.json', import.meta.url), 'utf8'))

export const createPerfiosScraper = (defaults = {}) => ({
  run(options = {}) {
    const settings = { ...defaults, ...options }
    const fetchImpl = guardPerfiosHandoff(settings.fetchImpl ?? globalThis.fetch, {
      publisherUrl: CAREERS_PAGE_URL,
      handoffUrl: nativeSpec.corporateHandoff,
    })
    return runReviewedThirdWaveDarwinboxInventory(nativeSpec, { ...settings, fetchImpl })
  },
})

export const run = async (options = {}) => createPerfiosScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()

  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
