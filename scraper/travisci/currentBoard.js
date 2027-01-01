import { PUBLIC_WORKABLE_PROFILES } from '../../scraper-support/native-sources/publicWorkableSources/nativeCareers.js'
import { runPairedWorkableRoster } from '../../scraper-support/native-sources/publicWorkableSources/pairedWorkableRoster.js'
import { activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

export const IMPRINT = 'https://docs.travis-ci.com/imprint.html'
export const BOARD_ALIAS = 'https://travisci.workable.com/'
const profile = {
  ...PUBLIC_WORKABLE_PROFILES.find(item => item.source === 'travisci'),
  careers: IMPRINT,
  boardAliasURL: BOARD_ALIAS,
}

function verifyImprint(html, check) {
  const document = readVisibleNativeDocument(html, { strict: true })
  const { titles } = activeHead(html)
  const imprint = document.nodes(node => node.tag === 'article' && node.attrs.id === 'imprint')
  const company = document.nodes(node => node.tag === 'address' && /^Travis CI GmbH\b/.test(document.text(node)))
  check(titles.length === 1 && titles[0] === 'Imprint - Travis CI' && imprint.length === 1 && company.length > 0 &&
    !document.nodes(node => node.tag === 'base').length, 'The Travis CI imprint identity changed.')
  const links = document.nodes(node => node.tag === 'a' && document.text(node) === 'Work with Travis CI')
  check(links.length === 1 && links[0].attrs.href === BOARD_ALIAS && links[0].attrs['aria-disabled'] !== 'true',
    'The Travis CI imprint no longer declares its Workable board.')
}

export const runCurrentBoard = options => runPairedWorkableRoster(profile, verifyImprint, options)
