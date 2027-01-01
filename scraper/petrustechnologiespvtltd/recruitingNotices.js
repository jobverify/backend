import { nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { need } from './currentRead20261117.js'

export const HOME = 'https://www.petrustechnologies.com/'
export const PROFILE = 'https://www.linkedin.com/company/petrus-technologies/'
const SOURCE = 'petrustechnologiespvtltd'
const COMPANY = 'Petrus Technologies Pvt Ltd'
const publisher = 'Petrus Technologies'
const profileURL = /^https:\/\/(?:www|in)\.linkedin\.com\/company\/petrus-technologies\/?$/
const postURL = /^https:\/\/www\.linkedin\.com\/posts\/petrus-technologies_[a-z\d_-]+-activity-(\d{19})-[a-z\d]+$/i
const recruitmentHeadline = /^(?:\u{1f680}\s*)?We['\u2019]re Hiring\s*\|/iu
const normalizeText = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const linesOf = value => value.split(/\r?\n/).map(normalizeText).filter(Boolean)

export const isRecruitingNoticeURL = url => postURL.test(url)

function structuredData(doc) {
  return doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
    const data = JSON.parse(node.raw)
    return Array.isArray(data) ? data : data['@graph'] ?? [data]
  })
}

function ownsPost(author) {
  return author?.['@type'] === 'Organization' && author.name === publisher && profileURL.test(author.url)
}

function visiblePostBody(doc, id) {
  const cards = doc.nodes(node => node.tag === 'article' && node.attrs['data-activity-urn'] === 'urn:li:activity:' + id)
  if (cards.length !== 1) return null
  // The article starts with its authored text. Comment texts can use the same class below it.
  const [body] = doc.nodes(node => doc.hasClass(node, 'attributed-text-segment-list__container'), cards[0])
  return body ? normalizeText(doc.text(body)) : null
}

export function readRecruitingProfile(html) {
  const doc = readNativeDocument(html)
  const models = structuredData(doc)
  const owners = models.filter(model => ownsPost(model))
  const names = doc.nodes(node => node.tag === 'h1').map(node => doc.text(node))
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  need(owners.length === 1 && typeof owners[0].sameAs === 'string' && new URL(owners[0].sameAs.trim()).href === HOME
    && names.length === 1 && names[0] === publisher && canonicals.length === 1 && profileURL.test(canonicals[0].attrs.href),
  'public recruiting profile lacks the reciprocal employer identity')
  const postings = models.filter(model => model['@type'] === 'SocialMediaPosting' && ownsPost(model.author)
    && recruitmentHeadline.test(normalizeText(model.text)))
  need(postings.length <= 12, 'public recruiting notice request budget exceeded')
  const notices = postings.map(({ url, datePublished, text, mainEntityOfPage }) => {
    const id = postURL.exec(url)?.[1]
    need(id && mainEntityOfPage === url && typeof datePublished === 'string' && Number.isFinite(Date.parse(datePublished))
      && visiblePostBody(doc, id) === normalizeText(text), 'public recruiting notice identity or visible content differs')
    return { id, url, datePublished, text }
  })
  need(new Set(notices.map(post => post.id)).size === notices.length, 'duplicate public recruiting notice')
  return notices
}

function walkInEnded(lines, posted, now) {
  const dates = lines.map(line => /^(?:\u{1f4c5}\s*)?(\d{1,2})[\s\u2013\u2014-]+(\d{1,2}) ([a-z]+) (\d{4})$/iu.exec(line)).filter(Boolean)
  if (dates.length !== 1) return false
  const [, first, last, month, year] = dates[0]
  const monthIndex = 'january february march april may june july august september october november december'.split(' ').indexOf(month.toLowerCase())
  if (monthIndex === -1) return false
  const dayInIndia = day => {
    const date = new Date(Date.UTC(Number(year), monthIndex, Number(day)))
    return date.getUTCMonth() === monthIndex && date.getUTCDate() === Number(day) ? date.getTime() - 19800000 : NaN
  }
  const firstDay = dayInIndia(first), lastDay = dayInIndia(last)
  return Number.isFinite(firstDay) && Number.isFinite(lastDay) && firstDay <= lastDay
    && Date.parse(posted) <= lastDay + 86400000 && now >= lastDay + 86400000
}

export function readRecruitingNotice(html, notice, scrapedAt) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const models = structuredData(doc).filter(model => model['@type'] === 'SocialMediaPosting' && model['@id'] === notice.url)
  const post = models[0]
  const body = normalizeText(post?.articleBody)
  const posted = nativeDate(post?.datePublished, { required: true }).iso
  const now = Date.parse(scrapedAt)
  // LinkedIn's profile and article can serialize different milliseconds for the same published second.
  need(canonical.length === 1 && canonical[0].attrs.href === notice.url && models.length === 1 && ownsPost(post.author)
    && body && body === normalizeText(notice.text) && body === visiblePostBody(doc, notice.id)
    && Math.floor(Date.parse(posted) / 1000) === Math.floor(Date.parse(notice.datePublished) / 1000)
    && Date.parse(posted) <= now, 'role notice disagrees with the employer profile')

  const lines = linesOf(post.articleBody)
  const [headline] = lines
  need(headline === normalizeText(post.headline), 'role notice headline differs from its visible content')
  const title = /^We['\u2019]re Hiring\s*\|\s*([^|]+?)\s*\|\s*Coimbatore$/i.exec(headline)?.[1]
  if (/\bwalk-in interview\b/i.test(headline)) {
    return { reason: walkInEnded(lines, posted, now) ? 'walk-in-ended' : 'walk-in-schedule-unqualified' }
  }
  const contact = lines.map(line => /^Send your resume to:\s*([a-z\d._%+-]+@petrustechnologies\.com)$/i.exec(line)?.[1]).filter(Boolean)
  const experience = lines.map(line => /^Experience:\s*(.+)$/i.exec(line)?.[1]).filter(Boolean)
  const worksite = lines.filter(line => /^Location:\s*Coimbatore(?:, Tamil Nadu)?$/i.test(line))
  const locations = lines.filter(line => /^Location:/i.test(line))
  if (!title || worksite.length !== 1 || locations.length !== 1 || contact.length !== 1 || experience.length !== 1
    || /\b(?:position (?:is|has been) (?:filled|closed)|applications (?:are|have) closed|no longer accepting applications)\b/i.test(body)) {
    return { reason: 'role-worksite-criteria-or-application-unqualified' }
  }

  return { job: {
    source: SOURCE, company: COMPANY, companyCareerPage: HOME, companyDomain: 'petrustechnologies.com',
    jobId: notice.id, title, location: 'Coimbatore, Tamil Nadu, India', city: 'Coimbatore', state: 'Tamil Nadu', country: 'India',
    jobDescription: post.articleBody, sourceDescription: post.articleBody,
    experienceRequired: experience[0], sourceExperienceRequired: experience[0], experienceRequiredProvenance: 'source',
    publicExperienceChecked: true,
    postingDate: posted, closingDate: null, scrapedAt,
    sourceUrl: notice.url, applyUrl: notice.url, link: notice.url,
    nativeApplicationURL: 'mailto:' + contact[0], applicationLinkSource: 'employer-published-recruiting-notice',
    nativePublicationDateBasis: 'employer-notice-SocialMediaPosting-datePublished',
    sourceDetailComplete: true, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } }
}
