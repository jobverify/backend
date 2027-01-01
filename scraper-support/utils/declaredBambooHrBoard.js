import { countryName, postingDate } from '../native-sources/jobPostingData.js'
import { readLiteralModel } from '../native-sources/literalModel.js'
import { activeHead, extractActiveDescription, readNativeDocument } from './activeNativeHtml.js'
import { createCurrentDeclaredNativeRead, nativeContract } from './currentDeclaredNativeRead.js'
import { attachInventoryEvidence } from './inventoryEvidence.js'
import { attachSourceObservationEvidence } from './sourceObservationEvidence.js'

const EMBED_VERSION = '1.0.0'
const normalize = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

const hasListingEnvelope = listing => listing?.success === true && listing.version === EMBED_VERSION
  && listing.labels?.heading === 'Open Positions' && Array.isArray(listing.departments)
  && [listing, listing.meta ?? {}].every(value => !value.error && !value.errors
    && value.hasMore !== true && ['next', 'nextPage', 'nextCursor', 'cursor'].every(key => value[key] == null))

export const hasEmptyOpeningsSignal = listing => hasListingEnvelope(listing)
  && listing.departments.length === 0
  && listing.labels.blankStateTitle === 'We currently have no open positions.'

function parseInventory(listing, tenantOrigin, check) {
  check(hasListingEnvelope(listing), 'unfiltered native collection is invalid or incomplete')
  const ids = new Set()
  const departmentIds = new Set()
  const records = []
  for (const department of listing.departments) {
    check(Number.isSafeInteger(department?.id) && department.id > 0 && !departmentIds.has(department.id)
      && Boolean(normalize(department.label)) && Array.isArray(department.positions), 'native department identity changed')
    departmentIds.add(department.id)
    for (const row of department.positions) {
      check(Number.isSafeInteger(row?.id) && row.id > 0 && !ids.has(row.id) && Boolean(normalize(row.name))
        && row.url === tenantOrigin + '/careers/' + row.id && typeof row.location === 'string',
      'native posting identity is invalid or repeated')
      ids.add(row.id)
      records.push({
        id: row.id,
        title: normalize(row.name),
        url: row.url,
        location: normalize(row.location),
        departmentId: department.id,
        department: normalize(department.label),
      })
    }
  }
  check(records.length > 0 || hasEmptyOpeningsSignal(listing), 'native board does not affirm an empty collection')
  return records.sort((left, right) => left.id - right.id)
}

function readJob(row, html, result, { source, company, employerName }, check) {
  const { metas } = activeHead(html)
  const matchesMeta = (property, value) => {
    const matches = metas.filter(meta => meta.property === property)
    return matches.length === 1 && normalize(matches[0].content) === value
  }
  const detail = result?.jobOpening
  check(matchesMeta('og:site_name', employerName) && matchesMeta('og:url', row.url) && matchesMeta('og:title', row.title)
    && detail?.jobOpeningShareUrl === row.url && detail.jobOpeningStatus === 'Open'
    && normalize(detail.jobOpeningName) === row.title && String(detail.departmentId) === String(row.departmentId)
    && normalize(detail.departmentLabel) === row.department,
  'native role identity, department or open status changed for ' + row.id)
  const form = result.formFields
  const description = extractActiveDescription(detail.description)
  check(description && ['firstName', 'lastName', 'email'].every(name => typeof form?.[name]?.isRequired === 'boolean'),
    'role description or application fields unavailable for ' + row.id)

  const countryLabels = [detail.location?.addressCountry, detail.atsLocation?.country].filter(value => normalize(value))
  const countries = [...new Set(countryLabels.map(countryName))]
  if (countries.length !== 1 || !countries[0]) return null
  const [country] = countries
  const city = normalize(detail.location?.city || detail.atsLocation?.city) || null
  const state = normalize(detail.location?.state || detail.atsLocation?.state) || null
  const remote = /^remote$/i.test(row.location)
  const location = remote && !city && !state ? 'Remote (' + country + ')' : [city, state, country].filter(Boolean).join(', ')

  return {
    source,
    company,
    jobId: String(row.id),
    requisitionId: String(row.id),
    title: row.title,
    department: row.department,
    jobDescription: description,
    employmentType: normalize(detail.employmentStatusLabel) || null,
    experienceRequired: normalize(detail.minimumExperience) || null,
    postingDate: postingDate(detail.datePosted),
    country,
    city,
    state,
    location,
    remoteStatus: remote ? 'Remote' : /\(hybrid\)$/i.test(row.location) ? 'Hybrid' : null,
    sourceUrl: row.url,
    applyUrl: row.url,
    link: row.url,
    sourceScopeComplete: false,
    lifecycleCleanupAllowed: false,
  }
}

export function createDeclaredBambooHrBoard(profile) {
  const { source, company, tenant, careersURL, careersTitle, countryFilter, readDefaults } = profile
  const tenantOrigin = 'https://' + tenant + '.bamboohr.com'
  const clientURL = tenantOrigin + '/js/embed.js'
  const embedURL = tenantOrigin + '/jobs/embed2.php?version=' + EMBED_VERSION + '&format=json'
  const check = (condition, message) => nativeContract(condition, company + ' BambooHR: ' + message)

  const hasOfficialCareersSignal = html => {
    const { titles, metas } = activeHead(html)
    return titles.length === 1 && titles[0] === careersTitle
      && metas.some(meta => meta.property === 'og:url' && meta.content === careersURL)
  }

  const hasBambooHrHandoff = html => {
    const document = readNativeDocument(html)
    const mounts = document.nodes(node => node.attrs.id === 'BambooHR')
    const scripts = document.nodes(node => node.tag === 'script' && node.attrs.src === clientURL
      && !Object.hasOwn(node.attrs, 'nomodule')
      && /^(?:|module|(?:text|application)\/javascript)$/i.test(node.attrs.type || ''))
    const attrs = mounts[0]?.attrs
    return !document.nodes(node => node.tag === 'base').length
      && mounts.length === 1 && mounts[0].tag === 'div' && scripts.length === 1
      && attrs['data-domain'] === tenant + '.bamboohr.com' && attrs['data-version'] === EMBED_VERSION
      && (attrs['data-departmentid'] ?? '') === ''
  }

  const createScraper = ({ now: defaultNow = () => new Date() } = {}) => ({
    async run(options = {}) {
      const { now = defaultNow, fetchText } = options
      const allowed = new Set([careersURL, clientURL, embedURL])
      const { read, signal } = createCurrentDeclaredNativeRead(source, url => allowed.has(url), { ...readDefaults, ...options })
      let pagesFetched = 0
      const load = async url => {
        signal.throwIfAborted()
        check(allowed.has(url), 'undeclared public URL')
        const text = fetchText ? await fetchText(url, { signal }) : (await read(url)).originalText
        signal.throwIfAborted()
        pagesFetched++
        return text
      }
      const proveHandoff = async () => {
        const careers = await load(careersURL)
        check(hasOfficialCareersSignal(careers), 'official careers identity changed')
        check(hasBambooHrHandoff(careers), 'unfiltered BambooHR handoff changed')
        const client = await load(clientURL)
        check(/['"]\/jobs\/embed2\.php\?version=['"]\s*\+\s*encodeURIComponent\(version\)\s*\+\s*['"]&format=json['"]/.test(client),
          'employer-declared embed client no longer reads the native listing')
      }
      const loadJson = async url => {
        const model = readLiteralModel(await load(url))
        check(model.validJSON && model.value && typeof model.value === 'object' && !Array.isArray(model.value)
          && !model.value.error && !model.value.errors && model.value.success !== false, 'native JSON response is invalid')
        return model.value
      }
      const loadInventory = async () => parseInventory(await loadJson(embedURL), tenantOrigin, check)

      await proveHandoff()
      const opening = await loadInventory()
      const jobs = []
      let unresolved = 0
      const verifiedAt = new Date(now()).toISOString()
      for (const row of opening) {
        const detailUrl = row.url + '/detail'
        allowed.add(row.url)
        allowed.add(detailUrl)
        const html = await load(row.url)
        const { result } = await loadJson(detailUrl)
        const job = readJob(row, html, result, profile, check)
        if (!job) unresolved++
        else if (!countryFilter || job.country === countryFilter) jobs.push({ ...job, scrapedAt: verifiedAt })
      }
      await proveHandoff()
      const closing = await loadInventory()
      check(JSON.stringify(opening) === JSON.stringify(closing), 'unfiltered public roster changed during extraction')

      const listingComplete = unresolved === 0
      const status = opening.length === 0 ? 'verified-empty' : listingComplete ? 'complete-inventory' : 'discovery-only'
      attachSourceObservationEvidence(jobs, {
        source,
        recordKind: 'vacancy-rows',
        observedRecordCount: opening.length,
        observedVacancyCount: opening.length,
        sourceScopeComplete: false,
      })
      return attachInventoryEvidence(jobs, {
        status,
        surface: embedURL,
        firstParty: true,
        listingComplete,
        lifecycleCleanupAllowed: false,
        pagesFetched,
        reportedTotal: opening.length === 0 ? 0 : null,
        indiaFacetCount: countryFilter === 'India' && listingComplete ? jobs.length : null,
        verifiedAt,
        reason: source + (listingComplete ? '-bamboohr-unfiltered-public-board' : '-bamboohr-worksite-country-unresolved'),
      })
    },
  })

  return { embedURL, hasOfficialCareersSignal, hasBambooHrHandoff, createScraper }
}
