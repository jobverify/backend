import { PUBLIC_NATIVE_GET_PROFILES } from '../../scraper-support/native-sources/publicNativeGetSources/nativeCareers.js'
import { publicURLs } from '../../scraper-support/native-sources/publicWorkableSources/nativeData.js'
import { runPairedWorkableRoster } from '../../scraper-support/native-sources/publicWorkableSources/pairedWorkableRoster.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const nativeProfile = PUBLIC_NATIVE_GET_PROFILES.dehaat
const [homepage, careersPage] = nativeProfile.primaryURLs
const profile = { ...nativeProfile, careers: homepage }
const board = publicURLs(profile).board
const hiringLabel = 'We are Hiring'
const children = node => node.children.filter(child => typeof child !== 'string')

function applyLinks(document, section) {
  return document.nodes(node => node.tag === 'a' && document.text(node) === 'Apply Now', section)
}

function verifyHomepage(html, check) {
  const document = readNativeDocument(html, { sourceRanges: true })
  const { titles } = activeHead(html)
  const main = document.nodes(node => node.tag === 'main')
  check(titles.length === 1 && titles[0] === 'DeHaat, From Seeds to Market | Online marketplace for farmers' &&
    main.length === 1 && !document.nodes(node => node.tag === 'base').length, 'The DeHaat homepage identity changed.')

  const activeLinks = applyLinks(document, main[0])
  if (activeLinks.length) {
    check(activeLinks.length === 1 && activeLinks[0].attrs.href === board, 'The active Apply Now handoff changed.')
    return
  }

  // The homepage carousel hides unselected panels from accessibility tools.
  // Select only the panel paired with its active hiring control by position.
  const carousels = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'overflow-hidden') &&
    children(node).some(child => child.tag === 'div' && document.hasClass(child, 'transition-transform')), main[0])
  check(carousels.length === 1, 'The DeHaat hiring carousel is missing or ambiguous.')
  const carouselChildren = children(carousels[0]).filter(node => !node.inert)
  const tracks = carouselChildren.filter(node => node.tag === 'div' && document.hasClass(node, 'transition-transform'))
  const navigation = carouselChildren.filter(node => node.tag === 'ul')
  check(tracks.length === 1 && navigation.length === 1, 'The DeHaat carousel track or navigation changed.')
  const controls = children(navigation[0])
  const panels = children(tracks[0])
  const hiring = controls.flatMap((control, index) => document.nodes(node => node.tag === 'button' &&
    node.attrs['aria-label'] === hiringLabel && !Object.hasOwn(node.attrs, 'disabled') &&
    node.attrs['aria-disabled'] !== 'true' && document.text(node) === hiringLabel, control).map(() => index))
  check(hiring.length === 1 && controls.length === panels.length, 'The DeHaat hiring control no longer identifies one panel.')
  const panel = panels[hiring[0]]
  check(panel.tag === 'div' && document.hasClass(panel, 'inline-flex') && panel.attrs['aria-hidden'] === 'true' &&
    !panel.nativeTagUnqualified && panel.sourceNamespace === 'html' && Number.isInteger(panel.sourceEnd),
  'The DeHaat hiring panel is no longer a carousel slide.')

  const opening = html.slice(panel.sourceStart, panel.sourceOpenEnd)
  const selected = readNativeDocument(opening.replace(' aria-hidden="true"', '') + html.slice(panel.sourceOpenEnd, panel.sourceEnd))
  const hiringImage = selected.nodes(node => node.tag === 'img' && node.attrs.alt === 'We are hiring')
  const links = applyLinks(selected)
  check(hiringImage.length === 1 && links.length === 1 && links[0].attrs.href === board,
    'The DeHaat hiring slide no longer declares the Workable board.')
}

export async function runCurrentBoard(options) {
  const jobs = await runPairedWorkableRoster(profile, verifyHomepage, options)
  for (const job of jobs) {
    job.company = profile.displayName
    job.companyCareerPage = careersPage
  }
  return jobs
}
