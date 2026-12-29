import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { runCurrentPublisherHandoff } from '../../scraper-support/native-sources/currentPublisherHandoff.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'mode'
export const COMPANY = 'Mode'
export const VERIFIED_ON = '2026-12-29'
export const CAREERS_PAGE_URL = 'https://mode.com/careers'
export const CANONICAL_MODE_CAREERS_URL = 'https://mode.com/careers/'
export const THOUGHTSPOT_CAREERS_URL = 'https://www.thoughtspot.com/careers'
export const MODE_ACQUISITION_PRESS_URL = 'https://mode.com/press/thoughtspot-acquires-mode/'
export const THOUGHTSPOT_ACQUISITION_PRESS_URL =
  'https://www.thoughtspot.com/press-releases/thoughtspot-completes-200m-acquisition-of-mode-analytics'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&#038;|&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const normalizeComparableUrl = (value) => {
  try {
    const url = new URL(String(value ?? '').trim())
    url.hash = ''
    url.search = ''

    if (!url.pathname || url.pathname === '/') {
      return `${url.origin}/`
    }

    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`
  } catch {
    return null
  }
}

export const hasThoughtSpotCareersSurfaceSignal = ({ finalUrl, html } = {}) => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)
  const comparableFinalUrl = normalizeComparableUrl(finalUrl)

  return (
    comparableFinalUrl === normalizeComparableUrl(CAREERS_PAGE_URL)
      || comparableFinalUrl === normalizeComparableUrl(THOUGHTSPOT_CAREERS_URL)
  )
    && text.includes('ThoughtSpot')
    && text.includes('Careers')
    && text.includes('©2026 ThoughtSpot Inc.')
    && /href="https:\/\/www\.thoughtspot\.com\/careers"/i.test(page)
}

export const hasModeAcquisitionSignal = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return text.includes('ThoughtSpot acquires Mode')
    && text.includes('$200M acquisition of Mode')
    && text.includes('June 26, 2023')
}

export const hasThoughtSpotCompletionSignal = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return text.includes('ThoughtSpot Completes $200M Acquisition of Mode Analytics')
    && text.includes('July 19, 2023')
    && text.includes('Mode Analytics')
}

const currentProfile = {
  source: SOURCE,
  urls: [CAREERS_PAGE_URL, CANONICAL_MODE_CAREERS_URL, THOUGHTSPOT_CAREERS_URL, THOUGHTSPOT_ACQUISITION_PRESS_URL],
  redirects: [[CAREERS_PAGE_URL, 301, CANONICAL_MODE_CAREERS_URL], [CANONICAL_MODE_CAREERS_URL, 301, THOUGHTSPOT_CAREERS_URL]],
  async observe({ readDocument, requireRedirect, requireScope }) {
    await requireRedirect(CAREERS_PAGE_URL, CANONICAL_MODE_CAREERS_URL, 'Mode no longer declares its current canonical Careers path')
    await requireRedirect(CANONICAL_MODE_CAREERS_URL, THOUGHTSPOT_CAREERS_URL, 'Mode Careers no longer declares ThoughtSpot Careers')
    const careers = await readDocument(THOUGHTSPOT_CAREERS_URL)
    requireScope(careers.titles.includes('Careers | ThoughtSpot') && careers.document.nodes(node => /^h[1-3]$/.test(node.tag)
      && careers.document.text(node) === 'Open Roles').length > 0,
    'ThoughtSpot’s Careers page no longer identifies its current Open Roles publisher')
    const notice = await readDocument(THOUGHTSPOT_ACQUISITION_PRESS_URL)
    const noticeTitle = 'ThoughtSpot Completes $200M Acquisition of Mode Analytics'
    requireScope(notice.titles.includes(noticeTitle) && notice.document.nodes(node => node.tag === 'h1'
      && notice.document.text(node) === noticeTitle).length === 1,
    'The official ThoughtSpot acquisition announcement no longer verifies the Mode relationship')
    requireScope(!careers.document.nodes(node => node.tag === 'body')
      .some(node => /\b(?:Mode Analytics|join Mode|careers at Mode)\b/i.test(careers.document.text(node))),
    'ThoughtSpot Careers names Mode in a recruiting context that needs separate employer scope verification')
    return { surface: THOUGHTSPOT_CAREERS_URL, reason: 'thoughtspot-careers-mode-employer-scope-unverified',
      observations: { publisher: 'ThoughtSpot', acquisitionNotice: THOUGHTSPOT_ACQUISITION_PRESS_URL, modeEmployerScopeVerified: false } }
  },
}

export const createModeScraper = () => ({
  async run(options = {}) {
    const { fetchPage, signal } = options
    if (!fetchPage) return runCurrentPublisherHandoff(options, currentProfile)
    const careersPage = await fetchPage(CAREERS_PAGE_URL, { signal })
    if (!hasThoughtSpotCareersSurfaceSignal(careersPage)) {
      throw new Error('Verified Mode careers redirect surface changed materially')
    }

    const modeAcquisitionPage = await fetchPage(MODE_ACQUISITION_PRESS_URL, { signal })
    if (!hasModeAcquisitionSignal(modeAcquisitionPage?.html)) {
      throw new Error('Verified Mode acquisition announcement changed materially')
    }

    const thoughtspotAcquisitionPage = await fetchPage(THOUGHTSPOT_ACQUISITION_PRESS_URL, { signal })
    if (!hasThoughtSpotCompletionSignal(thoughtspotAcquisitionPage?.html)) {
      throw new Error('Verified ThoughtSpot acquisition completion announcement changed materially')
    }

    return []
  },
})

export const run = async (options = {}) => createModeScraper().run(options)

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
