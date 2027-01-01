import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {runNative} from '../../scraper-support/shared/rmkNativePair.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {PROVIDER_METADATA} from './catalog.js'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
export const SOURCE="hershey"
export const COMPANY="Hershey"
export const CAREERS_URL="https://careers.thehersheycompany.com/search/"
export const DISPOSITION=PROVIDER_METADATA.verificationDisposition
export const VERIFIED_ON=PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY=PROVIDER_METADATA.verifiedSurfaceSummary
export const NATIVE_CONFIG=Object.freeze({
  "source": "hershey",
  "companyName": "Hershey",
  "home": "https://www.thehersheycompany.com/",
  "origin": "https://careers.thehersheycompany.com",
  "companyToken": "Hersheys",
  "nativeEmployer": "The Hershey Company",
  "requisitionProperty": "customfield3",
  "holdUnknownListingCountries": true,
  "verifyPublicIndiaRoster": true,
  reviewUnknownForeignWorksite(row) {
   // The listing uses CDI. The role's typed address can establish that the
   // worksite is outside India without resolving the publisher's country labels.
   if(row.expectedLocationCount===1&&row.locations[0]==='Abidjan, Abidjan, CDI'){
    return {city:'Abidjan',foreignCodes:['CD','CI']}
   }
   return null
  }
})
export async function run(options={}){
 const signal=options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(540000)]):AbortSignal.timeout(540000)
 const attempts=[]
 for(let attempt=1;attempt<=2;attempt++){
  signal.throwIfAborted()
  try{
   const jobs=await runNative(NATIVE_CONFIG,{...options,signal})
   signal.throwIfAborted()
   if(attempts.length)Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{
    ...jobs.nativeCollectionEvidence,
    source:SOURCE,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
    nativeCaptureAttempts:[...attempts,{attempt,status:'reconciled',reportedTotal:readInventoryEvidence(jobs)?.reportedTotal}],
   }})
   return jobs
  }catch(error){
   signal.throwIfAborted()
   if(error?.code==='RMK_NATIVE_INVENTORY_CHANGED'){
    attempts.push({attempt,status:'discarded-inventory-change',code:error.code,message:error.message,nativeInventoryChange:error.nativeInventoryChange})
    if(attempt===1)continue
   }
   if(attempts.length)error.nativeCaptureAttempts=attempts
   throw error
  }
 }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {saveToDB,saveToFile}=await import('../../scraper-support/utils/saveToDB.js')
 const jobs=await run()
 if(process.argv.includes('--dry-run'))saveToFile(jobs,path.join(currentDir,'jobs.json'))
 else await saveToDB(jobs,SOURCE)
}
