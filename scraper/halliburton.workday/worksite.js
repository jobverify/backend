import { document } from './html.js'

export const REVIEWED_BENGALURU_POSTING = Object.freeze({
  publicId: '100160884832',
  requisitionId: '209986',
  mirrorURL: 'https://jobs.halliburton.com/job/Bengaluru-Senior-Full-Stack-Software-Engineer-%28AI-Native%29-KA-560103/1426742900/',
  referenceURL: 'https://careers.halliburton.com/job/oslo/principal-engineer-developer-experience-and-ai-tooling/543/101087510496',
  referenceRequisitionId: '211891',
})

const alternatePublisher = 'https://jobs.halliburton.com/'
const single = nodes => nodes.length === 1 ? nodes[0] : null
const normalizedDate = value => {
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null
}

function authoredOffice(description, requisitionId) {
  const offices = [...description.matchAll(/\bLocation\s+([^.!?]{12,180}?)\s+Job Details\s+Requisition Number:\s*([1-9]\d*)\b/g)]
  return offices.length === 1 && offices[0][2] === requisitionId ? offices[0][1].trim() : null
}

function osloOverview(description) {
  const passages = [...description.matchAll(/\bengineering capability in Oslo, and these roles are part of building a permanent, locally[- ]owned engineering organization[^.!?]{0,100}\./g)]
  return passages.length === 1 ? passages[0][0] : null
}

function readMirror(html, role, address, description) {
  const d = document(html)
  const canonical = single(d.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'))
  const posting = single(d.nodes(node => /^https?:\/\/schema\.org\/JobPosting$/.test(node.attrs.itemtype || '')))
  if (canonical?.attrs.href !== REVIEWED_BENGALURU_POSTING.mirrorURL || !posting) return null

  const field = name => single(d.nodes(node => node.attrs.itemprop === name, posting))
  const value = name => field(name)?.attrs.content
  const location = field('address')
  const content = field('description')
  const title = field('title')
  const publishedDay = normalizedDate(value('datePosted'))
  if (!location || !content || !title || d.text(title) !== role.title || value('hiringOrganization') !== 'Halliburton'
    || !publishedDay) return null
  for (const key of ['addressLocality', 'addressRegion', 'addressCountry', 'postalCode']) {
    if (single(d.nodes(node => node.attrs.itemprop === key, location))?.attrs.content !== address[key]) return null
  }
  const mirrorText = d.text(content)
  const mirrorApply = d.nodes(node => node.tag === 'a' && d.hasClass(node, 'apply')
    && node.attrs.href === '/talentcommunity/apply/1426742900/?locale=en_US')
  const mirrorOffice = authoredOffice(mirrorText, REVIEWED_BENGALURU_POSTING.requisitionId)
  if (!mirrorApply.length || !mirrorOffice || mirrorOffice !== authoredOffice(description, REVIEWED_BENGALURU_POSTING.requisitionId)
    || !/, Bengaluru, Karnataka, 560103, India$/.test(mirrorOffice)
    || osloOverview(mirrorText) !== osloOverview(description)) return null
  return { office: mirrorOffice, publishedDay }
}

function readOsloReference(html) {
  const d = document(html)
  const canonical = single(d.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'))
  const posting = single(d.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .map(node => JSON.parse(node.raw)).filter(model => model?.['@type'] === 'JobPosting'))
  const { referenceURL, referenceRequisitionId } = REVIEWED_BENGALURU_POSTING
  if (canonical?.attrs.href !== referenceURL || posting?.url !== referenceURL
    || posting.identifier?.value !== referenceRequisitionId || posting.hiringOrganization?.name !== 'HALLIBURTON'
    || posting.jobLocation?.length !== 1 || posting.jobLocation[0]?.address?.addressCountry !== 'NO'
    || posting.jobLocation[0].address.addressLocality !== 'Oslo' || typeof posting.description !== 'string') return null

  const model = document(posting.description)
  const description = model.text(model.root)
  const visibleDescriptions = d.nodes(node => d.hasClass(node, 'ats-description')).map(d.text)
  if (!visibleDescriptions.includes(description) || !/, Oslo,\s*,?\s*0167, Norway$/.test(authoredOffice(description, referenceRequisitionId) || '')) return null
  return osloOverview(description)
}

export function corroborateBengaluruWorksite({ row, role, addresses, description, publisherLinks, mirrorHTML, referenceHTML }) {
  const { publicId, requisitionId, mirrorURL, referenceURL, referenceRequisitionId } = REVIEWED_BENGALURU_POSTING
  const [address] = addresses
  if (row.publicId !== publicId || role.identifier.value !== requisitionId || addresses.length !== 1
    || address.addressLocality !== 'Bengaluru' || address.addressRegion !== 'KA' || address.postalCode !== '560103'
    || !/^Bengaluru, Karnataka\s*, India$/.test(row.nativeListingLocation)
    || !publisherLinks.some(link => link.startsWith(alternatePublisher))
    || typeof mirrorHTML !== 'string' || typeof referenceHTML !== 'string') return null

  const passage = osloOverview(description)
  if (!passage || /\b(?:Oslo|Norway)\b/i.test(description.replace(passage, ''))) return null
  const mirror = readMirror(mirrorHTML, role, address, description)
  const reference = readOsloReference(referenceHTML)
  if (!mirror || !reference || reference.replace('locally owned', 'locally-owned') !== passage.replace('locally owned', 'locally-owned')) return null

  // The two publishers can advertise the same requisition on different days.
  // The mirror day is evidence only. It never replaces the roster's date.
  return { method: 'matching-authored-office-and-requisition-on-both-publishers-with-shared-team-overview',
    office: mirror.office, mirrorPublishedDay: mirror.publishedDay, mirrorURL, referenceURL, referenceRequisitionId }
}
