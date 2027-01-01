import path from 'node:path'
import { fileURLToPath } from 'node:url'
import registeredProviders from '../../scraper-support/providers/providerExtensions/coverage-unbxd.json' with { type: 'json' }

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  ...registeredProviders[0],
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
