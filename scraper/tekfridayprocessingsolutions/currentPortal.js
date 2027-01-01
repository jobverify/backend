import { isDeepStrictEqual } from 'node:util'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { createZohoNativeInventoryScraper } from '../../scraper-support/utils/zohoNativeInventory.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const source = 'tekfridayprocessingsolutions'
const company = 'TekFriday Processing Solutions'
const origin = 'https://tekfriday.zohorecruit.in'
export const PORTAL = `${origin}/jobs/Careers`
const api = `${origin}/recruit/v2/public/Job_Openings`
const query = '?source=CareerSite&pagename=Careers'
const rosterURL = `${api}${query}`
const detailURL = id => `${api}/${id}${query}`

function need(condition, message) {
  if (!condition) throw firstPartyFailure(source, message, {
    failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

function isRoleDetail(url, kind) {
  if (kind !== 'json' || !url.startsWith(`${api}/`) || !url.endsWith(query)) return false
  return /^\d{12,30}$/.test(url.slice(api.length + 1, -query.length))
}

function orderedRoster(payload) {
  if (!Array.isArray(payload?.data) || payload.data.some(row => typeof row?.id !== 'string')) return payload
  return { ...payload, data: [...payload.data].sort((left, right) => left.id.localeCompare(right.id)) }
}

export async function runCurrentPortal(options = {}) {
  const now = new Date(typeof options.now === 'function' ? options.now() : options.now ?? Date.now()).toISOString()
  const controller = new AbortController()
  const signal = options.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal
  const reader = createCurrentNativeReader({ ...options, signal }, { source, requestLimit: 140,
    admitted: [[PORTAL, 'html'], [rosterURL, 'json']], learnedURL: isRoleDetail })
  const openedDetails = new Map()
  let openingRoster
  try {
    const transport = {
      async fetchPage(url) {
        const page = await reader.read(url)
        return { status: page.status, url: page.url, html: page.body }
      },
      async fetchJson(url) {
        let result
        try {
          if (isRoleDetail(url, 'json')) reader.allow(url, 'json')
          result = JSON.parse((await reader.read(url)).body)
        } catch (error) {
          if (error.failureKind === 'blocked_or_access_denied') controller.abort(error)
          throw error
        }
        if (url === rosterURL) {
          const roster = orderedRoster(result)
          if (openingRoster) need(isDeepStrictEqual(roster, openingRoster), 'The published Zoho roster changed during collection.')
          else openingRoster = roster
        } else {
          const opened = openedDetails.get(url)
          if (opened) need(isDeepStrictEqual(result, opened), 'The full native role changed during the closing read.')
          else openedDetails.set(url, result)
        }
        return result
      },
    }

    // The company previously advertised this exact Zoho site. The active hosted tenant
    // supplies its own account ID, page ID, employer name and reciprocal company domain.
    const jobs = await createZohoNativeInventoryScraper({ source, company, nativeCompany: company,
      companyDomain: 'tekfriday.com', boardUrl: PORTAL, officialBinding: 'zoho-reviewed-tenant',
      orgId: '153081000000306516', pageId: '153081000000306666', allowDetailOnlyState: true,
    }).run({ ...options, ...transport, signal, now: () => now, detailConcurrency: 1 })

    const evidence = readInventoryEvidence(jobs)
    for (const job of jobs) {
      await transport.fetchJson(detailURL(job.jobId))
      Object.assign(job, { sourceDetailComplete: true, sourceListingComplete: evidence.listingComplete,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false })
    }
    await transport.fetchJson(rosterURL)
    reader.check()

    const records = openingRoster.data, active = records.filter(record => record.Publish && !record.Is_Locked)
    const scope = { source, recordKind: active.length === records.length ? 'vacancy-rows' : 'mixed',
      observedRecordCount: records.length, observedVacancyCount: active.length,
      sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null }
    attachSourceObservationEvidence(jobs, scope)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...scope,
      inactiveCount: records.length - active.length, verifiedIndiaCount: evidence.indiaFacetCount,
      reads: reader.stats().requests, lifecycleCleanupAllowed: false } })
    return attachInventoryEvidence(jobs, { ...evidence,
      status: evidence.listingComplete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
      surface: PORTAL, lifecycleCleanupAllowed: false, pagesFetched: reader.stats().requests,
      reportedTotal: evidence.listingComplete && !jobs.length ? null : evidence.reportedTotal,
      verifiedAt: now, reason: evidence.listingComplete ? 'The reviewed Zoho tenant, public roster and full public India role details reconciled.'
        : evidence.reason,
    })
  } finally {
    reader.close()
  }
}
