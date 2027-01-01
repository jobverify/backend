import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

import { postingDate } from '../../scraper-support/native-sources/jobPostingData.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createCurrentDeclaredNativeRead, nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const TENANT = 'prisma-careers'
const EMPLOYER = 'Prisma Data, Inc.'
const BOARD_URL = 'https://ats.rippling.com/prisma-careers/jobs'
const UUID = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i
const normalize = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const check = (condition, message) => nativeContract(condition, 'Prisma: ' + message)

export const SOURCE = 'prisma'
export const COMPANY = 'Prisma'
export const VERIFIED_ON = '2026-12-30'
export const OFFICIAL_SITE_URL = 'https://www.prisma.io/'
export const CAREERS_PAGE_URL = 'https://www.prisma.io/company/careers'
export const RIPPLING_JOBS_URL = 'https://api.rippling.com/platform/api/ats/v1/board/prisma-careers/jobs'

export const hasOfficialCareersPageSignal = html => {
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const roles = document.nodes(node => node.tag === 'section' && node.attrs.id === 'open-positions')
  return activeHead(html).titles.includes('Careers | Prisma')
    && document.nodes(node => node.tag === 'h1' && document.text(node) === 'Join Prisma').length === 1
    && canonical.length === 1 && canonical[0].attrs.href === CAREERS_PAGE_URL
    && roles.length === 1
    && document.nodes(node => node.tag === 'h2' && document.text(node) === 'Open roles', roles[0]).length === 1
}

function getOpenRolesClient(html) {
  const document = readNativeDocument(html)
  const scripts = document.nodes(node => node.tag === 'script')
  const segments = scripts.filter(node => !node.attrs.src).flatMap(node => {
    const match = /^self\.__next_f\.push\((\[.+\])\);?$/s.exec(node.raw.trim())
    if (!match) return []
    const [kind, payload] = JSON.parse(match[1])
    return kind === 1 && typeof payload === 'string' ? [payload] : []
  })
  const imports = segments.join('\n').split('\n').map(line =>
    /^([a-f\d]+):I(\[.*,"OpenRoles"\])$/.exec(line)).filter(Boolean)
  check(!document.nodes(node => node.tag === 'base').length && imports.length === 1,
    'current careers page has no unique OpenRoles module')
  const [, reference, declaration] = imports[0]
  const [moduleId, assets] = JSON.parse(declaration)
  const asset = Array.isArray(assets) && assets.at(-1)
  check(Number.isSafeInteger(moduleId) && segments.some(segment => segment.includes('"$L' + reference + '"'))
    && typeof asset === 'string' && /^\/site-static\/_next\/static\/immutable\/chunks\/[a-z\d_-]+\.js$/i.test(asset)
    && scripts.filter(node => node.attrs.src === asset && !Object.hasOwn(node.attrs, 'nomodule')).length === 1,
  'current OpenRoles client is not declared by the careers page')
  return { moduleId, url: new URL(asset, OFFICIAL_SITE_URL).href }
}

export const hasOfficialRipplingJobsSignal = records => Array.isArray(records) && records.every(record =>
  typeof record?.uuid === 'string' && UUID.test(record.uuid) && Boolean(normalize(record.name))
  && record.url === BOARD_URL + '/' + record.uuid
  && Boolean(normalize(record.workLocation?.label)) && Boolean(normalize(record.department?.label)))

const isGeneralApplication = title => /^general applications?(?:\s*[:–—-]|$)/i.test(title)
function worksiteCountry(label) {
  if (/[/;|]|\b(?:worldwide|anywhere|global|APAC|EMEA)\b/i.test(label)) return null
  const country = nativeLocationCountryName(label)
    || nativeLocationCountryName(/^[^()]+\s+\(([^(),]+)\)$/.exec(label)?.[1])
  const earlierCountries = label.split(',').slice(0, -1).map(part => part.trim())
    .filter(part => part.length > 2).map(nativeLocationCountryName).filter(Boolean)
  return earlierCountries.every(name => name === country) ? country : null
}

function groupRecords(records) {
  check(hasOfficialRipplingJobsSignal(records), 'Rippling board no longer matches the verified public jobs surface')
  const groups = new Map()
  for (const record of records) {
    const title = normalize(record.name)
    const department = normalize(record.department.label)
    const group = groups.get(record.uuid) ?? { id: record.uuid, title, department, url: record.url, locations: new Set() }
    check(group.title === title && group.department === department, 'conflicting copies of one public role')
    group.locations.add(normalize(record.workLocation.label))
    groups.set(record.uuid, group)
  }
  return [...groups.values()].map(group => ({
    ...group,
    locations: [...group.locations].sort(),
  })).sort((left, right) => left.id.localeCompare(right.id))
}

function readRole(html, row, now) {
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const scripts = document.nodes(node => node.tag === 'script' && node.attrs.id === '__NEXT_DATA__'
    && node.attrs.type === 'application/json' && !node.attrs.src)
  check(canonical.length === 1 && canonical[0].attrs.href === row.url && scripts.length === 1,
    'role canonical or native detail model changed for ' + row.id)
  const { value: model, validJSON } = readLiteralModel(scripts[0].raw)
  const api = model?.props?.pageProps?.apiData
  const post = api?.jobPost
  const ownBoard = board => board?.slug === TENANT && board.companyName === EMPLOYER
    && board.boardURL === BOARD_URL && board.boardType === 'RIPPLING' && board.isTest === false
  check(validJSON && model?.page === '/[jobBoardSlug]/jobs/[jobId]' && model.query?.jobBoardSlug === TENANT
    && model.query.jobId === row.id && ownBoard(api?.jobBoard) && ownBoard(post?.board)
    && post.uuid === row.id && post.url === row.url && normalize(post.name) === row.title && post.companyName === EMPLOYER
    && post.unlistedFromSearch === false && !post.isClosed && !post.isArchived && !post.isInternal && !post.isConfidential
    && [post.department?.name, post.department?.base_department].some(label => normalize(label) === row.department),
  'native role identity, employer or open status changed for ' + row.id)
  check(Array.isArray(post.workLocations) && post.workLocations.length > 0, 'native role worksites unavailable')
  const locations = post.workLocations.map(normalize)
  check(locations.every(Boolean)
    && row.locations.every(location => locations.includes(location)), 'native role worksite conflicts with the listing')
  const worksites = [...new Set(locations)].sort().map(label => ({ label, country: worksiteCountry(label) }))
  const india = worksites.filter(worksite => worksite.country === 'India').map(worksite => worksite.label)
  if (!india.length) return { worksites, job: null }

  const roleDescription = extractActiveDescription(post.description?.role)
  const companyDescription = extractActiveDescription(post.description?.company)
  const description = [companyDescription, roleDescription].filter(Boolean).join('\n')
  const previews = document.nodes(node => document.hasClass(node, 'ATS_htmlPreview'))
  const apply = document.nodes(node => node.tag === 'button' && node.attrs['data-testid'] === 'Apply now'
    && node.attrs['data-disabled'] === 'false' && !Object.hasOwn(node.attrs, 'disabled') && node.attrs['aria-disabled'] !== 'true')
  check(roleDescription && roleDescription !== companyDescription && previews.length === 1
    && normalize(document.text(previews[0])) === normalize(description) && apply.length > 0
    && Array.isArray(post.activeJobApplication?.basicQuestions) && post.activeJobApplication.basicQuestions.length > 0,
  'active application or substantive role description unavailable for ' + row.id)

  const closes = post.validThrough ?? post.closingDate
  const closingDate = postingDate(closes)
  check(closes == null || closingDate && Date.parse(closingDate) >= Date.parse(now.slice(0, 10)),
    'native role closing date is expired or invalid for ' + row.id)
  const parts = india.length === 1 ? india[0].split(',').map(normalize) : []
  const city = parts.length > 1 && !/^remote$/i.test(parts[0]) ? parts[0] : null
  const job = {
    title: row.title,
    company: COMPANY,
    location: india.join(' / '),
    city,
    state: parts.length === 3 ? parts[1] : null,
    country: 'India',
    jobId: row.id,
    requisitionId: row.id,
    sourceUrl: row.url,
    applyUrl: row.url,
    department: row.department,
    employmentType: normalize(post.employmentType?.label || post.employmentType?.id) || null,
    postingDate: postingDate(post.datePosted),
    closingDate,
    jobDescription: description,
    source: SOURCE,
    link: row.url,
    scrapedAt: now,
    sourceDetailComplete: true,
    sourceScopeComplete: false,
    lifecycleCleanupAllowed: false,
  }
  return { worksites, job }
}

export const createPrismaScraper = () => ({
  async run(options = {}) {
    const { now = () => new Date(), fetchText, fetchJson } = options
    const allowed = new Set([CAREERS_PAGE_URL, RIPPLING_JOBS_URL])
    const { read, signal } = createCurrentDeclaredNativeRead(SOURCE, url => allowed.has(url), options)
    let pagesFetched = 0
    const load = async (url, customRead) => {
      signal.throwIfAborted()
      check(allowed.has(url), 'undeclared public URL')
      const value = customRead ? await customRead(url, { signal }) : (await read(url)).originalText
      signal.throwIfAborted()
      pagesFetched++
      return value
    }
    const proveClient = async () => {
      const html = await load(CAREERS_PAGE_URL, fetchText)
      check(hasOfficialCareersPageSignal(html), 'careers page no longer matches the verified first-party surface')
      const client = getOpenRolesClient(html)
      allowed.add(client.url)
      const source = await load(client.url, fetchText)
      const module = new RegExp('(?:^|,)' + client.moduleId + ',\\w+=>\\{.{0,600}?\\["OpenRoles",0,function\\(\\)\\{.{0,600}?\\bfetch\\(\\s*"([^"]+)"', 's')
      check(module.exec(source)?.[1] === RIPPLING_JOBS_URL, 'OpenRoles client no longer fetches the verified Rippling feed')
      return client.url
    }
    const loadRecords = async () => {
      if (fetchJson) return groupRecords(await load(RIPPLING_JOBS_URL, fetchJson))
      const model = readLiteralModel(await load(RIPPLING_JOBS_URL, fetchText))
      check(model.validJSON, 'Rippling feed is not valid JSON')
      return groupRecords(model.value)
    }

    const openingClient = await proveClient()
    const opening = await loadRecords()
    const vacancies = opening.filter(row => !isGeneralApplication(row.title))
    const observedAt = new Date(now()).toISOString()
    const roles = new Map()
    for (const row of vacancies) {
      allowed.add(row.url)
      roles.set(row.id, readRole(await load(row.url, fetchText), row, observedAt))
    }
    check(await proveClient() === openingClient, 'OpenRoles client changed during extraction')
    const closing = await loadRecords()
    check(isDeepStrictEqual(opening, closing), 'Rippling public roster changed during extraction')
    for (const row of vacancies) {
      const closingRole = readRole(await load(row.url, fetchText), row, observedAt)
      check(isDeepStrictEqual(roles.get(row.id), closingRole), 'native role content or worksite changed for ' + row.id)
    }

    const observations = [...roles.values()]
    const listingComplete = observations.every(role => role.worksites.every(worksite => worksite.country))
    const jobs = observations.filter(role => role.job).map(({ job }) => ({ ...job, sourceListingComplete: listingComplete }))

    attachSourceObservationEvidence(jobs, {
      source: SOURCE,
      recordKind: opening.length === vacancies.length ? 'vacancy-rows' : 'mixed',
      observedRecordCount: opening.length,
      observedVacancyCount: vacancies.length,
      sourceScopeComplete: false,
    })
    return attachInventoryEvidence(jobs, {
      status: listingComplete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
      surface: RIPPLING_JOBS_URL,
      firstParty: true,
      listingComplete,
      lifecycleCleanupAllowed: false,
      pagesFetched,
      reportedTotal: listingComplete && vacancies.length === 0 ? 0 : null,
      indiaFacetCount: listingComplete ? jobs.length : null,
      verifiedAt: listingComplete ? new Date(now()).toISOString() : null,
      reason: listingComplete ? 'prisma-reconciled-public-rippling-india-roster' : 'prisma-native-worksite-country-unresolved',
    })
  },
})

export const run = async (options = {}) => createPrismaScraper().run(options)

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
