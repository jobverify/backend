import { isDeepStrictEqual } from 'node:util'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { explicitGreenhouseWorksites, readPublishedGreenhouseBoard, runPairedGreenhouseRoster } from '../../scraper-support/native-sources/declaredGreenhouse/pairedPublicRoster.js'

const CAREERS = 'https://eqtgroup.com/about/careers'
const OFFICES = 'https://eqtgroup.com/about/offices'
const BOARD = 'https://job-boards.eu.greenhouse.io/eqtpartners'
const FEED = 'https://boards-api.greenhouse.io/v1/boards/eqtpartners/jobs?content=true'
const roleUrl = id => BOARD + '/jobs/' + id

function hasLink(doc, label, url) {
  return doc.nodes(node => node.tag === 'a' && node.attrs.href && doc.text(node) === label)
    .some(node => URL.canParse(node.attrs.href, CAREERS) && new URL(node.attrs.href, CAREERS).href === url)
}

function canonical(doc, urls) {
  const links = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return links.length === 1 && urls.includes(links[0].attrs.href)
}

const placeAliases = {
  'New York- 3rd Ave': { id: 4058213101, city: 'New York', path: '/about/offices/new-york' },
  Chicago: { id: 4014727101, city: 'Chicago', path: '/about/offices/chicago' },
}

function directoryListsOffice(html, { city, path }) {
  const records=readLiteralFlightRecords(html, { allowEmptyAsyncStreams: true })
  const matches = value => {
    if (!value || typeof value !== 'object') return false
    const cells = value.cells
    if (Array.isArray(cells) && cells[0]?.value === city && cells[1]?.value === 'United States'
      && cells[0].cellLink === path && cells[1].cellLink === path) return true
    return Object.values(value).some(matches)
  }
  return records && [...records.values()].some(record => record.kind === 'model' && matches(record.value))
}

const profile = {
  employer: 'EQT Group', feed: FEED, surface: BOARD, isPostingUrl: row => row.url === roleUrl(row.id),
  worksites(record, publisher) {
    return explicitGreenhouseWorksites(record, (label, row) => {
      const alias = Object.hasOwn(placeAliases, label) ? placeAliases[label] : null
      if (alias && row.offices?.some(office => office.id === alias.id && office.name === label && office.location === null)) {
        return publisher.officeCountries[alias.city] ?? null
      }
      return nativeLocationCountryName(label)
    })
  },
  async readPublisher({ html, gap }) {
    const home = await html(CAREERS), doc = readNativeDocument(home)
    if (!isDeepStrictEqual(activeHead(home).titles, ['Driven by purpose. Shaped by people. | EQT']) || !canonical(doc, [CAREERS])
      || !hasLink(doc, 'See all jobs', BOARD) || !hasLink(doc, 'Offices', OFFICES)) throw gap('EQT Group career and office handoffs changed')
    const rows = readPublishedGreenhouseBoard(await html(BOARD), {
      board: BOARD, title: 'Jobs at EQT Group', heading: 'Current openings at EQT Group', roleUrl, gap,
    })
    const officeHtml = await html(OFFICES), officeDoc = readNativeDocument(officeHtml)
    if (!isDeepStrictEqual(activeHead(officeHtml).titles, ['Offices | EQT']) || !canonical(officeDoc, [OFFICES])) throw gap('EQT Group office directory changed')
    const officeCountries = {}
    for (const entry of Object.values(placeAliases)) {
      if (!directoryListsOffice(officeHtml, entry)) continue
      const url = new URL(entry.path, OFFICES).href, page = await html(url), doc = readNativeDocument(page)
      const addresses = doc.nodes(node => node.tag === 'address' || node.tag === 'p').map(node => doc.text(node))
      if (canonical(doc, [url]) && isDeepStrictEqual(activeHead(page).titles, [entry.city + ' | EQT'])
        && addresses.some(label => /\b(?:United States|USA)\b/.test(label))) officeCountries[entry.city] = 'United States'
    }
    return { rows, officeCountries }
  },
}

export const runCurrentBoard = (provider, options) => runPairedGreenhouseRoster(provider, profile, options)
