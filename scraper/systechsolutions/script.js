import path from 'node:path'
import {fileURLToPath} from 'node:url'
import { SYSTECH_SOLUTIONS_CATALOG } from './catalog.js'
import { readSystechClient, runCurrentSystechInventory } from './currentPublicInventory.js'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
export const PROVIDER_METADATA=SYSTECH_SOLUTIONS_CATALOG
export const SOURCE=PROVIDER_METADATA.source
export const COMPANY=PROVIDER_METADATA.companyName
export const VERIFIED_ON=PROVIDER_METADATA.verifiedOn
export const CAREERS_URL=PROVIDER_METADATA.companyCareerPage
export const hasOfficialCareersSignal=html=>{try{readSystechClient(html);return true}catch{return false}}
export const createSystechSolutionsScraper=(defaults={})=>({run:options=>runCurrentSystechInventory({...defaults,...options})})
export const run=options=>runCurrentSystechInventory(options)
export const OFFICIAL_BRAND_NAME=PROVIDER_METADATA.officialBrandName
export const US_OPENINGS_URL=PROVIDER_METADATA.usOpeningsPageUrl
export const JOBS_LIST_API_URL=PROVIDER_METADATA.embeddedJobsListApiUrl
export const JOBS_DETAIL_API_URL=PROVIDER_METADATA.embeddedJobsDetailApiUrl
export const extractEmbeddedJobsListApiUrl=html=>readSystechClient(html).list
export const extractEmbeddedJobsDetailApiUrl=html=>readSystechClient(html).detail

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
