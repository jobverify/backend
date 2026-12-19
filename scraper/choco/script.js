import path from 'node:path'
import { fileURLToPath } from 'node:url'
import provider from './catalog.js'
import { createHiBobNativeInventory } from '../../scraper-support/hibob/nativeInventory.js'
export const SOURCE = provider.source
export const COMPANY = provider.companyName
export const CAREERS_URL = provider.companyCareerPage
export const CURRENT_HIBOB_CONFIG = {
  source: SOURCE, company: 'Choco Communications', domain: 'choco.com', careers: CAREERS_URL,
  board: 'https://choco.careers.hibob.com/',
  // Exact native field descriptors reviewed with the current public client;
  // schema changes remain incomplete until independently reviewed.
  reviewedJobOpeningMetadataSHA256: '855ad3bfbcbe8284059b22003ca974281dfbaedb3cb58534bd3f0d6ae6d92fc6',
  reviewedClientScripts: [
    'https://front.hibob.com/master-e6495e329d6c20a41cb21bec98be0e0dcb4e000a/careers/runtime.8a9cb256a25522f1.js',
    'https://front.hibob.com/master-e6495e329d6c20a41cb21bec98be0e0dcb4e000a/careers/polyfills.a7632ba8419ce340.js',
    'https://front.hibob.com/master-e6495e329d6c20a41cb21bec98be0e0dcb4e000a/careers/main.008af56622d4b0d0.js',
  ],
}
export const run = options => createHiBobNativeInventory(CURRENT_HIBOB_CONFIG).run(options)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
