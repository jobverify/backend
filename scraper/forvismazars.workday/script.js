import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {createFirstPartyHTMLScraper} from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import {nativePostingJobs} from '../../scraper-support/shared/nativeJobPosting.js'
import {createSourceConfig} from './parser.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "forvismazars"
export const COMPANY = "Forvis Mazars"
export const CAREERS_URL = 'https://careers.forvismazars.com/'
export const run = async (options = {}) => {
 options.signal?.throwIfAborted()
 const config=createSourceConfig(options)
 config.projectJobs=result=>nativePostingJobs(result,config).map(j=>({
  ...j,applicationLinkSource:'native-role-inline-application-entry',nativeWordPressDateGMT:j.nativeFacts.nativeWordPressRecord.date_gmt,
  nativeWordPressModifiedGMT:j.nativeFacts.nativeWordPressRecord.modified_gmt,
  nativePublicationDateBasis:'native-public-job-offer-post-date-gmt;corroborated-public-role-WebPage-datePublished',
  nativeWordPressDescription:j.nativeFacts.nativeWordPressDescription,nativeLocationTerms:j.nativeFacts.nativeLocationTerms,
  nativeApplicationEntry:j.nativeFacts.nativeApplicationEntry,verifiedPortalBrand:j.nativeFacts.verifiedPortalBrand,
  nativeContractType:j.nativeFacts.nativeContractType,
  employmentType:j.nativeFacts.nativeContractType.employmentType,
  sourceEmploymentType:j.nativeFacts.nativeContractType.sourceEmploymentType,
  sourceEmploymentTypeUnresolved:j.nativeFacts.nativeContractType.employmentType===null,
  ...(j.nativeFacts.nativeDescriptionWorksite?.workArrangement
    ? {workArrangement:j.nativeFacts.nativeDescriptionWorksite.workArrangement} : {}),
 }))
 try {
  const jobs = await createFirstPartyHTMLScraper(config).run(options)
  options.signal?.throwIfAborted()
  return jobs
 } catch (error) {
  options.signal?.throwIfAborted()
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
