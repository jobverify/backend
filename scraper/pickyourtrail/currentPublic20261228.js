import { isDeepStrictEqual } from 'node:util'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { currentNativeNodes, readOriginalNativeCriteria } from '../../scraper-support/native-sources/currentNativeCriteria20261106.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE = 'pickyourtrail'
const COMPANY = 'Pickyourtrail'
const ENTRY = 'https://pickyourtrail.com/careers'
const ROLE_PATH = /^\/careers\/details\/([A-Za-z][A-Za-z0-9-]{1,95})$/
const OFFICE_STATES = new Map([['Chennai', 'Tamil Nadu'], ['Madurai', 'Tamil Nadu'], ['Gurgaon', 'Haryana']])
const CRITERIA_HEADINGS = new Set(['Job Description:', 'Roles and responsibility:'])
const TABLE_FIELDS = new Set(['Title', 'Department', 'Min Experience', 'Max Experience', 'Primary Skills'])
const MAX_PAIRED_ROLES = 47
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const children = node => (node?.children ?? []).filter(child => typeof child !== 'string' && !child.inert)
const fail = message => firstPartyFailure(SOURCE, message, { sourceScopeComplete: false })
const need = (value, message) => { if (!value) throw fail(message) }
const one = (values, label) => { need(values.length === 1, 'Missing or ambiguous ' + label); return values[0] }
const hasClass = (node, name) => (node?.attrs.class ?? '').split(/\s+/).includes(name)
const roleURL = url => {
  const parsed = new URL(url)
  return url === 'https://pickyourtrail.com' + parsed.pathname && ROLE_PATH.test(parsed.pathname)
}
// Primary Skills is authored as an unordered list. Retain its published order in the role record.
const comparableRole = ({ skills, ...role }) => skills ? { ...role, skills: [...skills].sort() } : role

function verifyDocument(html, doc, url, title, requireCanonical) {
  const root = one(doc.nodes(node => node.tag === 'root'), 'document root')
  const head = one(doc.nodes(node => node.tag === 'head'), 'publisher head')
  const nodes = currentNativeNodes(root)
  need(!nodes.some(node => node.tag === 'base' || node.tag === 'meta'
    && (node.attrs['http-equiv'] ?? '').toLowerCase() === 'refresh'), 'Publisher navigation authority changed')
  const titles = activeHead(html).titles
  need(titles.length === 1 && titles[0] === title, 'Publisher title changed')
  const canonical = nodes.filter(node => node.tag === 'link' && (node.attrs.rel ?? '').toLowerCase().split(/\s+/).includes('canonical'))
  need(canonical.length <= 1 && (!requireCanonical || canonical.length === 1)
    && canonical.every(node => children(head).includes(node) && node.attrs.href === url), 'Publisher canonical changed')
  return new Map(nodes.flatMap(node => children(node).map(child => [child, node])))
}

function listing(html) {
  const doc = readNativeDocument(html)
  const links = doc.nodes(node => node.tag === 'a' && node.attrs.href?.includes('/careers/details/'))
  if (!links.length) return null
  const parents = verifyDocument(html, doc, ENTRY, 'Careers at Pickyourtrail: Join Our Travel Team', true)
  // The shared reader permits 96 reads, including the two careers documents.
  need(links.length <= MAX_PAIRED_ROLES, 'Current public role inventory exceeds the paired request budget')
  const seen = new Set()
  return links.map(link => {
    const match = ROLE_PATH.exec(link.attrs.href)
    need(match && !seen.has(match[1]) && doc.text(link) === 'Read more', 'Unqualified or duplicate public role route')
    seen.add(match[1])
    const footer = parents.get(link), card = parents.get(footer)
    const [identity, owner] = children(card)
    const headings = children(identity)
    const [chipGroup, button] = children(footer)
    const chips = children(chipGroup).map(chip => doc.text(chip))
    const title = headings[0] && doc.text(headings[0])
    need(owner === footer && children(card).length === 2 && headings.length >= 1 && headings.length <= 2
      && headings.every(node => node.tag === 'p') && children(footer).length === 2 && button === link && title,
    'Public role card ownership changed')
    need(chips.length >= 1 && chips.length <= 2 && /^\d+ - \d+ yrs$/.test(chips[0]), 'Public role chips changed')
    return { id: match[1], url: new URL(match[0], ENTRY).href, title,
      department: headings[1] ? doc.text(headings[1]) : null, experience: chips[0], location: chips[1] ?? null }
  })
}

function detail(html, row) {
  const doc = readNativeDocument(html, { sourceRanges: true })
  const parents = verifyDocument(html, doc, row.url, row.title + ' | Careers | Pickyourtrail', false)
  const table = one(doc.nodes(node => node.tag === 'table' && doc.nodes(child => child.tag === 'th'
    && doc.text(child) === 'Title', node).length), 'owned role summary table')
  const fields = new Map()
  for (const line of doc.nodes(node => node.tag === 'tr', table)) {
    const [label, value] = children(line)
    const name = label && doc.text(label)
    need(children(line).length === 2 && label?.tag === 'th' && value?.tag === 'td' && TABLE_FIELDS.has(name)
      && !fields.has(name), 'Unreviewed role summary field')
    fields.set(name, value)
  }
  const value = name => fields.has(name) ? doc.text(fields.get(name)) : null
  const min = value('Min Experience'), max = value('Max Experience')
  need(value('Title') === row.title && value('Department') === row.department && /^\d+$/.test(min ?? '')
    && /^\d+$/.test(max ?? '') && Number(min) <= Number(max) && min + ' - ' + max + ' yrs' === row.experience,
  'Role listing and detail metadata disagree')
  const skillsNode = fields.get('Primary Skills')
  need(skillsNode, 'Current primary skills are unavailable')
  const skillList = one(children(skillsNode), 'unordered primary skills')
  const entries = children(skillList)
  const skills = entries.map(node => doc.text(node))
  need(skillList.tag === 'ul' && entries.every(node => node.tag === 'li') && skills.length > 0
    && skills.every(Boolean), 'Current primary skills are unavailable')

  const owner = parents.get(table)
  const parts = children(owner)
  const control = parts.at(-1)
  need(parts[0] === table && doc.nodes(node => node.tag === 'button' && doc.text(node) === 'Apply'
    && !Object.hasOwn(node.attrs, 'disabled') && node.attrs['aria-disabled'] !== 'true', control).length === 1,
  'Current role summary and Apply control do not share an owner')
  const descriptions = []
  const names = new Set()
  for (const section of parts.slice(1, -1)) {
    const [heading, text] = children(section)
    const label = heading && doc.text(heading)
    need(children(section).length === 2 && CRITERIA_HEADINGS.has(label) && !names.has(label)
      && hasClass(text, 'prose'), 'Unknown authored role criteria section')
    names.add(label)
    const publication = readOriginalNativeCriteria(html.slice(text.sourceStart, text.sourceEnd), fail)
    need(publication.sourceDetailComplete, 'Role criteria are incomplete')
    descriptions.push(label + '\n' + publication.jobDescription)
  }
  const locations = row.location?.split(',').map(city => city.trim()) ?? []
  const countryQualified = locations.length > 0 && locations.every(city => OFFICE_STATES.has(city))
  const holds = []
  if (!names.has('Roles and responsibility:')) holds.push('full role criteria unavailable')
  if (!countryQualified) holds.push('first-party workplace country unavailable')
  const description = descriptions.join('\n\n')
  if (/\b(?:this (?:position|role|job) is (?:closed|filled)|no longer accepting applications|applications (?:are )?closed)\b/i.test(description)) {
    holds.push('authored role is closed')
  }
  if ([...description.matchAll(/\b(?:workplace|job) country\s*:\s*([^.;\n]*)/gi)]
    .some(match => !/^India$/i.test(match[1].trim()))) holds.push('authored workplace country conflicts')
  return { ...row, descriptions, skills, locations, countryQualified, holds }
}

export async function runCurrentPickyourtrail(options, readLegacy) {
  const fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, { ...init,
    headers: { ...init.headers, 'User-Agent': USER_AGENT } }))
  const io = createFirstPartyDocumentReader({ ...options, fetchImpl }, { source: SOURCE, urls: [ENTRY], roleURL })
  try {
    const first = await io.read(ENTRY)
    const cards = listing(first.body)
    if (cards === null) return readLegacy(first.body)
    const collect = async rows => {
      const observed = []
      for (const row of rows) {
        io.allowRole(row.url)
        const page = await io.read(row.url)
        try { observed.push(detail(page.body, row)) } catch (error) {
          if (error.softFailure !== true) throw error
          observed.push({ ...row, holds: [error.message] })
        }
      }
      return observed
    }
    const opening = await collect(cards)
    const closingCards = listing((await io.read(ENTRY)).body)
    need(isDeepStrictEqual(closingCards, cards), 'Closing company careers declarations changed')
    const closing = await collect(closingCards)
    const closingMatches = opening.map((row, index) => isDeepStrictEqual(comparableRole(row), comparableRole(closing[index])))
    const records = opening.map((row, index) => closingMatches[index] ? row
      : { ...row, holds: [...row.holds, 'closing role details changed'] })
    const observedAt = (options.now ?? (() => new Date().toISOString()))()
    const jobs = records.filter(row => !row.holds.length).map(row => ({
      source: SOURCE, company: COMPANY, companyDomain: 'pickyourtrail.com', companyCareerPage: ENTRY,
      jobId: row.id, requisitionId: row.id, title: row.title, department: row.department, country: 'India',
      location: row.location, city: row.locations.length === 1 ? row.locations[0] : null,
      state: OFFICE_STATES.get(row.locations[0]), sourceCountryEvidence: { towns: row.locations, countryInferredFromCity: true },
      experienceRequired: row.experience, requiredSkills: row.skills, postingDate: null, closingDate: null,
      jobDescription: row.descriptions.join('\n\n'), sourceDescription: row.descriptions.join('\n\n'),
      sourceUrl: row.url, link: row.url, applyUrl: null, sourceDetailComplete: true, sourceApplicationQualificationComplete: false,
      activeApplyVerified: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt: observedAt,
    }))
    attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows',
      observedRecordCount: records.length, observedVacancyCount: records.length, sourceScopeComplete: false })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { records, closingRecords: closing,
      closingReconciled: closingMatches.every(Boolean), heldRecords: records.filter(row => row.holds.length) } })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: ENTRY, firstParty: true,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: io.stats().requests,
      reportedTotal: null, indiaFacetCount: null, verifiedAt: observedAt,
      reason: 'Authored public role cards and role criteria reconciled. India qualification uses reviewed office cities. Application and company scope remain unverified.' })
  } finally {
    io.close()
  }
}
