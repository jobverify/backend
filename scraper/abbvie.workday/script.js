import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {createFirstPartyHTMLScraper} from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import {nativePostingJobs} from '../../scraper-support/shared/nativeJobPosting.js'
import {createSourceConfig,CAREERS_ROOT} from './parser.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "abbvie"
export const COMPANY = "AbbVie"
export const CAREERS_URL = CAREERS_ROOT

export const run = options => {
  const config = createSourceConfig(options)
  config.projectJobs = result => {
    const stableRoster = result.listingPaginationComplete && result.closingInventoryMatches === true
    const retained = stableRoster ? result : { ...result, jobs: result.jobs.filter(fact => !fact.publicRolePage) }
    return nativePostingJobs(retained, config).map(job => {
      const { sourceRequisitionID, minimumQualification, employmentType, nativeSmartRecruitersPosting, publicRolePage } = job.nativeFacts
      const [address] = job.nativeCountryAddresses
      return {
        ...job,
        requisitionId: sourceRequisitionID,
        minimumQualification,
        employmentType,
        sourceEmploymentTypeUnresolved: !employmentType,
        state: address.raw.addressRegion,
        nativeDatePosted: nativeSmartRecruitersPosting.releasedDate,
        nativePostingUUID: nativeSmartRecruitersPosting.uuid,
        nativeJobAdId: nativeSmartRecruitersPosting.jobAdId,
        remoteStatus: address.nativeLocation.hybrid ? 'Hybrid' : address.nativeLocation.remote ? 'Remote' : 'On-site',
        ...(publicRolePage && {
          sourceDetailComplete: false, sourceDetailStatus: 'missing-description', sourceDetailFailureKind: 'missing-description',
          preserveExistingSourceContent: true,
        }),
      }
    })
  }
  return createFirstPartyHTMLScraper(config).run(options)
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
