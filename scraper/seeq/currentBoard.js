import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { equal, publicURLs } from '../../scraper-support/native-sources/publicWorkableSources/nativeData.js'
import { PUBLIC_WORKABLE_PROFILES } from '../../scraper-support/native-sources/publicWorkableSources/nativeCareers.js'
import { runPairedWorkableRoster } from '../../scraper-support/native-sources/publicWorkableSources/pairedWorkableRoster.js'

export const CAREERS = 'https://www.seeq.com/company/careers/'
const profile = { ...PUBLIC_WORKABLE_PROFILES.find(item => item.source === 'seeq'), careers: CAREERS }
const board = publicURLs(profile).board

function verifyCareers(html, check) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const primary = doc.nodes(node => node.tag === 'main' && node.attrs.id === 'primary')
  check(equal(activeHead(html).titles, ['Careers: Join our Team | Seeq']) &&
    equal(canonical, [CAREERS]) && primary.length === 1, 'The company careers page identity changed.')
  const links = doc.nodes(node => node.tag === 'a' && node.attrs.href === board &&
    doc.hasClass(node, 'btn-site') && doc.text(node) === 'SEE OPENINGS', primary[0])
  check(links.length > 0, 'The employer careers page no longer declares the Workable board.')
}

export const runCurrentBoard = options => runPairedWorkableRoster(profile, verifyCareers, options)
