import { isDeepStrictEqual } from 'node:util'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { countryName, postingDate } from '../../scraper-support/native-sources/jobPostingData.js'
import { decodeNativeEntities, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const source = 'vervotech'
const company = 'Vervotech'
const origin = 'https://vervotech.com'
export const BOARD = `${origin}/careers/`
const contact = `${origin}/contact-us/`
const apiRoot = `${origin}/wp-json/`
const route = '/wp/v2/vmcj_job'
const api = `${origin}/wp-json${route}`
const pageSize = 100
const pageLimit = 5
const pageURL = page => `${api}?per_page=${pageSize}&page=${page}`
const clientPath = /^\/wp-content\/cache\/autoptimize\/js\/autoptimize_single_[a-f0-9]{32}\.js\?ver=\d+(?:\.\d+)*$/
const elements = node => node.children.filter(child => typeof child !== 'string')

function need(condition, message) {
  if (!condition) throw firstPartyFailure(source, message, {
    failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

function one(matches, label) {
  need(matches.length === 1, `Expected one ${label}.`)
  return matches[0]
}

function json(value) {
  try { return JSON.parse(value) } catch { need(false, 'The public WordPress endpoint returned invalid JSON.') }
}

function verifyPage(doc, url) {
  const canonical = one(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'public canonical URL')
  const publisher = one(doc.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:site_name'), 'publisher name')
  need(canonical.attrs.href === url && publisher.attrs.content === company, 'The Vervotech public publisher identity changed.')
}

function verifyContact(html) {
  const doc = readNativeDocument(html)
  verifyPage(doc, contact)
  need(doc.nodes(node => /^h[2-4]$/.test(node.tag) && /\bPune,\s*MH\s*[–-]\s*411014\b/.test(doc.text(node))).length,
    'The published Pune office address could not be verified.')
}

function allElements(node) {
  // The reviewed careers client opens the hidden application form and copies each card's hidden detail body.
  return [node, ...elements(node).flatMap(allElements)]
}

function readBoard(html) {
  const doc = readNativeDocument(html, { sourceRanges: true })
  verifyPage(doc, BOARD)
  const wrap = one(doc.nodes(node => doc.hasClass(node, 'vmcj-jobs-wrap')), 'public vacancies container')
  const root = one(doc.nodes(node => node.tag === 'root'), 'public document root')
  const modal = one(allElements(root).filter(node => node.attrs.id === 'vmcj-application-modal'), 'application modal')
  const form = one(allElements(modal).filter(node => node.tag === 'form' && node.attrs.id === 'vmcj-application-form'),
    'public application form')
  for (const field of ['job_id', 'job_title']) {
    const input = one(allElements(form).filter(node => node.tag === 'input' && node.attrs.name === field), `${field} form field`)
    need(input.attrs.type === 'hidden' && !input.attrs.value, 'The public application form is preassigned to a different role.')
  }
  need(allElements(form).some(node => node.tag === 'button' && node.attrs.type === 'submit'), 'The application submit control is absent.')
  const script = one(doc.nodes(node => node.tag === 'script' && node.attrs.id === 'vmcj-script-js'), 'public careers client')
  const program = script.attrs.src
  need(typeof program === 'string' && program.startsWith(origin) && clientPath.test(program.slice(origin.length)),
    'The careers client URL changed.')
  need(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'https://api.w.org/' && node.attrs.href === apiRoot).length === 1 &&
    doc.nodes(node => node.tag === 'a' && node.attrs.href === contact && doc.text(node) === 'Contact Us').length > 0,
  'The Vervotech careers page no longer declares the public API or contact page.')

  const cards = elements(wrap).map(card => {
    need(card.tag === 'article' && doc.hasClass(card, 'vmcj-job-card') && !card.inert, 'The vacancy container has an unqualified record.')
    const title = doc.text(one(doc.nodes(node => node.tag === 'h3' && doc.hasClass(node, 'vmcj-job-title'), card), 'vacancy title'))
    const apply = one(doc.nodes(node => node.tag === 'button' && doc.hasClass(node, 'vmcj-apply-btn'), card), 'role Apply button')
    const view = one(doc.nodes(node => node.tag === 'button' && doc.hasClass(node, 'vmcj-details-btn'), card), 'role details button')
    const nativeId = apply.attrs['data-job-id']
    need(title && /^[1-9]\d*$/.test(nativeId ?? '') && view.attrs['data-job-id'] === nativeId &&
      apply.attrs['data-job-title'] === title && doc.text(apply) === 'Apply Now' && doc.text(view) === 'View Details',
    'The role title, details and application controls do not identify the same vacancy.')
    const meta = one(doc.nodes(node => doc.hasClass(node, 'vmcj-job-meta'), card), 'public vacancy metadata')
    const fields = new Map()
    for (const field of elements(meta)) {
      const label = doc.text(one(doc.nodes(node => node.tag === 'strong', field), 'vacancy field label'))
      const text = doc.text(field)
      need(!fields.has(label) && text.startsWith(label), 'A public vacancy field is malformed or repeated.')
      fields.set(label, text.slice(label.length).trim())
    }
    const body = one(elements(card).filter(node => doc.hasClass(node, 'vmcj-job-full-content')), 'role details modal content')
    need(Object.hasOwn(body.attrs, 'hidden') && Number.isInteger(body.sourceCloseStart), 'The authored role-detail container changed.')
    return { id: nativeId, title, location: fields.get('Location:') || null, employmentType: fields.get('Type:') || null,
      experience: fields.get('Experience:') || null, description: extractActiveDescription(html.slice(body.sourceOpenEnd, body.sourceCloseStart)) }
  })
  need(new Set(cards.map(card => card.id)).size === cards.length, 'The public vacancy IDs are duplicated.')
  return { cards, program }
}

function readPost(row, now) {
  need(Number.isSafeInteger(row?.id) && row.id > 0 && row.type === 'vmcj_job' && row.status === 'publish' &&
    row.content?.protected === false && typeof row.title?.rendered === 'string' && typeof row.content.rendered === 'string',
  'A WordPress vacancy record has an unqualified identity or publication status.')
  need(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(row.date_gmt ?? ''), 'A WordPress vacancy lacks its publication time.')
  const rawTime = `${row.date_gmt}Z`, isoTime = postingDate(rawTime) && new Date(rawTime).toISOString()
  need(isoTime && isoTime.replace('.000Z', 'Z') === rawTime && Date.parse(isoTime) <= now,
    'A WordPress vacancy has an invalid or future publication time.')
  return { id: String(row.id), title: decodeNativeEntities(row.title.rendered).replace(/\s+/g, ' ').trim(),
    description: extractActiveDescription(row.content.rendered), postingDate: isoTime }
}

async function readPosts(reader, now) {
  const posts = []
  let expectedTotal, expectedPages
  for (let page = 1; page <= Math.max(expectedPages ?? 1, 1); page++) {
    const url = pageURL(page)
    reader.allow(url, 'json')
    const result = await reader.read(url)
    const totalHeader = result.headers['x-wp-total'], pagesHeader = result.headers['x-wp-totalpages']
    const total = Number(totalHeader), pages = Number(pagesHeader), rows = json(result.body)
    expectedTotal ??= total
    expectedPages ??= pages
    need(/^\d+$/.test(totalHeader ?? '') && /^\d+$/.test(pagesHeader ?? '') && Number.isSafeInteger(total) &&
      total === expectedTotal && pages === expectedPages && pages === Math.ceil(total / pageSize) && pages <= pageLimit &&
      Array.isArray(rows) && rows.length === Math.min(pageSize, total - (page - 1) * pageSize),
    'The public WordPress vacancy count or pagination did not reconcile.')
    posts.push(...rows.map(row => readPost(row, now)))
  }
  need(posts.length === expectedTotal && new Set(posts.map(row => row.id)).size === expectedTotal,
    'The public WordPress vacancy IDs or total did not reconcile.')
  return posts
}

function admit(url, kind) {
  if (kind === 'javascript') return url.startsWith(origin) && clientPath.test(url.slice(origin.length))
  const page = Number(new URL(url).searchParams.get('page'))
  return kind === 'json' && Number.isSafeInteger(page) && page >= 1 && page <= pageLimit && url === pageURL(page)
}

function worksite(location) {
  if (!location) return null
  const parts = location.split(',').map(part => part.trim())
  if (parts.length === 1 && parts[0] === 'Pune') return { country: 'India', city: 'Pune', location: 'Pune, India' }
  const country = countryName(parts.at(-1))
  return country ? { country, city: parts.length > 1 ? parts[0] : null, location } : null
}

export async function runVervotechCareers(options = {}) {
  const maxJobs = options.maxJobs ?? Infinity
  const now = +new Date(typeof options.now === 'function' ? options.now() : options.now ?? Date.now())
  need(Number.isFinite(now) && (maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0),
    'The observation time or result limit is invalid.')
  const reader = createCurrentNativeReader(options, { source, learnedURL: admit, requestLimit: 16,
    admitted: [[BOARD, 'html'], [contact, 'html'], [apiRoot, 'json']] })
  try {
    const opening = readBoard((await reader.read(BOARD)).body)
    verifyContact((await reader.read(contact)).body)
    reader.allow(opening.program, 'javascript')
    const client = (await reader.read(opening.program)).body
    need(['detailsBody.innerHTML=fullContent.innerHTML', 'openApplication(this.dataset.jobId,this.dataset.jobTitle)',
      'jobIdInput.value=jobId', 'jobTitleInput.value=jobTitle'].every(declaration => client.includes(declaration)),
    'The public client no longer binds the vacancy detail and application controls.')
    const index = json((await reader.read(apiRoot)).body)
    need(index?.routes?.[route]?._links?.self?.some(link => link.href === api) &&
      index.routes[route].endpoints?.some(endpoint => endpoint.methods?.includes('GET') && endpoint.args?.per_page && endpoint.args?.page),
    'The public WordPress API no longer declares this vacancy collection.')

    const posts = await readPosts(reader, now)
    const closing = readBoard((await reader.read(BOARD)).body)
    need(isDeepStrictEqual(opening, closing) && isDeepStrictEqual(posts, await readPosts(reader, now)),
      'The Vervotech vacancy cards or native posts changed during collection.')
    const byId = new Map(posts.map(post => [post.id, post]))
    need(opening.cards.length === posts.length && opening.cards.every(card => byId.get(card.id)?.title === card.title),
      'The careers board and WordPress publication identities do not reconcile.')

    const completeJobs = [], partialJobs = [], holds = []
    const observedAt = new Date(now).toISOString()
    for (const card of opening.cards) {
      const post = byId.get(card.id), site = worksite(card.location)
      if (site && site.country !== 'India') continue
      const descriptionsMatch = card.description === post.description
      const detailComplete = Boolean(card.description) && descriptionsMatch
      if (!site || !detailComplete) {
        const reasons = []
        if (!site) reasons.push('worksite-unverified')
        if (!detailComplete) reasons.push('missing-or-unmatched-role-description')
        holds.push({ id: card.id, title: card.title, nativeLocation: card.location, reasons })
      }
      if (!site || !descriptionsMatch) continue
      const job = { source, company, companyDomain: 'vervotech.com', companyCareerPage: BOARD, atsPlatform: 'wordpress',
        title: card.title, jobId: card.id, requisitionId: null, ...site, locations: [site.location],
        employmentType: card.employmentType, experienceRequired: card.experience, nativeWorksite: card.location,
        sourceUrl: BOARD, link: BOARD, applyUrl: BOARD, applicationUrlIsGeneric: true,
        jobDescription: card.description || null, sourceDescription: card.description || null,
        postingDate: post.postingDate, closingDate: null, sourceDetailComplete: detailComplete,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt: observedAt }
      if (detailComplete) {
        completeJobs.push(job)
      } else {
        partialJobs.push({ ...job, sourceDetailFailureKind: 'missing-description', preserveExistingSourceContent: true })
      }
    }
    const eligible = [...completeJobs, ...partialJobs]
    const jobs = eligible.slice(0, maxJobs), complete = !holds.length && jobs.length === eligible.length
    for (const job of jobs) job.sourceListingComplete = complete
    const scope = { source, recordKind: 'vacancy-rows', observedRecordCount: posts.length, observedVacancyCount: posts.length,
      sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
    attachSourceObservationEvidence(jobs, scope)
    const reads = reader.stats().requests
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...scope, holds, reads, verifiedIndiaCount: completeJobs.length,
      verifiedPartialIndiaCount: partialJobs.length,
      lifecycleCleanupAllowed: false } })
    reader.check()
    return attachInventoryEvidence(jobs, {
      status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap', surface: BOARD,
      firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: reads,
      reportedTotal: complete && (jobs.length || !posts.length) ? posts.length : null, indiaFacetCount: complete ? jobs.length : null,
      verifiedAt: observedAt, reason: complete ? 'The careers cards and public WordPress posts reconciled.'
        : 'The careers board contains unresolved or capped vacancy records.',
    })
  } finally {
    reader.close()
  }
}
