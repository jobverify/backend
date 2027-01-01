import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {createFirstPartyHTMLScraper} from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import {nativePostingJobs} from '../../scraper-support/shared/nativeJobPosting.js'
import {createSourceConfig,HOME,MAINTENANCE_CODE} from './parser.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "cvent"
export const COMPANY = "Cvent"
export const CAREERS_URL = HOME

export const run = async (options = {}) => {
 const config=createSourceConfig(options)
 config.projectJobs=result=>nativePostingJobs(result,config).map(j=>({...j,requisitionId:j.nativeFacts.sourceRequisitionID,jobDescription:j.nativeFacts.nativeSchemaDescription,sourceDescription:j.nativeFacts.nativeSchemaDescription,nativeDatePosted:j.nativeFacts.nativePostedDate.raw,location:j.nativeFacts.nativeJibeRecord.full_location,state:j.nativeCountryAddresses[0].raw.addressRegion==='UNAVAILABLE'?null:j.nativeCountryAddresses[0].raw.addressRegion,...j.nativeFacts.sharedJibeNormalizedFields}))
 try {
   return await createFirstPartyHTMLScraper(config).run(options)
 } catch (error) {
   const maintenance = error?.nativeEvidence?.failures?.some(failure =>
     failure.stage === 'native-handoff' && failure.code === MAINTENANCE_CODE)
   if (maintenance) Object.assign(error, {
     message: 'Cvent careers is temporarily unavailable', code: MAINTENANCE_CODE,
     softFailure: true, upstreamOutage: true, failureKind: 'upstream_maintenance', abortRetries: true,
   })
   throw error
 }
}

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
