import { mapJobsWithInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createDarwinboxScraper } from '../darwinbox/script.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { loadConfig } from '../../scraper-support/utils/loadConfig.js'

import { KALE_LOGISTICS_CATALOG } from './catalog.js'
import {beginCurrentDeadline,runCurrentKale} from './currentNative20261219.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const PROVIDER_METADATA = KALE_LOGISTICS_CATALOG
export const COMPANY_NAME = PROVIDER_METADATA.companyName
export const SOURCE = PROVIDER_METADATA.source
export const DARWINBOX_COMPANY_ID = PROVIDER_METADATA.darwinboxCompanyId
export const DARWINBOX_ORIGIN = PROVIDER_METADATA.darwinboxOrigin
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const OFFICIAL_CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const OFFICIAL_CAREERS_HANDOFF_URL = PROVIDER_METADATA.officialCareersHandoffUrl
export const PUBLIC_PORTAL_URL =
  `${DARWINBOX_ORIGIN}/ms/candidatev2/${DARWINBOX_COMPANY_ID}/careers/allJobs`
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

const USER_AGENT = 'Mozilla/5.0 (compatible; Jobverify scraper)'

const darwinboxScraper = createDarwinboxScraper({
  companyName: COMPANY_NAME,
  source: SOURCE,
  companyId: DARWINBOX_COMPANY_ID,
  origin: DARWINBOX_ORIGIN,
})

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
    .replace(/&quot;|&ldquo;|&rdquo;|&#8220;|&#8221;/gi, '"')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const extractTitle = (html = '') => {
  const match = String(html ?? '').match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return normalizeWhitespace(match?.[1])
}

export const extractOfficialDarwinboxUrl = (html = '') => {
  const match = String(html ?? '').match(
    /href=["'](https:\/\/kale\.darwinbox\.in\/ms\/candidatev2\/main\/careers\/home)["']/i,
  )
  return normalizeWhitespace(match?.[1])
}

export const hasOfficialKaleLogisticsCareersSignals = (html = '') => {
  const page = String(html ?? '')
  const text = (normalizeWhitespace(page) || '').toLowerCase()

  return extractTitle(page) === 'Careers | Kale Logistics'
    && text.includes('careers at kalé')
    && text.includes('build technology that moves global trade forward')
    && text.includes('view opportunities')
    && text.includes('digital trade infrastructure')
    && extractOfficialDarwinboxUrl(page) === OFFICIAL_CAREERS_HANDOFF_URL
}

const defaultFetchText = (url) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: `${SOURCE}-official`,
  timeoutMs: 15000,
})

const createLegacyKaleLogisticsScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({
    maxPages = config.maxPages,
    fetchText = defaultFetchText,
    fetchListingPage,
  } = {}) {
    const careersHtml = await fetchText(OFFICIAL_CAREERS_URL)

    if (!hasOfficialKaleLogisticsCareersSignals(careersHtml)) {
      throw new Error('Kale Logistics verified official careers page no longer matches the verified public surface')
    }

    const jobs = await darwinboxScraper.run({
      maxPages,
      maxJobs,
      fetchListingPage,
    })
    const scrapedAt = now()

    return mapJobsWithInventoryEvidence(jobs, (job) => ({
      ...job,
      scrapedAt,
    }))
  },
})

export const createKaleLogisticsScraper = (settings={}) => ({
  async run(options={}) {
    const entry=beginCurrentDeadline();let caller
    const captured=new Map()
    try {
      caller=options.signal;captured.set('signal',caller);caller?.throwIfAborted()
      for(const key of ['fetchText','fetchImpl','fetchListingPage','fetchPage','probeUrl','fetchBrowserText','fetchBrowserJson','fetchProtocolTolerantText','fetchJson']) {captured.set(key,options[key]);caller?.throwIfAborted()}
      const bodyOnly=captured.get('fetchText'),metadata=captured.get('fetchImpl')
      if(bodyOnly!=null&&typeof bodyOnly!=='function')throw new TypeError('Kale explicit legacy fetchText must be a function')
      if(metadata!=null&&typeof metadata!=='function')throw new TypeError('Kale fetchImpl must be a function')
      const snapshot=new Proxy(options,{get(target,key){return captured.has(key)?captured.get(key):Reflect.get(target,key,target)}})
      if(typeof bodyOnly==='function') {
        if(metadata!=null||['fetchPage','probeUrl','fetchBrowserText','fetchBrowserJson','fetchProtocolTolerantText','fetchJson'].some(key=>captured.get(key)!=null))throw new TypeError('Kale mixed metadata and legacy transports are unsupported')
        return createLegacyKaleLogisticsScraper(settings).run(snapshot)
      }
      if(captured.get('fetchListingPage')!=null)throw new TypeError('Kale legacy listing callback requires explicit fetchText')
      return runCurrentKale(snapshot,entry)
    }catch(error){caller?.throwIfAborted();throw error}
  },
})
export const run = async (options = {}) => createKaleLogisticsScraper().run(options)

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
