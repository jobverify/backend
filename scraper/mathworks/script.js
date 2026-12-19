import path from 'path'
import { fileURLToPath } from 'url'
import { DOMParser } from '@xmldom/xmldom'

import { loadConfig } from '../../scraper-support/utils/loadConfig.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const CAREER_PAGE_URL = 'https://www.mathworks.com/company/jobs/opportunities.html'
export const INDIA_SEARCH_URL = 'https://www.mathworks.com/company/jobs/opportunities/search?keywords=&location%5B%5D=IN'
export const RSS_FEED_URL = 'https://in.mathworks.com/company/jobs/opportunities/rss.xml'
export const COMPANY = 'MathWorks'
export const SOURCE = 'mathworks'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => {
  const normalized = decodeHtmlEntities(value)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value) => normalizeWhitespace(
  decodeHtmlEntities(value)
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/ul|\/ol)\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n')
    .replace(/<p\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '),
)

const normalizeEmploymentType = (value) => {
  const normalized = normalizeWhitespace(value)?.toLowerCase()
  if (!normalized) return null
  if (normalized === 'full_time' || normalized === 'full time') return 'Full-time'
  if (normalized === 'part_time' || normalized === 'part time') return 'Part-time'
  if (normalized.includes('contract')) return 'Contract'
  if (normalized.includes('intern')) return 'Internship'
  return normalizeWhitespace(value)
}

const normalizeDate = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  const parsed = new Date(normalized)
  return Number.isNaN(parsed.getTime()) ? normalized : parsed.toISOString()
}

const parseLocation = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) {
    return {
      location: null,
      city: null,
      country: null,
    }
  }

  const inMatch = normalized.match(/^IN[-\s]+(.+)$/i)
  if (inMatch) {
    const city = normalizeWhitespace(inMatch[1])
    return {
      location: city ? `${city}, India` : 'India',
      city,
      country: 'India',
    }
  }

  const parts = normalized.split(',').map((part) => normalizeWhitespace(part)).filter(Boolean)
  const city = parts[0] || null
  const country = /india/i.test(normalized) ? 'India' : parts.at(-1) || null

  return {
    location: normalized,
    city,
    country,
  }
}

const extractJobId = (url) => normalizeWhitespace(
  String(url ?? '').match(/\/opportunities\/(\d+)(?:-[^/?#]+|\.html)\/?(?:[?#].*)?$/i)?.[1],
)

const parseJobPostingJsonLd = (html) => {
  const scripts = [...String(html ?? '').matchAll(
    /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/gi,
  )]

  for (const [, rawJson] of scripts) {
    try {
      const parsed = JSON.parse(rawJson)
      if (parsed?.['@type'] === 'JobPosting') return parsed
    } catch {
      // Ignore malformed JSON-LD blobs until the public JobPosting payload is found.
    }
  }

  return null
}

const children = (node, name) => Array.from(node?.childNodes || [])
  .filter(child => child.nodeType === 1 && child.tagName === name)

const child = (node, name) => {
  const matches = children(node, name)
  if (matches.length > 1) throw new Error(`MathWorks feed has duplicate ${name} fields`)
  return matches[0] || null
}

const field = (node, name) => child(node, name)?.textContent || null
const countryNames = new Intl.DisplayNames(['en'], {type: 'region'})

const feedLocation = item => {
  const location = child(item, 'location')
  if (!location) {
    // Older publisher feeds supplied the location in category/description.
    const legacy = parseLocation(field(item, 'category') || field(item, 'description'))
    if (!legacy.country) throw new Error('MathWorks feed location is missing')
    return legacy
  }
  const code = normalizeWhitespace(field(location, 'country'))
  if (!/^[A-Z]{2}$/.test(code || '') || countryNames.of(code) === code) {
    throw new Error('MathWorks structured location country is missing or unknown')
  }
  const locationName = normalizeWhitespace(field(location, 'locationName'))
  const namedCountry = locationName?.match(/^([A-Z]{2})-/)?.[1]
  if (namedCountry && namedCountry !== code) throw new Error('MathWorks location country conflicts with locationName')
  const city = normalizeWhitespace(field(location, 'city'))
  const state = normalizeWhitespace(field(location, 'state'))
  const country = code === 'IN' ? 'India' : countryNames.of(code)
  return {location: [city, state, country].filter(Boolean).join(', '), city, country}
}

export const extractJobsFromFeed = xml => {
  const raw = String(xml ?? '')
  if (!raw || raw.length > 8 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(raw)) {
    throw new Error('MathWorks RSS feed document is invalid')
  }
  const issues = []
  const doc = new DOMParser({errorHandler: {
    warning: message => issues.push(message), error: message => issues.push(message), fatalError: message => issues.push(message),
  }}).parseFromString(raw, 'application/xml')
  if (issues.length || doc.documentElement?.tagName !== 'rss') throw new Error('MathWorks RSS feed XML is malformed')
  const channel = child(doc.documentElement, 'channel')
  if (!channel || normalizeWhitespace(field(channel, 'title')) !== 'MathWorks Job Postings') {
    throw new Error('MathWorks RSS feed publisher identity is missing')
  }
  const items = children(channel, 'item')
  if (doc.getElementsByTagName('item').length !== items.length) throw new Error('MathWorks RSS feed item scope changed')
  const jobsById = new Map()
  for (const item of items) {
    const title = normalizeWhitespace(field(item, 'title_raw') || field(item, 'title'))
    const sourceUrl = normalizeWhitespace(field(item, 'link') || field(item, 'guid'))
    let url
    try { url = new URL(sourceUrl) } catch { throw new Error('MathWorks feed role URL is invalid') }
    if (url.protocol !== 'https:' || !['in.mathworks.com', 'www.mathworks.com'].includes(url.host)
      || url.username || url.password || url.search || url.hash) throw new Error('MathWorks feed role URL host is unqualified')
    const jobId = extractJobId(sourceUrl)
    const nativeId = normalizeWhitespace(field(item, 'id'))
    if (!title || !jobId || (nativeId && nativeId !== jobId)) throw new Error('MathWorks feed role identity does not match its URL')
    const locationData = feedLocation(item)
    const minimumQualification = stripTags(field(item, 'required_qualifications'))
    const preferredQualification = stripTags(field(item, 'qualifications'))
    const sections = [
      ['Summary', stripTags(field(item, 'summary'))],
      ['Responsibilities', stripTags(field(item, 'responsibilities'))],
      ['Qualifications', minimumQualification],
      ['Additional Qualifications', preferredQualification],
    ].filter(([, value]) => value)
    const job = {
      title,
      company: COMPANY,
      department: normalizeWhitespace(field(item, 'job_function')),
      location: locationData.location,
      city: locationData.city,
      country: locationData.country,
      jobId,
      requisitionId: jobId,
      sourceUrl,
      applyUrl: sourceUrl,
      employmentType: null,
      experienceRequired: null,
      minimumQualification,
      preferredQualification,
      requiredSkills: [],
      postingDate: normalizeDate(field(item, 'pubDate')),
      closingDate: null,
      jobDescription: sections.length ? sections.map(([name, value]) => `${name}\n${value}`).join('\n\n') : stripTags(field(item, 'description')),
    }
    const previous = jobsById.get(jobId)
    if (previous && JSON.stringify(previous) !== JSON.stringify(job)) throw new Error(`MathWorks conflicting duplicate requisition ${jobId}`)
    jobsById.set(jobId, job)
  }
  return [...jobsById.values()].filter(job => job.country === 'India')
}

export const extractJobDetail = (html, expectedJob = null) => {
  const jobPosting = parseJobPostingJsonLd(html)
  if (!jobPosting) return {}

  const address = jobPosting?.jobLocation?.address || {}
  const country = address.addressCountry === 'IN'
    ? 'India'
    : normalizeWhitespace(address.addressCountry)
  if (expectedJob) {
    const identifier = typeof jobPosting.identifier === 'string' ? jobPosting.identifier : jobPosting.identifier?.value
    if (String(identifier || '').match(/^(\d+)(?:-|$)/)?.[1] !== expectedJob.jobId
      || normalizeWhitespace(jobPosting.title) !== expectedJob.title
      || normalizeWhitespace(jobPosting.hiringOrganization?.name) !== COMPANY || country !== expectedJob.country) {
      throw new Error('MathWorks detail requisition identity conflicts with its feed record')
    }
  }
  const locality = normalizeWhitespace(address.addressLocality)
  const city = country === 'India' ? normalizeWhitespace(locality?.replace(/,\s*(?:IN|India)$/i, '')) : locality
  const parts = [
    city,
    normalizeWhitespace(address.addressRegion),
    country,
  ].filter(Boolean)

  return {
    title: normalizeWhitespace(jobPosting?.title) || null,
    company: normalizeWhitespace(jobPosting?.hiringOrganization?.name) || null,
    location: parts.join(', ') || null,
    city,
    country,
    employmentType: normalizeEmploymentType(jobPosting?.employmentType),
    postingDate: normalizeWhitespace(jobPosting?.datePosted)?.slice(0, 10) || null,
    closingDate: normalizeWhitespace(jobPosting?.validThrough)?.slice(0, 10) || null,
    jobDescription: stripTags(jobPosting?.description) || null,
  }
}

const defaultFetchText = async (url) => {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/rss+xml,application/xml,text/xml;q=0.9,text/html;q=0.8,*/*;q=0.7',
    },
  })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`)
  }

  return response.text()
}

export const createMathworksScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
} = {}) => ({
  async run({
    fetchText = defaultFetchText,
    now = () => new Date().toISOString(),
  } = {}) {
    const jobs = extractJobsFromFeed(await fetchText(RSS_FEED_URL))
    const selectedJobs = maxJobs ? jobs.slice(0, maxJobs) : jobs
    const enrichedJobs = []

    for (const job of selectedJobs) {
      const detail = extractJobDetail(await fetchText(job.sourceUrl), job)
      enrichedJobs.push({
        ...job,
        ...Object.fromEntries(
          Object.entries(detail).filter(([, value]) => value != null),
        ),
      })
    }

    return enrichedJobs.map((job) => ({
      ...job,
      source: SOURCE,
      link: job.applyUrl || job.sourceUrl,
      scrapedAt: now(),
    }))
  },
})

export const run = async (options = {}) => createMathworksScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
