import { PUBLIC_NATIVE_GET_PROFILES } from '../../scraper-support/native-sources/publicNativeGetSources/nativeCareers.js'
import { runPairedWorkableRoster } from '../../scraper-support/native-sources/publicWorkableSources/pairedWorkableRoster.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const nativeProfile = PUBLIC_NATIVE_GET_PROFILES.sigtuple
const profile = { ...nativeProfile, careers: nativeProfile.primaryURLs[0] }
const legalName = 'SigTuple Technologies Pvt. Ltd.'
const officialWebsite = /^https:\/\/(?:www\.)?sigtuple\.com\/?$/

function verifyEmployer(html, check) {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  check(titles.length === 1 && /^SigTuple Technologies\b/.test(titles[0]) &&
    !document.nodes(node => node.tag === 'base').length, 'The SigTuple homepage identity changed.')

  const organizations = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .flatMap(node => {
      try {
        const model = JSON.parse(node.raw)
        return Array.isArray(model) ? model : Array.isArray(model?.['@graph']) ? model['@graph'] : [model]
      } catch {
        check(false, 'The SigTuple publisher metadata could not be read.')
      }
    })
    .filter(model => model?.['@type'] === 'Organization')
  check(organizations.length === 1 && organizations[0].name === legalName &&
    typeof organizations[0].url === 'string' && officialWebsite.test(organizations[0].url) &&
    document.nodes(node => node.tag === 'footer' && document.text(node).includes(legalName)).length === 1,
  'The SigTuple legal publisher or website changed.')
}

export const runCurrentBoard = options => runPairedWorkableRoster(profile, verifyEmployer, options)
