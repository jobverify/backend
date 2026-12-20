import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import {createTerminalHttp} from './terminalHttp20261220.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "aembit"
export const COMPANY = "Aembit"
export const CAREERS_URL = 'https://aembit.io/careers/'
export const LIST_URL = 'https://aembit.bamboohr.com/careers/list'
export const EMBED_URL = 'https://aembit.bamboohr.com/jobs/embed2.php?version=1.0.0&format=json'

export const run = async (options = {}) => {
  const signal = options.signal
  signal?.throwIfAborted()
  let fetchPage, fetchJson
  try {
    fetchPage = options.fetchPage
    signal?.throwIfAborted()
    fetchJson = options.fetchJson
    signal?.throwIfAborted()
  } catch (error) {
    signal?.throwIfAborted()
    throw error
  }
  const currentDefault=fetchPage===undefined&&fetchJson===undefined
  const legacyInjected=typeof fetchPage==='function'&&typeof fetchJson==='function'
  if(!currentDefault&&!legacyInjected)throw Object.assign(new TypeError('Aembit legacy transport requires both fetchPage and fetchJson callbacks'),{
    softFailure:true,failureKind:'coverage_gap',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
  })
  const http=legacyInjected?null:createTerminalHttp({source:SOURCE,signal,allowed:new Set([CAREERS_URL]),maxRequests:1})
  fetchPage ??= async url=>{const page=await http.read(url);return{status:page.status,finalUrl:page.url,html:page.text}}
  fetchJson ??= async url=>JSON.parse((await http.read(url,{json:true})).text)
  const currentHold=()=>{
    const jobs=attachInventoryEvidence([],{status:'coverage-gap',firstParty:false,listingComplete:false,lifecycleCleanupAllowed:false,
      surface:CAREERS_URL,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,
      reason:'Current configured entry transport only; publisher, BambooHR programme/API authority and company inventory remain unqualified.'})
    Object.defineProperty(jobs,'nativeCollectionEvidence',{value:http.audit,configurable:true});return jobs
  }
  if(currentDefault){await http.read(CAREERS_URL);return currentHold()}
  const page = await fetchPage(CAREERS_URL, { signal })
  signal?.throwIfAborted()
  const bindings = readNativeDocument(page.html || '', { excludeObjectFallback: true }).nodes(node => node.tag === 'div'
    && node.attrs.id === 'BambooHR' && node.attrs['data-domain'] === 'aembit.bamboohr.com')
  if (page.status !== 200 || (page.finalUrl || page.url) !== CAREERS_URL
    || bindings.length !== 1) throw new Error('Aembit current official BambooHR binding unavailable')
  const inventory = await fetchJson(LIST_URL, { signal })
  signal?.throwIfAborted()
  const embed = await fetchJson(EMBED_URL, { signal })
  signal?.throwIfAborted()
  if (inventory?.error || inventory?.errors || inventory?.success === false || inventory?.hasMore === true || inventory?.nextPage != null
    || inventory?.meta?.hasMore === true || inventory?.meta?.totalCount !== 0 || !Array.isArray(inventory.result) || inventory.result.length
    || embed?.success !== true || embed.version !== '1.0.0' || !Array.isArray(embed.departments) || embed.departments.length
    || embed.labels?.blankStateTitle !== 'We currently have no open positions.') throw new Error('Aembit nonempty or inconsistent native inventory; positive detail contract remains pending')
  signal?.throwIfAborted()
  if(!legacyInjected){
    return currentHold()
  }
  return attachInventoryEvidence([], { status: 'verified-empty', firstParty: true, listingComplete: true, surface: LIST_URL,
    pagesFetched: 2, reportedTotal: 0, indiaFacetCount: 0, verifiedAt: new Date().toISOString(), reason: 'current-official-bamboohr-binding-native-list-and-embed-explicitly-empty-positive-extraction-pending' })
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
