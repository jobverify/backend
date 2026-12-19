import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { FRONTEGG_CATALOG } from './catalog.js'
import { readCurrentFronteggPage, runCurrentFronteggNativeEmpty } from './currentNativeEmpty.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = FRONTEGG_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_JOB_DETAIL_URL = PROVIDER_METADATA.verifiedJobDetailUrl

const decodeHtmlEntities = (value = '') =>
  String(value ?? '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value = '') =>
  decodeHtmlEntities(String(value ?? ''))
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const toAbsoluteUrl = (value, baseUrl = CAREERS_URL) => {
  try {
    return new URL(String(value ?? ''), baseUrl).toString()
  } catch {
    return null
  }
}

const stripTags = (value = '') =>
  decodeHtmlEntities(String(value ?? ''))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export const hasOfficialCareersPageSignal = (html = '') => {
  try { readCurrentFronteggPage(html); return true } catch { return false }
}

const extractListingCards = (html = '') => {
  const cards = []

  for (const match of String(html ?? '').matchAll(/<a\b[^>]*href=["']([^"']*\/careers\/co\/[^"']+\/all)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const absoluteUrl = toAbsoluteUrl(match[1], CAREERS_URL)
    if (!absoluteUrl) continue

    cards.push({
      url: absoluteUrl,
      label: stripTags(match[2]),
    })
  }

  return cards
}

export const extractListingLinks = (html = '') =>
  [...new Set(extractListingCards(html).map((card) => card.url))]

const extractHeadingText = (html = '', pattern) => {
  const match = String(html ?? '').match(pattern)
  return stripTags(match?.[1] ?? '')
}

export const hasOfficialJobDetailSignal = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return /<title>\s*Job opportunity:/i.test(page)
    && text.includes('About The Position')
    && text.includes('Apply for this position')
    && text.includes('All Jobs')
}

const htmlSectionToText = (html = '') =>
  decodeHtmlEntities(String(html ?? ''))
    .replace(/<li[^>]*>\s*/gi, '\n- ')
    .replace(/<\/li>/gi, '')
    .replace(/<h[1-6][^>]*>\s*/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '')
    .replace(/<p[^>]*>\s*/gi, '\n')
    .replace(/<\/p>/gi, '')
    .replace(/<ul[^>]*>|<\/ul>|<ol[^>]*>|<\/ol>|<div[^>]*>|<\/div>|<section[^>]*>|<\/section>|<main[^>]*>|<\/main>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')

export const parseJobDetail = (html = '', jobUrl = '') => {
  const title = extractHeadingText(html, /<h[1-3][^>]*>\s*(.*?)\s*<\/h[1-3]>/i)
  const location = extractHeadingText(
    html,
    /<h[1-3][^>]*>[\s\S]*?<\/h[1-3]>\s*<p[^>]*>\s*(.*?)\s*<\/p>/i,
  )
  const descriptionMatch = String(html ?? '').match(
    /(<h[1-6][^>]*>\s*About The Position\s*<\/h[1-6]>[\s\S]*?)<h[1-6][^>]*>\s*Apply for this position\s*<\/h[1-6]>/i,
  )

  if (!title || !location || !descriptionMatch) {
    throw new Error(`Frontegg job detail page no longer matches the verified public surface: ${jobUrl}`)
  }

  return {
    title,
    location,
    jobDescription: htmlSectionToText(descriptionMatch[1]),
  }
}

export const createFronteggScraper = () => ({
  run: runCurrentFronteggNativeEmpty,
})

export const run = async (options = {}) => createFronteggScraper().run(options)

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
