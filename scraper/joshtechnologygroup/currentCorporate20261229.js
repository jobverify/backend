import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { need } from './currentRead20261219.js'
import current from './currentProfile20261229.json' with { type: 'json' }

const COMPANY = 'Josh Technology Group'
const holds = ['current-role-country-evidence-unqualified', 'current-application-eligibility-unverified', 'wider-employer-inventory-unverified']
const careerLink = node => node.tag === 'a' && node.attrs.href === '/careers'
const openingRow = doc => node => node.tag === 'a' && doc.hasClass(node, 'opening-row')

export const currentCorporateProfile = current
export const matchesCurrentCorporateHome = page => current.documents.some(entry => entry.url === current.physicalHomepage
  && entry.status === page.status && entry.sha256 === page.sha256)

export async function readCurrentCorporatePhase(io, entry) {
  const originals = [...entry]
  for (const expected of current.documents.slice(entry.length)) {
    const page = await io.read(expected.url)
    need(page.status === expected.status && page.sha256 === expected.sha256,
      'current whole first-party page or declared asset changed: ' + expected.url)
    originals.push({ url: expected.url, kind: expected.kind, status: page.status, sha256: page.sha256, body: page.text })
  }
  const byUrl = new Map(originals.map(row => [row.url, row]))
  const css = originals.filter(row => row.kind === 'stylesheet').map(row => row.body).join('\n')
  const visible = html => readVisibleNativeDocument(html.replace('</head>', '<style>' + css + '</style></head>'), { strict: true })
  const home = byUrl.get(current.physicalHomepage)
  const careers = byUrl.get(current.physicalCareers)
  const rawHome = readNativeDocument(home.body)
  const rawCareers = readNativeDocument(careers.body)
  need(activeHead(home.body).titles[0] === COMPANY && rawHome.nodes(careerLink).length > 0,
    'current homepage identity or active Careers declaration changed')
  const rows = rawCareers.nodes(openingRow(rawCareers)).map(node => ({
    url: new URL(node.attrs.href, current.physicalCareers).href, title: rawCareers.text(node),
  }))
  need(rows.length === current.roles.length && rows.every((row, index) => row.url === current.roles[index].url
    && row.title === current.roles[index].title), 'current authored role membership, identity or order changed')

  const observedRoles = current.roles.map(role => {
    const original = byUrl.get(role.url)
    const document = readNativeDocument(original.body)
    const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    const titles = document.nodes(node => node.tag === 'h1' && document.text(node) === role.title)
    const applications = document.nodes(node => node.tag === 'a' && document.text(node) === 'Apply Now')
    need(canonical.length === 1 && canonical[0].attrs.href === role.canonical && titles.length === 1 && applications.length > 0
      && applications.every(node => node.attrs.href === role.applyUrl), 'current first-party role or application declaration changed')
    const projected = visible(original.body)
    return { title: role.title, corporateURL: role.url, authoredCanonical: role.canonical, applyURL: role.applyUrl,
      authoredCriteriaHeadings: document.nodes(node => /^h[2-4]$/.test(node.tag) && /Core Responsibilities|What are we looking for/i.test(document.text(node))).map(document.text),
      authoredApplyLinkCount: applications.length, projectedApplyLinkCount: projected.nodes(node => node.tag === 'a'
        && node.attrs.href === role.applyUrl && projected.text(node) === 'Apply Now').length,
      nativeCountry: null, nativeCountryQualified: false, nativeModelReviewed: false,
      sourceDetailComplete: false, sourceCountryInferredFromCity: false, postingDate: null, holds }
  })
  const homeProjection = visible(home.body)
  const careersProjection = visible(careers.body)
  const renderedVisibility = { qualified: false, authoredHomeCareerLinks: rawHome.nodes(careerLink).length,
    strictCSSProjectedHomeCareerLinks: homeProjection.nodes(careerLink).length, authoredOpeningRows: rows.length,
    strictCSSProjectedOpeningRows: careersProjection.nodes(openingRow(careersProjection)).length }
  return { currentCorporate: true, originals, roles: observedRoles, renderedVisibility, holds, surface: current.physicalCareers }
}
