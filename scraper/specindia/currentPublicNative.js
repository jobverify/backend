import { isDeepStrictEqual } from 'node:util'

import { createFirstPartyDocumentReader } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

import { SPEC_PUBLIC_CAREERS, SPEC_PUBLIC_HOME, SPEC_PUBLIC_OPENINGS, readSpecOpeningPage, singleSpec,
  specFailure, verifySpec, verifySpecCareers, verifySpecHomepage } from './currentPublicPublisher.js'

const source = 'specindia'
const ownerPath = [3, 'children', 1, 3, 'children', 1]
const assetIds = ['f', '10', '11', '12', '22', '23']
const carrierProfiles = [
  { owner: '4b', imported: '50', name: '4f' },
  { owner: '37', imported: '4f', name: '4e' },
]
const retainedIds = new Set([...assetIds, ...carrierProfiles.flatMap(profile => Object.values(profile))])
const reviewedAssets = ['/_next/static/chunks/2t3np3c1ice2k.js', '/_next/static/chunks/0jwksjko160xg.js',
  '/_next/static/chunks/1nl6lczwmrhkk.js', '/_next/static/chunks/33n4u_xjgmoco.js',
  '/_next/static/chunks/08wkrp8-pyen3.js', '/_next/static/chunks/14zg_gsiwn9-k.js']
const challengeTitle = /<title\b[^>]*>\s*(?:Access denied|Attention required|Just a moment|Forbidden|Vercel Security Checkpoint|Verify you are human)/i
const string = value => typeof value === 'string' && Boolean(value.trim())
const validSlug = slug => typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
function literal(raw, label) {
  try { return JSON.parse(raw) }
  catch { throw specFailure(`Invalid literal SPEC ${label}`) }
}

function recruitmentRecords({ document, body }) {
  const pushes = document.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type && !Object.hasOwn(node.attrs, 'nomodule')
    && body.children.includes(node) && /^self\.__next_f\.push\(/.test(node.raw ?? ''))
  verifySpec(pushes.length > 0 && pushes.length <= 32, 'The SPEC public job data frames changed')
  const fragments = pushes.map(node => {
    const match = /^self\.__next_f\.push\((\[1,"(?:[^"\\]|\\.)*"\])\);?$/.exec(node.raw)
    verifySpec(match && node.sourceNamespace === 'html', 'A SPEC public job data frame is nonliteral')
    return literal(match[1], 'data frame')[1]
  })
  const bytes = Buffer.from(fragments.join(''))
  const data = new Map()
  const decode = value => new TextDecoder('utf-8', { fatal: true }).decode(value)
  let cursor = 0
  while (cursor < bytes.length) {
    const separator = bytes.indexOf(58, cursor)
    verifySpec(separator >= cursor && separator - cursor <= 8, 'Invalid SPEC data record header')
    const id = decode(bytes.subarray(cursor, separator))
    verifySpec(/^[0-9a-f]*$/i.test(id), 'Invalid SPEC data record identity')
    let start = separator + 1
    let end
    if (bytes[start] === 84) {
      const comma = bytes.indexOf(44, start + 1)
      verifySpec(comma > start + 1 && comma - start <= 8, 'Invalid SPEC literal data length')
      const length = decode(bytes.subarray(start + 1, comma))
      verifySpec(/^[0-9a-f]+$/i.test(length), 'Invalid SPEC literal data size')
      start = comma + 1
      end = start + Number.parseInt(length, 16)
      verifySpec(end <= bytes.length, 'Truncated SPEC literal text data')
      cursor = end
    } else {
      end = bytes.indexOf(10, start)
      if (end < 0) end = bytes.length
      cursor = end + 1
    }
    if (retainedIds.has(id)) {
      const matches = data.get(id) ?? []
      matches.push(decode(bytes.subarray(start, end)))
      data.set(id, matches)
    }
  }
  return data
}

function criterionText(node) {
  if (node?.type === 'text' && typeof node.text === 'string') return node.text
  verifySpec(['heading', 'paragraph', 'list', 'list-item'].includes(node?.type) && Array.isArray(node.children),
    'A SPEC public role criterion changed format')
  return node.children.map(criterionText).join(node.type === 'list' ? '\n' : '')
}

export function specPublishedOpenings(html) {
  const board = readSpecOpeningPage(html)
  const records = recruitmentRecords(board)
  const record = id => singleSpec(records.get(id) ?? [], `SPEC recruiting record ${id}`)
  // The two observed React delivery layouts use different symbols for the same component.
  const profile = singleSpec(carrierProfiles.filter(candidate => records.get(candidate.imported)?.some(raw => raw.startsWith('I[50160,'))),
    'reviewed SPEC opening component')
  const owner = ownerPath.reduce((value, key) => value?.[key], literal(record(profile.owner), 'role owner'))
  verifySpec(Array.isArray(owner) && owner.length === 4 && owner[0] === '$' && owner[1] === `$L${profile.imported}`,
    'The SPEC opening cards lost their current native component binding')
  const carrier = record(profile.imported)
  verifySpec(carrier.startsWith('I['), 'The SPEC openings client declaration changed')
  const module = literal(carrier.slice(1), 'openings import')
  verifySpec(Array.isArray(module) && module.length === 3 && module[0] === 50160 && module[2] === `$${profile.name}`
    && literal(record(profile.name), 'openings component name') === 'JobOpeningsExplorer'
    && isDeepStrictEqual(module[1], assetIds.map(id => `$${id}`))
    && isDeepStrictEqual(assetIds.map(id => literal(record(id), 'openings asset reference')), reviewedAssets),
  'The SPEC openings loader or bindings changed')
  for (const asset of reviewedAssets) singleSpec(board.document.nodes(node => node.tag === 'script' && node.attrs.src === asset
    && !Object.hasOwn(node.attrs, 'nomodule') && /^(?:|module|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type ?? '')),
  'active SPEC board asset declaration')

  const props = owner[3]
  verifySpec(props?.active === 'all-departments' && Array.isArray(props.jobs) && Array.isArray(props.departments)
    && props.jobs.length > 0 && props.jobs.length === board.cards.length, 'The current SPEC native roster is incomplete or filtered')
  const departments = props.departments.map(record => {
    verifySpec(string(record?.title) && validSlug(record.slug), 'A SPEC department lost its title or current published slug')
    return { name: record.title, slug: record.slug }
  })
  const jobs = props.jobs.map((record, index) => {
    verifySpec(record && Number.isSafeInteger(record.id) && record.id > 0 && /^[a-z0-9]{24}$/.test(record.documentId ?? '')
      && validSlug(record.slug) && record.title === board.cards[index].title && record.jobLocation === board.cards[index].location
      && record.jobLocation === 'Ahmedabad, India' && string(record.experience) && string(record.jobType)
      && Number.isSafeInteger(record.openings) && record.openings > 0 && Array.isArray(record.category) && record.category.length > 0
      && record.category.every(category => departments.some(department => department.name === category?.title))
      && Array.isArray(record.skills) && record.skills.every(skill => string(skill?.title)) && Array.isArray(record.responsibilities),
    'The rendered SPEC card and its owned native identity, workplace or criteria differ')
    const criteria = record.responsibilities.map(criterionText).join('\n').trim()
    verifySpec(criteria.length >= 150, 'Full authored SPEC role criteria are unavailable')
    return { contentId: record.id, documentId: record.documentId, slug: record.slug, title: record.title,
      location: record.jobLocation, country: 'India', department: record.category.map(category => category.title),
      experience: record.experience, jobType: record.jobType, openings: record.openings, skills: record.skills.map(skill => skill.title),
      criteria, responsibilities: structuredClone(record.responsibilities) }
  })
  verifySpec(new Set(jobs.map(job => job.contentId)).size === jobs.length && new Set(jobs.map(job => job.documentId)).size === jobs.length
    && new Set(jobs.map(job => job.slug)).size === jobs.length, 'The current SPEC roster has duplicate CMS identities')
  return { departments, jobs }
}

export function createCurrentPublicSpecScraper({ maxJobs: factoryCap = Infinity, now: factoryNow } = {}) {
  return { async run(options = {}) {
    options.signal?.throwIfAborted()
    const cap = options.maxJobs === undefined ? factoryCap ?? Infinity : options.maxJobs ?? Infinity
    if (!(cap === Infinity || Number.isSafeInteger(cap) && cap >= 0)) throw new RangeError('SPEC invalid result cap')
    if (options.maxPages != null && options.maxPages !== Infinity) throw new RangeError('SPEC finite source-page truncation is unsupported')
    const now = options.now ?? factoryNow ?? (() => new Date().toISOString())
    const finish = pagesFetched => attachInventoryEvidence([], { status: 'coverage-gap', surface: SPEC_PUBLIC_OPENINGS,
      firstParty: pagesFetched > 0, listingComplete: false, pagesFetched, reportedTotal: null, indiaFacetCount: null,
      verifiedAt: pagesFetched ? now() : null, lifecycleCleanupAllowed: false,
      reason: 'current-owned-SPEC-board-without-qualified-individual-publication-and-application-routes' })
    if (cap === 0) return finish(0)
    const original = options.fetchResponse ?? options.fetchPage
    if (options.fetchText && !original && !options.fetchImpl) throw specFailure('The SPEC board requires original response metadata')
    const fetchPage = original && !options.fetchImpl ? async (url, init) => {
      const packet = await original(url, init)
      const finalUrl = packet?.finalURL ?? packet?.finalUrl ?? packet?.url
      verifySpec(packet?.status != null && finalUrl === url, 'SPEC original response status or URL is unavailable')
      const body = packet.html ?? (typeof packet.body === 'string' ? packet.body : undefined)
        ?? (packet.bytes ? new TextDecoder('utf-8', { fatal: true }).decode(packet.bytes) : undefined)
        ?? (typeof packet.bodyBase64 === 'string' ? new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64')) : undefined)
      return { status: packet.status, headers: packet.headers, finalUrl, body }
    } : undefined
    const reader = createFirstPartyDocumentReader({ ...options, fetchPage }, { source,
      urls: [SPEC_PUBLIC_HOME, SPEC_PUBLIC_CAREERS, SPEC_PUBLIC_OPENINGS] })
    const read = async url => {
      const page = await reader.read(url)
      if (['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated'].some(header => /challenge|block/i.test(page.headers[header] ?? ''))
        || challengeTitle.test(page.body)) throw specFailure('The SPEC publisher returned a terminal access challenge', {
        failureKind: 'blocked_or_access_denied', status: page.status,
      })
      return page.body
    }
    const snapshot = async () => {
      const career = verifySpecHomepage(await read(SPEC_PUBLIC_HOME))
      const openings = verifySpecCareers(await read(career))
      return specPublishedOpenings(await read(openings))
    }
    try {
      const opening = await snapshot(), closing = await snapshot()
      verifySpec(isDeepStrictEqual(opening, closing), 'The closing SPEC native position roster or full criteria changed')
      const receipts = reader.stats().receipts
      const rows = finish(receipts.length)
      const audit = { source, observedListingRows: opening.jobs.length, roleDetailControl: 'on-page-drawer',
        sourceScopeComplete: false, lifecycleCleanupAllowed: false, closingInventoryMatches: true,
        companyGlobalTotal: null, companyIndiaTotal: null, receipts, departments: opening.departments,
        observations: opening.jobs.slice(0, cap).map(role => ({ ...role, sourceDetailCompletenessScope: 'native-data-only',
          publishedRoleUrl: null, verifiedApplicationUrl: null, nativePostingId: null, postingDate: null,
          hold: 'individual-publication-and-application-unqualified' })) }
      attachSourceObservationEvidence(rows, { source, recordKind: 'vacancy-rows', observedRecordCount: opening.jobs.length,
        observedVacancyCount: opening.jobs.length, sourceScopeComplete: false })
      Object.defineProperty(rows, 'nativeCollectionEvidence', { value: audit, configurable: true })
      await options.onAudit?.(structuredClone(audit))
      options.signal?.throwIfAborted()
      return rows
    } finally { reader.close() }
  } }
}
