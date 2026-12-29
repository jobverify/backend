import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, activeScripts, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { HASURA_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = HASURA_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const REDIRECTED_CAREERS_URL = PROVIDER_METADATA.redirectedCareersPageUrl
export const GEM_BOARD_URL = PROVIDER_METADATA.officialGemBoardUrl
export const GRAPHQL_URL = PROVIDER_METADATA.graphqlApiUrl
export const GEM_BOARD_BUNDLE_URL = PROVIDER_METADATA.gemBoardBundleUrl
export const GEM_BOARD_TRACKING_ID = PROVIDER_METADATA.gemBoardTrackingId
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

const BOARD_ID = 'promptql'

export const LIST_QUERY = `
query JobBoardList($boardId: String!) {
  oatsExternalJobPostings(boardId: $boardId) {
    jobPostings {
      id
      extId
      title
      locations {
        id
        name
        city
        isoCountry
        isRemote
        extId
      }
      job {
        id
        department {
          id
          name
          extId
        }
        locationType
        employmentType
      }
    }
  }
  oatsExternalJobPostingsFilters(boardId: $boardId) {
    type
    displayName
    rawValue
    value
    count
  }
  jobBoardExternal(vanityUrlPath: $boardId) {
    id
    teamDisplayName
    descriptionHtml
    pageTitle
  }
}
`

export const DETAIL_QUERY = `
query ExternalJobPostingQuery($boardId: String!, $extId: String!) {
  oatsExternalJobPosting(boardId: $boardId, extId: $extId) {
    id
    title
    descriptionHtml
    extId
    startDateTs
    firstPublishedTsSec
    companyLogo
    companyUrl
    isApplicationFormHidden
    isUnlistedExternally
    locations {
      id
      extId
      name
      city
      isoCountry
      isRemote
    }
    job {
      id
      locationType
      employmentType
      requisitionId
      teamDisplayName
      department {
        id
        extId
        name
      }
      locations {
        id
        extId
        name
        city
        isoCountry
        isRemote
      }
    }
    jobPostSectionHtml {
      introHtml
      outroHtml
    }
    compensationHtml
  }
}
`

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&#x27;|&apos;|&rsquo;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => decodeHtmlEntities(value)
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+([,.;:!?])/g, '$1')
  .replace(/\s+/g, ' ')
  .trim()

const normalizeUrl = (value) => {
  try {
    return new URL(value).toString().replace(/\/$/, '')
  } catch {
    return null
  }
}

export const hasOfficialCareersSignal = (page = {}) => {
  const rawHtml = String(page.html ?? '')
  const normalized = normalizeWhitespace(rawHtml).toLowerCase()

  return Number(page.status) === 200
    && normalizeUrl(page.url) === REDIRECTED_CAREERS_URL
    && normalized.includes('join us to build the future of reliable ai')
    && normalized.includes('see open roles')
    && normalized.includes('life at promptql')
    && rawHtml.includes(GEM_BOARD_URL)
}

export const hasOfficialGemBoardSignal = (page = {}) => {
  const rawHtml = String(page.html ?? '')
  const normalized = normalizeWhitespace(rawHtml).toLowerCase()

  return Number(page.status) === 200
    && normalizeUrl(page.url) === GEM_BOARD_URL
    && normalized.includes('promptql careers')
    && rawHtml.includes(GEM_BOARD_TRACKING_ID)
    && /https:\/\/static\.gem\.com\/scripts\/jobBoards\.[^"' ]+\.v2\.min\.js/i.test(rawHtml)
}

const hasValidPosting = (posting) =>
  posting
  && typeof posting.extId === 'string'
  && posting.extId.length > 0
  && typeof posting.title === 'string'
  && posting.title.length > 0
  && Array.isArray(posting.locations)

export const hasValidJobBoardListPayload = (payload) => {
  const postings = payload?.data?.oatsExternalJobPostings?.jobPostings
  const board = payload?.data?.jobBoardExternal

  return Array.isArray(postings)
    && postings.length > 0
    && postings.every(hasValidPosting)
    && typeof board?.pageTitle === 'string'
    && board.pageTitle === 'PromptQL Careers'
    && typeof board?.teamDisplayName === 'string'
    && /promptql/i.test(board.teamDisplayName)
}

export const isTalentCommunityPosting = (title) =>
  /\btalent community\b/i.test(String(title ?? ''))

const extractIndiaLocations = (locations = []) =>
  locations.filter((location) => location?.isoCountry === 'IND')

const dedupe = (values) => {
  const seen = new Set()
  const uniqueValues = []

  for (const value of values) {
    if (!value || seen.has(value)) continue
    seen.add(value)
    uniqueValues.push(value)
  }

  return uniqueValues
}

const toLocationLabel = (location) => {
  if (location?.isRemote) return 'Remote, India'

  const normalizedCity = normalizeCity(location?.city || location?.name || '')
  if (normalizedCity && normalizedCity.toLowerCase() !== 'india') {
    return `${normalizedCity}, India`
  }

  return 'India'
}

const getPrimaryCity = (locations) => {
  for (const location of locations) {
    if (location?.isRemote) continue

    const city = normalizeCity(location?.city || location?.name || '')
    if (city && city.toLowerCase() !== 'india') {
      return city
    }
  }

  const fallback = locations.find((location) => location?.city || location?.name)
  if (!fallback) return null

  const normalized = normalizeCity(fallback.city || fallback.name)
  return normalized && normalized.toLowerCase() !== 'india' ? normalized : null
}

const mapEmploymentType = (value) => {
  if (value === 'FULL_TIME') return 'Full-time'
  if (!value) return null

  return value
    .toLowerCase()
    .split('_')
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join('-')
}

const hasValidJobDetailPayload = (payload, expectedExtId) => {
  const posting = payload?.data?.oatsExternalJobPosting

  return posting
    && typeof posting.title === 'string'
    && posting.title.length > 0
    && typeof posting.extId === 'string'
    && posting.extId === expectedExtId
    && typeof posting.descriptionHtml === 'string'
    && Array.isArray(posting.locations)
}

export const toJobDetailUrl = (extId) => `${GEM_BOARD_URL}/${encodeURIComponent(extId)}`

export const toApplyUrl = (extId) => `${toJobDetailUrl(extId)}/application`

export const extractIndiaJobStubs = (payload) => {
  const postings = payload?.data?.oatsExternalJobPostings?.jobPostings
  if (!Array.isArray(postings)) return []

  return postings
    .map((posting) => {
      if (isTalentCommunityPosting(posting.title)) return null

      const indiaLocations = extractIndiaLocations(posting.locations)
      if (!indiaLocations.length) return null

      return {
        title: posting.title,
        extId: posting.extId,
        department: posting.job?.department?.name ?? null,
        indiaLocations,
      }
    })
    .filter(Boolean)
}

export const buildJobFromDetail = (stub, detailPayload) => {
  if (!hasValidJobDetailPayload(detailPayload, stub?.extId)) {
    throw new Error(`Hasura job detail payload no longer matches the verified Gem contract for ${stub?.extId ?? 'unknown job'}`)
  }

  const posting = detailPayload.data.oatsExternalJobPosting
  const indiaLocations = extractIndiaLocations(posting.locations)
  const location = dedupe(indiaLocations.map((item) => toLocationLabel(item))).join('; ')
  const city = getPrimaryCity(indiaLocations)
  const postingDate = Number.isFinite(posting.firstPublishedTsSec)
    ? new Date(posting.firstPublishedTsSec * 1000).toISOString()
    : null

  return {
    title: posting.title,
    company: COMPANY,
    department: posting.job?.department?.name ?? stub.department ?? null,
    location,
    city,
    country: 'India',
    jobId: posting.extId,
    requisitionId: posting.job?.requisitionId ?? null,
    sourceUrl: toJobDetailUrl(posting.extId),
    applyUrl: toApplyUrl(posting.extId),
    employmentType: mapEmploymentType(posting.job?.employmentType),
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate,
    closingDate: null,
    jobDescription: normalizeWhitespace(posting.descriptionHtml),
    remoteStatus:
      posting.job?.locationType === 'REMOTE' || indiaLocations.some((location) => location?.isRemote)
        ? 'Remote'
        : 'On-site',
  }
}

const buildListRequestBody = () => ({
  operationName: 'JobBoardList',
  query: LIST_QUERY,
  variables: {
    boardId: BOARD_ID,
  },
})

const buildDetailRequestBody = (extId) => ({
  operationName: 'ExternalJobPostingQuery',
  query: DETAIL_QUERY,
  variables: {
    boardId: BOARD_ID,
    extId,
  },
})

const decorateJob = (job, scrapedAt) => ({
  ...job,
  link: job.applyUrl,
  source: SOURCE,
  companyCareerPage: CAREERS_URL,
  companyDomain: PROVIDER_METADATA.companyDomain,
  atsPlatform: PROVIDER_METADATA.atsPlatform,
  scrapedAt,
})

const sourceContractError = message => Object.assign(Error('Hasura ' + message), { abortRetries: true })

const verifyConfiguredRedirect = async (fetchImpl, signal) => {
  const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(15000)])
  requestSignal.throwIfAborted()
  const response = await fetchImpl(CAREERS_URL, {
    method: 'GET', credentials: 'omit', redirect: 'manual', signal: requestSignal,
    headers: { Accept: 'text/html,application/xhtml+xml' },
  })
  try {
    requestSignal.throwIfAborted()
    if (isHttpAccessChallenge(response) || response.status >= 400) {
      const error = buildHttpError(response, CAREERS_URL)
      error.abortRetries = true
      throw error
    }
    if (response.status !== 301 || response.url !== CAREERS_URL || response.headers.get('location') !== REDIRECTED_CAREERS_URL) {
      throw sourceContractError('careers redirect no longer matches the reviewed first-party PromptQL handoff')
    }
  } finally {
    await disposeResponseBody(response, { bestEffort: true })
  }
}

const declaresCurrentGemBoard = html => {
  const document = readNativeDocument(html)
  return activeHead(html).titles.some(title => /\| PromptQL$/i.test(title))
    && document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical' && node.attrs.href === REDIRECTED_CAREERS_URL).length === 1
    && document.nodes(node => node.tag === 'a' && node.attrs.href === GEM_BOARD_URL)
      .some(node => /^(See open roles|View open positions)$/i.test(document.text(node)))
}

const declaresCurrentGemClient = html => {
  const document = readNativeDocument(html)
  return activeHead(html).titles.includes('PromptQL Careers')
    && document.nodes(node => node.tag === 'script' && node.attrs.type === 'module'
      && node.attrs.src === GEM_BOARD_BUNDLE_URL).length === 1
    && activeScripts(html).some(program => program.includes(GEM_BOARD_TRACKING_ID))
}

const verifiedBoardRows = payload => {
  if (payload?.errors?.length || !hasValidJobBoardListPayload(payload)) {
    throw sourceContractError('public job board list payload no longer matches the verified Gem contract')
  }
  const rows = payload.data.oatsExternalJobPostings.jobPostings
  if (new Set(rows.map(row => row.extId)).size !== rows.length) {
    throw sourceContractError('Gem roster repeats a posting identifier')
  }
  return rows
}

const rosterSignature = rows => JSON.stringify(rows.map(row => [
  row.extId, row.title, row.locations.map(location =>
    JSON.stringify([location?.id, location?.isoCountry, location?.name, location?.city, location?.isRemote])).sort(),
]).sort((left, right) => left[0].localeCompare(right[0])))

const currentIndiaJob = (stub, payload, scrapedAt) => {
  const posting = payload?.data?.oatsExternalJobPosting
  if (payload?.errors?.length || !hasValidJobDetailPayload(payload, stub.extId)
    || posting.title !== stub.title || posting.isApplicationFormHidden !== false || posting.isUnlistedExternally !== false
    || !Number.isFinite(posting.firstPublishedTsSec) || posting.firstPublishedTsSec <= 0
    || !extractIndiaLocations(posting.locations).some(location => location.id
      && stub.indiaLocations.some(listed => listed.id === location.id))) return null

  const job = decorateJob(buildJobFromDetail(stub, payload), scrapedAt)
  if (!hasSourceDescription(job)) return null
  return {
    ...job, sourceDetailComplete: true, sourceListingComplete: false,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

export const createHasuraScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({
    fetchPage, fetchGraphql, fetchImpl = globalThis.fetch, signal, requestIntervalMs, maxJobs,
  } = {}) {
    const client = createBoundedPublicCareerTransport({
      source: SOURCE, fetchImpl, signal, requestIntervalMs,
      allowedURL: (url, method) => method === 'GET' && [REDIRECTED_CAREERS_URL, GEM_BOARD_URL].includes(url)
        || method === 'POST' && url === GRAPHQL_URL,
    })
    const readPage = fetchPage ?? (async url => {
      if (url === CAREERS_URL) {
        await verifyConfiguredRedirect(fetchImpl, client.signal)
        url = REDIRECTED_CAREERS_URL
      }
      return { status: 200, url, html: await client.fetchText(url) }
    })
    const readGraphql = fetchGraphql ?? (body => client.fetchJson(GRAPHQL_URL, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }))
    try {
      const legacy = Boolean(fetchPage || fetchGraphql)
      const careers = await readPage(CAREERS_URL)
      if (!(legacy ? hasOfficialCareersSignal(careers) : declaresCurrentGemBoard(careers.html))) {
        throw sourceContractError('careers surface no longer declares the verified first-party PromptQL handoff')
      }
      const board = await readPage(GEM_BOARD_URL)
      if (!(legacy ? hasOfficialGemBoardSignal(board) : declaresCurrentGemClient(board.html))) {
        throw sourceContractError('Gem board shell no longer declares the reviewed public board client')
      }

      const opening = await readGraphql(buildListRequestBody())
      const openingRows = verifiedBoardRows(opening)
      const stubs = extractIndiaJobStubs(opening)
      const selected = !legacy && Number.isSafeInteger(maxJobs) && maxJobs >= 0 ? stubs.slice(0, maxJobs) : stubs
      const scrapedAt = now()
      const jobs = []
      for (const stub of selected) {
        const detail = await readGraphql(buildDetailRequestBody(stub.extId))
        const job = legacy ? decorateJob(buildJobFromDetail(stub, detail), scrapedAt) : currentIndiaJob(stub, detail, scrapedAt)
        if (job) jobs.push(job)
      }
      jobs.sort((left, right) => (Date.parse(right.postingDate) || 0) - (Date.parse(left.postingDate) || 0))
      if (legacy) return jobs

      const closingRows = verifiedBoardRows(await readGraphql(buildListRequestBody()))
      if (rosterSignature(openingRows) !== rosterSignature(closingRows)) {
        throw sourceContractError('Gem roster changed between the opening and closing collections')
      }
      attachInventoryEvidence(jobs, {
        status: jobs.length ? 'discovery-only' : 'coverage-gap', surface: GEM_BOARD_URL, firstParty: true,
        listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 5 + selected.length,
        reportedTotal: null, indiaFacetCount: null, verifiedAt: scrapedAt, reason: 'hasura-promptql-board-scoped',
      })
      return attachSourceObservationEvidence(jobs, {
        source: SOURCE, recordKind: 'mixed',
        observedRecordCount: openingRows.filter(posting => extractIndiaLocations(posting.locations).length > 0).length,
        observedVacancyCount: stubs.length, sourceScopeComplete: false,
      })
    } finally {
      client.close()
    }
  },
})

export const run = async (options = {}) => createHasuraScraper(options).run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE, { replaceExisting: false })
  }
}
