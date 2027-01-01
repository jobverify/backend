import path from 'node:path'
import {fileURLToPath} from 'node:url'
import entries from '../../scraper-support/providers/providerExtensions/zz-162-workable-public-get.json' with { type: 'json' }
const currentDir=path.dirname(fileURLToPath(import.meta.url))
export const PROVIDER_METADATA = {
  ...entries.find(entry => entry.source === 'huggingface'),
  homepageUrl: 'https://huggingface.co/',
  workableBoardUrl: 'https://apply.workable.com/huggingface/',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}
export const VERIFIED_SURFACE_SUMMARY=PROVIDER_METADATA.verifiedSurfaceSummary
export default PROVIDER_METADATA
