import currentConfig from './currentConfig.json' with {type:'json'}
import currentScope from './current.scope.json' with {type:'json'}
import {runCurrentKeka} from '../acciojob/currentKeka.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "skitai"
export const COMPANY = "Skit.ai"
export const CAREERS_URL = "https://skit.ai/careers/"
export const DISPOSITION = "official-keka-active-inventory"
export const VERIFIED_ON = "2026-12-30"
export const VERIFIED_SURFACE_SUMMARY = "Both official Skit.ai careers pages bind the same Keka tenant. The embedded and standalone feeds agreed on 10 India postings in Bengaluru and Mumbai, and all 10 matched their public job pages."

export const run = (options={}) => runCurrentKeka(currentConfig,currentScope,options)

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
