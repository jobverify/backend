import { isDeepStrictEqual } from 'node:util'
import { decodeNativeEntities, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { compareBceDescriptionText, extractBceDescriptionText } from './descriptionText20261220.js'

const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const fail = label => { throw Error(`BCE native inventory: non-data ${label} record`) }

// These surfaces publish JSON records. Do not execute accessors or silently
// drop inherited, symbol or non-enumerable criteria while inspecting them.
export const requireBceDataRecord = (record, label) => {
  const seen = new WeakSet()
  let nodes = 0
  const visit = (value, depth) => {
    if (value === null || ['string', 'boolean'].includes(typeof value)) return
    if (typeof value === 'number' && Number.isFinite(value)) return
    if (!value || typeof value !== 'object' || depth > 64 || ++nodes > 20000 || seen.has(value)) fail(label)
    const array = Array.isArray(value), prototype = Object.getPrototypeOf(value)
    if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) fail(label)
    seen.add(value)
    for (const key of Reflect.ownKeys(value)) {
      if (array && key === 'length') continue
      const descriptor = Object.getOwnPropertyDescriptor(value, key)
      if (typeof key !== 'string' || !descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')
        || array && !/^(?:0|[1-9]\d*)$/.test(key)) fail(label)
      visit(descriptor.value, depth + 1)
    }
    if (array && Object.keys(value).length !== value.length) fail(label)
    seen.delete(value)
  }
  if (!record || Array.isArray(record) || typeof record !== 'object') fail(label)
  visit(record, 0)
  return record
}

export const sameBceRecord = isDeepStrictEqual

const nativeFields = new Set(['id', 'Posting_Title', 'Job_Opening_Name', 'Is_Locked', 'Publish', '$appy_url', '$url',
  'Job_Description', 'Work_Experience', 'Job_Type', 'Currency', 'Date_Opened', 'Keep_on_Career_Site',
  'Location', 'Country', 'State', 'Entity', 'Remote_Job', 'Job_Location', 'additionalLocations'])
const corporateFields = new Set(['jobOpeningId', 'keyResponsibility', 'technologySkills', 'requiredQualification',
  'workingConditions', 'ourDetails', 'ourOffer', 'additionalInformation', 'jobType', 'status', 'jobTitle',
  'effectiveFrom', 'effectiveTo', 'noOfOpenings', 'createdOn', 'experience', 'jobDescription', 'location',
  'jobId', 'jobCategory', 'workProfile', 'jobUrl'])
const ancillaryArrays = ['keyResponsibility', 'technologySkills', 'requiredQualification', 'workingConditions',
  'ourOffer', 'additionalInformation']
const populated = value => value !== null && value !== undefined
  && !(typeof value === 'string' && !clean(value)) && !(Array.isArray(value) && value.length === 0)
const meaningful = value => typeof value === 'string' && /[\p{L}\p{N}]/u.test(decodeNativeEntities(value))
const embedded = new Set(['iframe', 'object', 'embed', 'script', 'style', 'template', 'noscript',
  'noembed', 'noframes', 'xmp', 'plaintext', 'textarea', 'img'])

// The corporate renderer removes style/class attributes. A native hidden or
// embedded subtree cannot become complete criteria merely because both APIs
// carry identical bytes. Inspect the preserved tree, including inert children.
const inspectDescription = (html, label, holds) => {
  if (typeof html !== 'string') { holds.add(`${label}-description-unavailable`); return null }
  let description
  try {
    const document = readNativeDocument(html), root = document.nodes(node => node.tag === 'root')[0]
    const visit = node => {
      let hasContent = meaningful(node.raw)
      for (const child of node.children) hasContent = (typeof child === 'string' ? meaningful(child) : visit(child)) || hasContent
      const style = (node.attrs.style || '').replace(/\/\*[\s\S]*?\*\//g, '')
      const classHidden = /(?:^|\s)(?:hidden|invisible|sr-only|visually-hidden|d-none)(?:\s|$)/i.test(node.attrs.class || '')
      const styleHidden = /(?:^|;)\s*(?:opacity|font-size)\s*:\s*0(?:\.0+)?(?:px|pt|em|rem|%)?\s*(?:!important\s*)?(?:;|$)/i.test(style)
        || /(?:^|;)\s*(?:display|visibility|content-visibility|opacity|font-size)\s*:\s*(?:var|calc)\(/i.test(style)
        || /\\|(?:^|;)\s*(?:clip|clip-path)\s*:/i.test(style)
      const declaration = ['src', 'data', 'srcdoc'].some(field => clean(node.attrs[field]))
      if ((node.inert || node.nativeTagUnqualified || classHidden || styleHidden) && hasContent) {
        holds.add(`${label}-hidden-inert-or-style-dependent-criteria`)
      }
      if (embedded.has(node.tag) && (hasContent || declaration)) holds.add(`${label}-embedded-criteria-unresolved`)
      return hasContent
    }
    visit(root)
    description = extractActiveDescription(html) ? extractBceDescriptionText(root) : null
  } catch {
    holds.add(`${label}-description-unqualified`)
    return null
  }
  if (!description) holds.add(`${label}-description-unavailable`)
  return description
}

export const inspectBceRoleCriteria = ({ listing, detail, corporate }) => {
  const holds = new Set()
  const unknown = (record, fields, label) => {
    if (!record) return
    for (const field of Reflect.ownKeys(record)) {
      if (!fields.has(field) && populated(record[field])) holds.add(`${label}-unknown-criteria:${field}`)
    }
  }
  unknown(listing, nativeFields, 'native-listing')
  unknown(detail, nativeFields, 'native-detail')
  unknown(corporate, corporateFields, 'corporate')
  const nativeDescription = inspectDescription(detail.Job_Description, 'native', holds)
  const listingDescription = populated(listing.Job_Description)
    ? inspectDescription(listing.Job_Description, 'native-listing', holds) : null
  const listingComparison = nativeDescription && listingDescription ? compareBceDescriptionText(nativeDescription, listingDescription) : null
  if (listingComparison && !listingComparison.equal) holds.add('native-listing-detail-description-conflict')
  let corporateDescription = null
  let corporateComparison = null
  if (!corporate) holds.add('corporate-record-unavailable')
  else {
    corporateDescription = inspectDescription(corporate.jobDescription, 'corporate', holds)
    corporateComparison = nativeDescription && corporateDescription ? compareBceDescriptionText(nativeDescription, corporateDescription) : null
    if (corporateComparison && !corporateComparison.equal) holds.add('corporate-native-description-conflict')
    for (const [field, nativeField] of [['jobType', 'Job_Type'], ['experience', 'Work_Experience'], ['location', 'Location']]) {
      if (!clean(corporate[field]) || !clean(detail[nativeField]) || clean(corporate[field]) !== clean(detail[nativeField])) {
        holds.add(`corporate-native-criteria-conflict:${field}`)
      }
    }
    for (const field of ancillaryArrays) {
      if (!Object.hasOwn(corporate, field) || !Array.isArray(corporate[field]) || corporate[field].length) holds.add(`corporate-criteria-unresolved:${field}`)
    }
    if (typeof corporate.ourDetails !== 'string' || clean(corporate.ourDetails)) holds.add('corporate-criteria-unresolved:ourDetails')
    if (!clean(corporate.workProfile)) holds.add('corporate-criteria-unavailable:workProfile')
  }
  for (const field of ['Work_Experience', 'Job_Type']) {
    if (!clean(detail[field])) holds.add(`native-criteria-unavailable:${field}`)
    if (listing[field] != null && clean(listing[field]) !== clean(detail[field])) holds.add(`native-listing-detail-criteria-conflict:${field}`)
  }
  if (detail.Job_Opening_Name != null && clean(detail.Job_Opening_Name) !== clean(detail.Posting_Title)) holds.add('native-alternate-title-unresolved')
  return { holds: [...holds], listingDescription, nativeDescription, corporateDescription,
    descriptionComparisons: { listing: listingComparison, corporate: corporateComparison } }
}
