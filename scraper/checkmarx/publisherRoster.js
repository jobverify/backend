import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { OFFICIAL_BINDING } from './nativeContract.js'

const origin = new URL(OFFICIAL_BINDING.careersURL).origin
const positionPath = /^\/job-openings\/position\/([A-F0-9]{2}\.[A-F0-9]{3}(?:-[A-F0-9]{2}\.[A-F0-9]{3})?)\/$/
const check = (condition, message) => nativeContract(condition, 'Checkmarx corporate careers: ' + message)

export function readPublisherRoster(html) {
  const document = readNativeDocument(html)
  const tables = document.nodes(node => node.tag === 'table' && document.nodes(child => child.tag === 'caption', node)
    .some(caption => document.text(caption) === 'Open positions at Checkmarx'))
  check(tables.length === 1, 'public openings table missing or ambiguous')
  const [table] = tables
  const region = document.nodes(node => node.tag === 'section' && document.nodes(child => child === table, node).length).at(-1) ?? table
  check(!document.nodes(node => ['a', 'button'].includes(node.tag)
    && (/\bnext\b/i.test(node.attrs.rel ?? '') || /^(?:load|show) more(?: jobs| positions)?$/i.test(document.text(node))
      || /[?&](?:page|paged)=/i.test(node.attrs.href ?? '')), region).length, 'openings table advertises pagination')
  const headers = document.nodes(node => node.tag === 'th', table).map(document.text)
  check(headers.join('|') === 'Position|Department|Location|', 'public openings columns changed')
  const rows = document.nodes(node => node.tag === 'tr' && document.nodes(child => child.tag === 'td', node).length, table)
  check(rows.length > 0, 'public openings table lacks role identities')

  const positions = new Map()
  for (const row of rows) {
    const cells = document.nodes(node => node.tag === 'td', row)
    check(cells.length === 4, 'invalid public openings row')
    const countryCode = document.text(cells[2]).split(',')[0].trim()
    const links = document.nodes(node => node.tag === 'a' && node.attrs.href, row)
    const ids = new Set(links.map(link => {
      const url = new URL(link.attrs.href, origin)
      const identity = positionPath.exec(url.pathname)?.[1]
      check(url.origin === origin && !url.username && !url.password && !url.search && !url.hash && identity,
        'role link does not identify a Checkmarx posting')
      return identity
    }))
    const [uid] = ids
    check(ids.size === 1 && !positions.has(uid) && /^[A-Z]{2}$/.test(countryCode) && nativeCountryName(countryCode),
      'duplicate role or invalid corporate work country')
    positions.set(uid, countryCode)
  }
  return positions
}

export function publisherConfirmsIndiaRoster(publisher, nativeRows) {
  if (!publisher || nativeRows.some(row => !row.location.country)) return false
  const publicRows = new Map(nativeRows.filter(row => row.is_internal === false).map(row => [row.uid, row.location.country]))
  return [...publisher].every(([uid, country]) => publicRows.get(uid) === country)
    && [...publicRows].every(([uid, country]) => country !== 'IN' || publisher.get(uid) === 'IN')
}
