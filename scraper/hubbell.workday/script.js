import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {runNative} from '../../scraper-support/shared/rmkNativePair.js'
import {PROVIDER_METADATA} from './catalog.js'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
export const SOURCE="hubbell"
export const COMPANY="Hubbell"
export const CAREERS_URL="https://careers.hubbell.com/search/"
export const DISPOSITION=PROVIDER_METADATA.verificationDisposition
export const VERIFIED_ON=PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY=PROVIDER_METADATA.verifiedSurfaceSummary
export const NATIVE_CONFIG=Object.freeze({
  "source": "hubbell",
  "companyName": "Hubbell",
  "home": "https://www.hubbell.com/",
  "homeRedirectPath": "/hubbell/en",
  "origin": "https://careers.hubbell.com",
  "companyToken": "Hubbell",
  "nativeEmployer": "Hubbell Incorporated",
  "verifyPublicIndiaRoster": true,
  "requisitionProperty": null
})
export const run=(options={})=>runNative(NATIVE_CONFIG,options)
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {saveToDB,saveToFile}=await import('../../scraper-support/utils/saveToDB.js')
 const jobs=await run()
 if(process.argv.includes('--dry-run'))saveToFile(jobs,path.join(currentDir,'jobs.json'))
 else await saveToDB(jobs,SOURCE)
}
