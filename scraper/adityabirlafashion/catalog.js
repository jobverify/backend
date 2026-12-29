import path from 'node:path'
import { fileURLToPath } from 'node:url'
import CURRENT_NATIVE_METADATA from '../../scraper-support/providers/providerExtensions/zz-017-adityabirlafashion.json' with { type: 'json' }

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const ADITYA_BIRLA_FASHION_CATALOG = {
  ...CURRENT_NATIVE_METADATA,
  modulePath: path.join(currentDir, 'script.js'),
}

export default ADITYA_BIRLA_FASHION_CATALOG
