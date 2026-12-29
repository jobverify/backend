import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {ALAAN_PUBLIC_METADATA} from './currentPublic.js'
const currentDir=path.dirname(fileURLToPath(import.meta.url))

export const ALAAN_CATALOG={
  ...ALAAN_PUBLIC_METADATA,adapter:'script',modulePath:path.join(currentDir,'script.js'),
  dryRunFile:path.join(currentDir,'jobs.json'),parser:'custom-script',normalizationProfile:'engineering-default',backfillMode:null,
}
export const PROVIDER_METADATA=ALAAN_CATALOG
export default ALAAN_CATALOG
