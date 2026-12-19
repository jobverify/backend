import path from 'node:path'
import {fileURLToPath} from 'node:url'
import { NUCSOFT_CATALOG } from './catalog.js'
import { readNucsoftCards, runCurrentNucsoftInventory } from './currentPublicInventory.js'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
export const PROVIDER_METADATA=NUCSOFT_CATALOG
export const SOURCE=PROVIDER_METADATA.source
export const COMPANY=PROVIDER_METADATA.companyName
export const VERIFIED_ON=PROVIDER_METADATA.verifiedOn
export const CAREERS_URL=PROVIDER_METADATA.companyCareerPage
export const hasOfficialCareersSignal=html=>{try{readNucsoftCards(html);return true}catch{return false}}
export const createNucsoftScraper=(defaults={})=>({run:options=>runCurrentNucsoftInventory({...defaults,...options})})
export const run=options=>runCurrentNucsoftInventory(options)
export const HOMEPAGE_URL=PROVIDER_METADATA.homepageUrl
export const OPENINGS_URL=PROVIDER_METADATA.openingsPageUrl
export const APPLICATION_FORM_URL=PROVIDER_METADATA.applicationFormUrl
export const extractVisibleJobCards=readNucsoftCards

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
