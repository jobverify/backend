import path from 'node:path'
import {fileURLToPath} from 'node:url'
import { CEIPAL_CATALOG } from './catalog.js'
import { readCeipalOpening, runCurrentCeipalInventory } from './currentPublicInventory.js'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
export const PROVIDER_METADATA=CEIPAL_CATALOG
export const SOURCE=PROVIDER_METADATA.source
export const COMPANY=PROVIDER_METADATA.companyName
export const VERIFIED_ON=PROVIDER_METADATA.verifiedOn
export const CAREERS_URL=PROVIDER_METADATA.companyCareerPage
export const hasOfficialCareersSignal=html=>{try{readCeipalOpening(html);return true}catch{return false}}
export const createCeipalScraper=(defaults={})=>({run:options=>runCurrentCeipalInventory({...defaults,...options})})
export const run=options=>runCurrentCeipalInventory(options)
export const CURRENT_OPENINGS_URL=CAREERS_URL
export const APPLICATION_URL='mailto:apply@ceipal.com'
export const extractOpenings=html=>[readCeipalOpening(html)]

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
