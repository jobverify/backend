import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { runCurrentObservations } from './currentNative20261220.js'

import BEO_SOFTWARE_CATALOG from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = BEO_SOFTWARE_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const extractFirst = (pattern, value) => {
  const match = String(value ?? '').match(pattern)
  return match ? match[1] : null
}

const toAbsoluteUrl = (value) => {
  try {
    return new URL(String(value ?? ''), CAREERS_URL).toString()
  } catch {
    return null
  }
}

const toIsoDate = (value) => {
  const match = String(value ?? '').match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (!match) return null
  return `${match[3]}-${match[2]}-${match[1]}`
}

export const hasOfficialCareersSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<title>\s*Jobs at BEO Software [–-] Current Openings\s*<\/title>/i.test(rawHtml) && /https:\/\/beo-software\.in\/discover-jobs/.test(rawHtml)
    || /<title>\s*Discover Jobs/i.test(rawHtml)
    && normalized.includes('Discover Jobs')
    && (
      /Location\s*:|Posted on/i.test(normalized)
      || hasVerifiedSubscriptionShell(rawHtml)
    )
}

export const hasVerifiedSubscriptionShell = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<title>\s*Discover Jobs/i.test(rawHtml)
    && normalized.includes('Join our community')
    && normalized.includes('Be the first one to get alerts when we post new job opportunities')
    && /subscription-form/i.test(rawHtml)
}

export const extractJobCards = (html = '') => Array.from(
  String(html ?? '').matchAll(/<(article|li)\b[^>]*>([\s\S]*?)<\/\1>/gi),
  (match) => {
    const block = match[2]
    const title = normalizeWhitespace(
      extractFirst(/<h2[^>]*>([\s\S]*?)<\/h2>/i, block)
        || extractFirst(/<p[^>]*class=["'][^"']*\bsearch-headding\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i, block),
    )
    const location = normalizeWhitespace(extractFirst(/<p>\s*Location\s*:\s*([^<]+)<\/p>/i, block))
    const postedOn = normalizeWhitespace(extractFirst(/<p>\s*Posted on\s*([^<]+)<\/p>/i, block))
    const detailUrl = toAbsoluteUrl(extractFirst(/<a[^>]+href=["']([^"']+)["']/i, block))

    return {
      title,
      location: location || null,
      city: location,
      postingDate: toIsoDate(postedOn),
      detailUrl,
    }
  },
).filter((job) => job.title && job.detailUrl)

export const createBeoSoftwareScraper = () => ({ run: runCurrentObservations })

export const run = async (options = {}) => createBeoSoftwareScraper().run(options)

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
