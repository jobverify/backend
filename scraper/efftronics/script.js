import path from 'path'
import { fileURLToPath } from 'url'
import { setTimeout as delay } from 'node:timers/promises'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const HOMEPAGE_URL = 'https://www.efftronics.com/'
export const CAREERS_URL = 'https://www.efftronics.com/careers'
export const APPLY_URL = 'https://www.efftronics.com/resume-upload'

const COMPANY = 'Efftronics'
const SOURCE = 'efftronics'
const DEFAULT_LOCATION = 'Mangalagiri, Andhra Pradesh, India'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'

const CAREERS_MARKERS = [
  'Join us',
  'Current Vacancies',
  'Walk-in Interviews every Tuesday at 9:00 AM @ Mangalagiri',
  'Career Development with Efftronics',
]

const QUALIFICATION_LINE_PATTERN = /\b(B\.?Tech|M\.?Tech|MCA|M\.Sc|BSC|B\.Sc|Diploma|ITI|Mechanical|Computers|ECE|EEE|EIE|CSE|IT|Freshers preferred)\b/i

const decodeHtml = (value) => String(value ?? '')
  .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
  .replace(/&#(\d+);/g, (_, codePoint) => String.fromCodePoint(Number.parseInt(codePoint, 10)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => decodeHtml(value)
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/[\u201C\u201D]/g, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const stripTags = (value) => normalizeWhitespace(
  decodeHtml(value)
    .replace(/<(br|\/p|\/div|\/li|\/section|\/article|\/ul|\/ol|\/h[1-6]|\/span)\b[^>]*>/gi, '\n')
    .replace(/<(p|div|li|section|article|ul|ol|h[1-6]|span)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '),
)

const slugify = (value) => normalizeWhitespace(value)
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')

const toTextLines = (html) => decodeHtml(String(html ?? ''))
  .replace(/<(br|\/p|\/div|\/li|\/section|\/article|\/ul|\/ol|\/h[1-6]|\/span)\b[^>]*>/gi, '\n')
  .replace(/<(p|div|li|section|article|ul|ol|h[1-6]|span)\b[^>]*>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .split(/\r?\n/)
  .map((line) => normalizeWhitespace(line))

const unique = (items) => [...new Set(items.filter(Boolean))]

const looksLikeRoleTitle = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return false
  if (normalized.length > 80) return false
  if (/[.?!:]/.test(normalized)) return false

  return /\b(Engineer|Administrator|Technician|Executive|Associate|Analyst|Designer|Scientist)\b/i.test(normalized)
}

const splitGroups = (lines) => {
  const groups = []
  let current = []

  for (const line of lines) {
    if (!line) {
      if (current.length > 0) {
        groups.push(current)
        current = []
      }
      continue
    }

    current.push(line)
  }

  if (current.length > 0) {
    groups.push(current)
  }

  return groups
}

const extractBetweenMarkers = (lines, startMarker, endMarker) => {
  const startIndex = lines.findIndex((line) => line?.includes(startMarker))
  if (startIndex < 0) return []

  const endIndex = lines.findIndex((line, index) => index > startIndex && line?.includes(endMarker))
  return lines.slice(startIndex + 1, endIndex > startIndex ? endIndex : undefined)
}

const findTitleCandidate = (lines, startIndex) => {
  if (!lines[startIndex]) return null

  const nonEmptyLines = []
  for (let index = startIndex; index < lines.length && nonEmptyLines.length < 3; index += 1) {
    if (lines[index]) {
      nonEmptyLines.push(lines[index])
    }
  }

  for (const length of [1, 2, 3]) {
    const slice = nonEmptyLines.slice(0, length)
    if (slice.length !== length) continue

    const candidate = slice.join(' ')
    if (looksLikeRoleTitle(candidate)) {
      return {
        title: candidate,
        nextIndex: startIndex + nonEmptyLines
          .slice(0, length)
          .reduce((count, _, idx) => {
            let seen = 0
            for (let lineIndex = startIndex; lineIndex < lines.length; lineIndex += 1) {
              if (lines[lineIndex]) {
                seen += 1
              }

              if (seen === idx + 1) {
                count = Math.max(count, lineIndex + 1 - startIndex)
                break
              }
            }

            return count
          }, 0),
      }
    }
  }

  return null
}

const extractVacancyCards = (html) => {
  const sectionLines = extractBetweenMarkers(
    toTextLines(html),
    'Current Vacancies',
    'Career Development with Efftronics',
  )

  const jobs = []

  for (let index = 0; index < sectionLines.length; index += 1) {
    const titleMatch = findTitleCandidate(sectionLines, index)
    if (!titleMatch) continue

    const blockLines = []
    let cursor = titleMatch.nextIndex

    while (cursor < sectionLines.length) {
      const line = sectionLines[cursor]
      if (/^Details$/i.test(line)) break
      blockLines.push(line)
      cursor += 1
    }

    if (cursor >= sectionLines.length || !/^Details$/i.test(sectionLines[cursor])) {
      continue
    }

    index = cursor

    const groups = splitGroups(blockLines)
    const flattenedLines = groups.flat()
    const qualifications = []
    const skills = []

    for (const line of flattenedLines) {
      if (skills.length > 0) {
        skills.push(line)
        continue
      }

      if (QUALIFICATION_LINE_PATTERN.test(line)) {
        qualifications.push(line)
        continue
      }

      skills.push(line)
    }

    jobs.push({
      title: titleMatch.title,
      minimumQualification: qualifications.join(' '),
      requiredSkills: unique(skills.map((skill) => normalizeWhitespace(skill))),
    })
  }

  return jobs
}

const extractDetailSection = (html, title) => {
  const headings = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2\s*>/gi)]
  const matching = headings.filter((heading) => stripTags(heading[1]) === title)
  if (matching.length !== 1) return ''

  const heading = matching[0]
  const nextHeading = headings[headings.indexOf(heading) + 1]
  let section = html.slice(heading.index, nextHeading?.index)
  const formOrFooter = section.search(/<(?:form|footer)\b/i)
  if (formOrFooter >= 0) section = section.slice(0, formOrFooter)
  section = section.replace(/<(a|button)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi,
    (markup, _tag, content) => /^Apply Now$/i.test(stripTags(content) || '') ? '\nApply Now\n' : markup)
  return toTextLines(section).join('\n')
}

const extractLabelValue = (sectionText, label) => {
  const lines = sectionText
    .split(/\r?\n/)
    .map((line) => normalizeWhitespace(line))
    .filter((line) => line !== null)

  const labelIndex = lines.findIndex((line) => line === label)
  if (labelIndex < 0) return null

  const values = []
  for (let index = labelIndex + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (!line) {
      if (values.length > 0) break
      continue
    }

    if (
      line === 'Apply Now'
      || line === 'SERVICE AGREEMENT'
      || line === 'Responsibilities'
      || line === 'Knowledge & Skills'
      || line === 'Behavioural Attributes'
      || line === 'Qualification'
      || line === 'Job Location'
    ) {
      break
    }

    values.push(line)
  }

  return values.length > 0 ? values.join(' ') : null
}

const extractDescription = (sectionText) => {
  const lines = sectionText
    .split(/\r?\n/)
    .map((line) => normalizeWhitespace(line))
    .filter(Boolean)

  const startIndex = lines.findIndex((line) => /^At Efftronics,/i.test(line)
    || /^(?:Job )?Responsibilities$/i.test(line))
  if (startIndex < 0) return null
  const content = lines.slice(startIndex)
  const endIndex = content.findIndex((line) => /^Apply Now$/i.test(line) || /^If any queries mail to /i.test(line))
  const bodyLines = endIndex >= 0 ? content.slice(0, endIndex) : content
  const sectionHeading = /^(?:(?:Job )?Responsibilities|About Job Role|Knowledge & Skills|Behavioural Attributes|Nature of Job|Eligibility|SERVICE AGREEMENT|Qualification|Job Location)$/i
  let insideResponsibilities = false
  const substantiveResponsibilities = bodyLines.some((line) => {
    if (/^(?:Job )?Responsibilities$/i.test(line)) {
      insideResponsibilities = true
      return false
    }
    if (sectionHeading.test(line)) insideResponsibilities = false
    return insideResponsibilities && !/^At Efftronics,/i.test(line)
  })
  if (!substantiveResponsibilities
    && !bodyLines.some((line) => /^The primary purpose of .+\s+is\s+\S/i.test(line))) return null

  const descriptionLines = []
  for (const line of bodyLines) {
    if (
      line === 'Qualification'
      || line === 'Job Location'
      || line === 'Apply Now'
      || line === 'About Job Role'
      || line === 'Responsibilities'
      || line === 'Knowledge & Skills'
      || line === 'Behavioural Attributes'
      || /^If any queries mail to /i.test(line)
    ) {
      continue
    }

    descriptionLines.push(line)
  }

  return descriptionLines.length > 0 ? descriptionLines.join(' ') : null
}

const buildJob = ({ title, minimumQualification, requiredSkills, detailText }) => {
  const location = extractLabelValue(detailText, 'Job Location') || DEFAULT_LOCATION
  const city = location.split(',')[0]?.trim() || 'Mangalagiri'
  const roleDescription = extractDescription(detailText)
  const detailQualification = extractLabelValue(detailText, 'Qualification')
  const description = roleDescription && detailQualification
    ? `Qualification: ${detailQualification}. ${roleDescription}` : roleDescription
  const requiredExperience = description?.match(/\bExperience\s+Required\s*:\s*(\d+(?:\.\d+)?(?:\s*[-\u2013]\s*\d+(?:\.\d+)?)?\+?\s*(?:years?|months?))\b/i)
    || description?.match(/\b(\d+(?:\.\d+)?(?:\s*[-\u2013]\s*\d+(?:\.\d+)?)?\+?\s*(?:years?|months?))\s+(?:of\s+)?(?:relevant\s+)?(?:work\s+)?experience\b/i)
  const experienceRequired = requiredExperience ? normalizeWhitespace(requiredExperience[1])
    : /\bExperience preferred\b/i.test(description || '') ? 'Experience preferred'
      : /\bFreshers (?:are )?preferred\b/i.test(description || '') ? 'Freshers preferred' : null

  return {
    title,
    company: COMPANY,
    department: null,
    location,
    city,
    country: 'India',
    jobId: slugify(title),
    requisitionId: slugify(title),
    sourceUrl: `${CAREERS_URL}#${slugify(title)}`,
    applyUrl: APPLY_URL,
    employmentType: null,
    experienceRequired,
    minimumQualification: minimumQualification || null,
    preferredQualification: null,
    requiredSkills,
    postingDate: null,
    closingDate: null,
    jobDescription: description,
  }
}

export const hasOfficialHomepageSignal = (html) => {
  const page = String(html ?? '')
  const normalized = stripTags(page)
  return /<title>\s*Efftronics Systems Pvt\. Ltd\.\s*<\/title>/i.test(page)
    && /href=["']https:\/\/www\.efftronics\.com\/careers["']/i.test(page)
    && /YOUR ONE-STOP DESTINATION FOR END-TO-END SMART SOLUTIONS/i.test(normalized)
}

export const hasOfficialCareersSignal = (html) => {
  const page = String(html ?? '')
  return /<title>\s*Careers\s*\|\s*Efftronics Systems Pvt\. Ltd\.\s*<\/title>/i.test(page)
    && CAREERS_MARKERS.every((marker) => page.includes(marker))
    && /Apply Now/i.test(page)
}

const listingMarkup = html => String(html ?? '').replace(
  /<!--[\s\S]*?(?:-->|$)|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
  ' ',
)

export const extractPublicListings = (html) => {
  const page = listingMarkup(html)
  const cards = extractVacancyCards(page)

  return cards.map((card) => buildJob({
    ...card,
    detailText: extractDetailSection(page, card.title),
  }))
}

const failure = (message, fields = {}, cause) => Object.assign(new Error(message, { cause }), {
  abortRetries: true,
  failureKind: 'surface_drift_or_fail_closed',
  lifecycleCleanupAllowed: false,
  sourceScopeComplete: false,
  ...fields,
})

const linkMatches = (link, base, url) => typeof link.attrs.href === 'string'
  && URL.canParse(link.attrs.href, base) && new URL(link.attrs.href, base).href === url

const hasCurrentHomepage = (html) => {
  const page = readNativeDocument(html)
  const { titles } = activeHead(html)
  const canonicals = page.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles.length === 1 && titles[0] === 'Efftronics Systems Pvt. Ltd.' && canonicals.length === 1
    && canonicals[0].attrs.href === HOMEPAGE_URL && !page.nodes(node => node.tag === 'base').length
    && page.nodes(node => node.tag === 'a' && page.text(node) === 'Careers'
      && linkMatches(node, HOMEPAGE_URL, CAREERS_URL)).length > 0
}

const locationEvidence = new Map([
  ['Mangalagiri', { city: 'Mangalagiri', country: 'India' }],
  ['Anywhere in India', { city: null, country: 'India' }],
])

const readAuthoredWorksite = (page, panel) => {
  const columns = page.nodes(node => node.tag === 'div' && node.children.some(child =>
    child?.tag === 'h4' && page.text(child) === 'Job Location'), panel)
  if (columns.length !== 1) return null
  const values = page.nodes(node => node.tag === 'h5', columns[0])
  return values.length === 1 ? page.text(values[0]) : null
}

const readCurrentVacancies = (html) => {
  const page = readNativeDocument(html, { sourceRanges: true })
  const carousels = page.nodes(node => node.attrs.id === 'carousel')
  if (carousels.length !== 1 || !page.hasClass(carousels[0], 'carousel')
    || carousels[0].attrs['data-ride'] !== 'carousel' || page.nodes(node => node.tag === 'base').length) {
    throw failure('Efftronics current vacancies carousel changed')
  }
  const [carousel] = carousels
  const sectionHeadings = page.nodes(node => node.tag === 'h3' && page.hasClass(node, 'splHeading'))
  const vacancy = sectionHeadings.filter(node => page.text(node) === 'Current Vacancies')
  const development = sectionHeadings.filter(node => page.text(node) === 'Career Development with Efftronics')
  if (vacancy.length !== 1 || development.length !== 1 || vacancy[0].sourceStart >= carousel.sourceStart
    || !(development[0].sourceStart >= carousel.sourceEnd)) throw failure('Efftronics active vacancy section boundaries changed')
  const cards = page.nodes(node => page.hasClass(node, 'card-container'), carousel)
  if (!cards.length || cards.length > 50) throw failure('Efftronics vacancy card inventory requires review')

  const seenIds = new Set(), seenTitles = new Set(), rows = []
  for (const card of cards) {
    const headings = page.nodes(node => node.tag === 'h3' && page.hasClass(node, 'prefession'), card)
    const controls = page.nodes(node => node.tag === 'a' && node.attrs['data-toggle'] === 'modal'
      && page.text(node) === 'Details', card)
    const title = headings.length === 1 ? page.text(headings[0]) : ''
    const titleKey = slugify(title)
    const target = controls.length === 1 && controls[0].attrs.href === '#' ? controls[0].attrs['data-target'] : null
    if (!titleKey || title.length > 120 || !/^#[A-Za-z][A-Za-z\d-]*$/.test(target ?? '') || seenIds.has(target)
      || seenTitles.has(titleKey)) throw failure('Efftronics vacancy card identity or modal binding changed')
    seenIds.add(target)
    seenTitles.add(titleKey)

    const id = target.slice(1)
    const panels = page.nodes(node => node.attrs.id === id)
    const [panel] = panels
    if (panels.length !== 1 || !page.hasClass(panel, 'jobModal') || panel.attrs.role !== 'dialog'
      || !Number.isInteger(panel.sourceEnd)) {
      rows.push({ id, title, hold: 'role-panel-unverified' })
      continue
    }
    const panelHeadings = page.nodes(node => node.tag === 'h2' && page.hasClass(node, 'modal-title'), panel)
    const applyLinks = page.nodes(node => node.tag === 'a' && page.text(node) === 'Apply Now', panel)
    if (panelHeadings.length !== 1 || page.text(panelHeadings[0]) !== title
      || applyLinks.length !== 1 || !linkMatches(applyLinks[0], CAREERS_URL, APPLY_URL)) {
      rows.push({ id, title, hold: 'role-title-or-application-declaration-unverified' })
      continue
    }
    const [qualification] = page.nodes(node => node.tag === 'p' && page.hasClass(node, 'qualification'), card)
    const skills = page.nodes(node => node.tag === 'p' && page.hasClass(node, 'text-center'), card)
    const detailText = extractDetailSection(listingMarkup(html.slice(panel.sourceStart, panel.sourceEnd)), title)
    const location = readAuthoredWorksite(page, panel)
    const worksite = locationEvidence.get(location)
    const job = buildJob({ title, detailText, minimumQualification: qualification && page.text(qualification),
      requiredSkills: unique(skills.flatMap(node => toTextLines(html.slice(node.sourceStart, node.sourceEnd)))) })
    if (!worksite || !job.jobDescription || !job.minimumQualification) {
      rows.push({ id, title, hold: 'public-criteria-or-india-worksite-unverified' })
      continue
    }
    rows.push({ id, title, job: { ...job, ...worksite, location, sourceUrl: `${CAREERS_URL}${target}` } })
  }
  return rows
}

const readPublisherOnce = async (url, fetchImpl, signal) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    timeoutMs: 15000,
    overflowError: failure('Efftronics public response exceeded its byte bound', { requestedUrl: url }),
    fetchImpl: async (request, options) => {
      const received = await fetchImpl(request, { ...options, credentials: 'omit',
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' } })
      const status = received.status
      const access = isHttpAccessChallenge(received) || received.headers.get('x-vercel-mitigated') === 'challenge'
        || [401, 403, 406, 407, 423, 429, 451].includes(status)
      if (access || status !== 200 || received.url !== url
        || !/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(received.headers.get('content-type') ?? '')) {
        void received.body?.cancel().catch(() => {})
        const kind = access ? 'blocked_or_access_denied' : status >= 500 || status === 408 ? 'network_or_timeout' : 'surface_drift_or_fail_closed'
        throw failure('Efftronics exact public publisher response did not qualify', {
          failureKind: kind, status, httpStatus: status, requestedUrl: url, responseUrl: received.url,
          abortRetries: kind !== 'network_or_timeout',
        }, buildHttpError(received, url))
      }
      return received
    },
  })
  const html = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.from(response.bodyBase64, 'base64'))
  if (/<title[^>]*>\s*(?:Just a moment|Access Denied|Forbidden|Verify You Are Human|Attention Required)\b/i.test(html)) {
    throw failure('Efftronics public publisher access blocked', {
      requestedUrl: url, status: response.status, failureKind: 'blocked_or_access_denied',
    })
  }
  return html
}

const readPublisher = async (url, fetchImpl, signal) => {
  try {
    return await readPublisherOnce(url, fetchImpl, signal)
  } catch (error) {
    if (!['UND_ERR_CONNECT_TIMEOUT', 'ETIMEDOUT'].includes(error.cause?.code ?? error.code)) throw error
    await delay(500, undefined, { signal })
    return readPublisherOnce(url, fetchImpl, signal)
  }
}

const checkExactCareers = async (read) => {
  const html = await read(CAREERS_URL)
  if (!hasOfficialCareersSignal(html)) throw failure('Efftronics careers page no longer matches the verified official public jobs surface')
  return html
}

export const createEfftronicsScraper = () => ({
  async run({ fetchText, fetchImpl = fetch, signal, now = () => new Date().toISOString() } = {}) {
    const read = fetchText ?? (url => readPublisher(url, fetchImpl, signal))
    const homepageHtml = await read(HOMEPAGE_URL)
    const current = hasCurrentHomepage(homepageHtml)
    if (!current && (!fetchText || !hasOfficialHomepageSignal(homepageHtml))) {
      throw failure('Efftronics homepage no longer matches the verified official public site')
    }

    const careersHtml = await checkExactCareers(read)
    const withSource = job => ({ ...job, source: SOURCE, link: job.applyUrl || job.sourceUrl, scrapedAt: now() })
    if (!current) return extractPublicListings(careersHtml).map(withSource)

    const opening = readCurrentVacancies(careersHtml)
    if (!hasCurrentHomepage(await read(HOMEPAGE_URL))) throw failure('Efftronics closing publisher declaration changed')
    const closing = readCurrentVacancies(await checkExactCareers(read))
    if (JSON.stringify(opening) !== JSON.stringify(closing)) throw failure('Efftronics closing vacancy roster changed')

    const jobs = opening.filter(row => row.job).map(row => withSource(row.job))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      openingRoleIds: opening.map(row => row.id), closingRoleIds: closing.map(row => row.id),
      heldRoles: opening.filter(row => row.hold), companyIndiaTotal: null, companyGlobalTotal: null,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, {
      status: jobs.length ? 'discovery-only' : 'coverage-gap', surface: CAREERS_URL,
      firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 4,
      verifiedAt: now(), reason: 'paired-employer-declared-carousel-with-unverified-company-totals',
    })
  },
})

export const run = async (options = {}) => createEfftronicsScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  console.log(`Running Efftronics scraper standalone (${isDryRun ? 'dry-run' : 'live'})...`)
  const jobs = await run()
  console.log(`\nTotal India jobs scraped: ${jobs.length}`)

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
    console.log(`Dry run - wrote ${jobs.length} jobs to jobs.json`)
  } else {
    const result = await saveToDB(jobs, SOURCE)
    console.log('DB result:', result)
    process.exit(0)
  }
}
