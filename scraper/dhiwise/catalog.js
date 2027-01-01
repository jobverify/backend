import path from 'node:path'
import { fileURLToPath } from 'node:url'

import provider from '../../scraper-support/providers/providerExtensions/dhiwise.json' with { type: 'json' }

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  ...provider,
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
