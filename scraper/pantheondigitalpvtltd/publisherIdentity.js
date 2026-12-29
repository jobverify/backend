import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const publisherOrigin = 'https://pantheondigitals.com'
const publisherName = 'Pantheon Digital'
const legalName = 'Pantheon Digital Private Limited'
const companyIdentifier = 'U74999DL2021PTC379806'
const linkedinPath = '/company/pantheon-digitals'

const urlMatches = (value, expected) => {
  try { return new URL(value).href === expected } catch { return false }
}

function linkedinMatches(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && ['linkedin.com', 'www.linkedin.com'].includes(url.hostname)
      && !url.username && !url.password && !url.port && !url.search && !url.hash
      && url.pathname.replace(/\/$/, '') === linkedinPath
  } catch {
    return false
  }
}

export function readPantheonStructuredData(document) {
  return document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .flatMap(node => {
      try {
        const value = JSON.parse(node.raw)
        return Array.isArray(value?.['@graph']) ? value['@graph'] : Array.isArray(value) ? value : [value]
      } catch {
        return []
      }
    })
}

export function readPantheonPublisherIdentity(html, url) {
  if (![publisherOrigin + '/', publisherOrigin + '/About'].includes(url)) return null
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const { titles, metas } = activeHead(html)
  if (canonical.length !== 1 || !urlMatches(canonical[0].attrs.href, url)
    || titles.length !== 1 || !/\bPantheon Digital\b/.test(titles[0])
    || !metas.some(meta => meta.property === 'og:site_name' && meta.content === publisherName)
    || !metas.some(meta => meta.property === 'og:url' && urlMatches(meta.content, url))) return null

  const companies = readPantheonStructuredData(document)
    .filter(node => node?.['@type'] === 'Organization' && node.name === publisherName)
  if (companies.length !== 1) return null
  const company = companies[0]
  if (company.legalName !== legalName || company.identifier !== companyIdentifier
    || !urlMatches(company.url, publisherOrigin + '/')
    || company.address?.addressCountry !== 'IN' || company.address?.addressLocality !== 'New Delhi'
    || !Array.isArray(company.sameAs) || !company.sameAs.some(linkedinMatches)) return null

  const links = document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string')
  if (!links.some(node => linkedinMatches(node.attrs.href))) return null
  const declaresAbout = links.some(node => {
    try { return new URL(node.attrs.href, url).href === publisherOrigin + '/About' } catch { return false }
  })
  return { legalName: company.legalName, identifier: company.identifier, declaresAbout }
}
