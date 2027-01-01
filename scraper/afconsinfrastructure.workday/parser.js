import { document, norm } from '../../scraper-support/shared/rmkNativePairHtml.js';
import { requireNative, oneNative, hasClass, nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js';
import { verifyRmkCompanyToken } from '../../scraper-support/shared/successFactorsRmk.js';
import { parseNativeRole } from '../../scraper-support/shared/rmkNativePair.js';
import { parseNativeTilePage } from '../../scraper-support/shared/successFactorsNativeTiles.js';
import { INDIA_OR_ABROAD_LOCATION_LABEL, INDIA_OR_ABROAD_LOCATION_REGEX,
  INDIA_WIDE_LOCATION_LABEL, INDIA_WIDE_LOCATION_REGEX } from '../../src/utils/jobLocations.js';
import { matchesNonIndiaLocationMarker } from '../../src/utils/publicJobLocationScope.js';
import { explicitNativeWorkArrangement } from '../../src/utils/publicWorkArrangement.js';

export const ORIGIN = 'https://careers.afcons.com';
export const HOME = ORIGIN + '/';
export const SEARCH = ORIGIN + '/search/';
export const API = ORIGIN + '/tile-search-results/?q=&sortColumn=referencedate&sortDirection=desc&startrow=';
export const NATIVE_CONFIG = Object.freeze({ source: 'afconsinfrastructure', companyName: 'Afcons Infrastructure', origin: ORIGIN, companyToken: 'afconsinfr', nativeEmployer: 'Afcons Infrastructure Limited' });
const rolePath = /^\/job\/[^/]+\/([1-9]\d{5,15})\/$/;
const BANGLADESH = 'Bangladesh';
const BANGLADESH_WITH_INDIA_CODE = 'Bangladesh, Bangladesh, IN';
export function validateURL(value) {
  requireNative(typeof value === 'string', 'Invalid Afcons URL'); const url = new URL(value);
  requireNative(url.href === value && url.origin === ORIGIN && url.protocol === 'https:' && !url.username && !url.password && !url.hash, 'Unapproved Afcons origin/credentials');
  if (url.pathname === '/tile-search-results/') {
    const offset = url.searchParams.get('startrow');
    requireNative(/^\d{1,5}$/.test(offset || '') && Number(offset) >= 25 && Number(offset) <= 10000 && Number(offset) % 25 === 0 && value === API + Number(offset), 'Native tile search scope/offset changed');
  } else requireNative(!url.search && (url.pathname === '/' || url.pathname === '/search/' || rolePath.test(url.pathname)), 'Unapproved Afcons job/search/application read');
  return url;
}
const docOf = html => { const doc = document(html); requireNative(!doc.nodes(node => node.tag === 'base').length, 'Unexpected native base URL'); return doc; };
export function verifyHome(html) {
  const doc = docOf(html); verifyRmkCompanyToken(html, NATIVE_CONFIG);
  requireNative(doc.text(doc.root).includes('Afcons is a part of the Shapoorji Pallonji Group'), 'Native Afcons about identity changed');
  requireNative(doc.nodes(node => node.tag === 'a' && node.attrs.href === 'https://www.afcons.com/' && doc.text(node) === 'Corporate Site').length > 0, 'Native Afcons corporate backlink missing');
}
function field(doc, row, name, suffix = 'value') {
  const values = doc.nodes(node => node.attrs.id?.endsWith('-section-' + name + '-' + suffix), row).map(node => doc.text(node));
  requireNative(values.length && new Set(values).size === 1 && values[0], 'Missing/conflicting native tile field ' + name + '-' + suffix);
  return values[0];
}
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function listingDay(value) {
  const match = /^(\d{1,2}) ([A-Z][a-z]{2}|Sept) (\d{4})$/.exec(value || ''), month = months.indexOf(match?.[2] === 'Sept' ? 'Sep' : match?.[2]);
  requireNative(match && month >= 0, 'Unrecognized native listing Date label');
  const date = new Date(Date.UTC(Number(match[3]), month, Number(match[1])));
  requireNative(date.getUTCFullYear() === Number(match[3]) && date.getUTCMonth() === month && date.getUTCDate() === Number(match[1]), 'Invalid native listing calendar day');
  return date.toISOString().slice(0, 10);
}
export function parseLocation(value) {
  const parts = value.split(',').map(norm), code = parts.at(-1), country = nativeCountryName(code);
  requireNative(parts.length === 3 && parts.every(Boolean) && /^[A-Z]{2}$/.test(code) && country, 'Unrecognized native Afcons location');
  const [nativeLocalityLabel, nativeRegionLabel] = parts;
  if (value === BANGLADESH_WITH_INDIA_CODE) {
    return { countryCode: code, country: null, locationScope: 'country-code-conflict', nativeLocalityLabel, nativeRegionLabel };
  }
  for (const part of parts.slice(0, -1)) {
    const namedCountry = nativeCountryName(part);
    requireNative(!namedCountry || namedCountry === country, 'Native location country label conflicts with ISO country');
  }
  let locationScope = code === 'IN' ? 'india-city' : 'foreign';
  if (code === 'IN' && parts[0] === 'India') locationScope = 'india-wide';
  if (code === 'IN' && /\babroad\b/i.test(parts.slice(0, -1).join(' '))) locationScope = 'india-or-abroad';
  return { countryCode: code, country, locationScope, nativeLocalityLabel, nativeRegionLabel };
}
function parseTile(doc, tile, offset, position) {
  requireNative(tile.tag === 'li' && hasClass(tile, 'job-tile') && tile.attrs['data-row-index'] === String(offset + position + 1), 'Native tile row index/layout mismatch');
  const url = new URL(tile.attrs['data-url'], ORIGIN).href, identity = rolePath.exec(validateURL(url).pathname); requireNative(identity, 'Missing native public posting ID');
  const titles = doc.nodes(node => node.tag === 'a' && hasClass(node, 'jobTitle-link'), tile);
  requireNative(titles.length > 0, 'Missing native tile title'); const title = doc.text(titles[0]);
  requireNative(title && titles.every(node => doc.text(node) === title && new URL(node.attrs.href, ORIGIN).href === url), 'Conflicting responsive title/public ID');
  requireNative(field(doc, tile, 'facility', 'label') === 'Job Req ID', 'Native requisition label changed');
  const requisitionId = field(doc, tile, 'facility'), location = field(doc, tile, 'location'), dateLabel = field(doc, tile, 'date');
  requireNative(/^[1-9]\d*$/.test(requisitionId), 'Invalid native listing requisition');
  const geography = parseLocation(location);
  return { id: identity[1], jobId: identity[1], publicJobID: identity[1], requisitionId, title, url, sourceUrl: url, locations: [location], expectedLocationCount: 1,
    ...geography, countries: geography.country ? [geography.country] : [],
    nativeListingDateLabel: dateLabel, nativeListingDateDay: listingDay(dateLabel),
    nativeListingDateMeaning: 'native-generic-Date-label-publication-or-update-semantics-unknown', rawListingHTML: doc.outer(tile) };
}

const isHeading = node => /^h[1-6]$/.test(node.tag);
const onSiteEnvironments = [
  /^mostly (?:working at (?:the )?corporate office|office (?:indoor )?job)\b/i,
  /^(?:(?:working|work) in an office|normally work in offices|office job)\b/i,
  /^shall be stationed at (?:the )?head office\b/i,
  /^you will be posted on our project sites\b/i,
  /^(?:the|this) position is based on[- ]site\b/i,
];

function readWorkArrangement(description) {
  const doc = document(description);
  const headings = doc.nodes(node => isHeading(node) && /^work environment$/i.test(doc.text(node)));
  if (headings.length !== 1) return null;

  const [heading] = headings;
  const parent = doc.nodes(node => node.children.includes(heading))[0];
  // Afcons wraps the section heading and its body in separate blocks.
  const wrapped = parent.tag === 'div' && doc.text(parent) === doc.text(heading);
  const sectionStart = wrapped ? parent : heading;
  const container = wrapped ? doc.nodes(node => node.children.includes(parent))[0] : parent;
  const body = container.children.slice(container.children.indexOf(sectionStart) + 1)
    .find(node => typeof node === 'string' ? norm(node) : isHeading(node) || doc.text(node));
  if (!body || typeof body === 'string' || doc.nodes(isHeading, body).length) return null;

  const environment = doc.text(body);
  const explicit = explicitNativeWorkArrangement({ remoteStatus: environment });
  if (explicit) return explicit;
  if (/\b(?:remote(?:ly)?|hybrid)\b|\bwork from home\b/i.test(environment)) return null;
  return onSiteEnvironments.some(pattern => pattern.test(environment)) ? 'On-site' : null;
}

function readPlacementAssignments(description) {
  const doc = document(description);
  return doc.nodes(node => ['p', 'li'].includes(node.tag)).map(node => doc.text(node))
    .map(text => /^(?:(?:job|work|project)\s+)?(?:location|worksite)\s*[:–—-]\s*(.+)$/i.exec(text)?.[1]
      ?? /^(?:you (?:will|shall) be|(?:this|the) (?:role|position) (?:is|will be|shall be)) (?:based|posted|stationed|located) (?:in|at) (.+)$/i.exec(text)?.[1])
    .filter(Boolean).map(label => label.replace(/\.$/, ''));
}

function confirmsIndiaPlacementOption(row, fact, address) {
  const publishedLabels = [row.nativeLocalityLabel, row.nativeRegionLabel, address.addressLocality];
  if (!publishedLabels.every(label => INDIA_OR_ABROAD_LOCATION_REGEX.test(label))
    || matchesNonIndiaLocationMarker(row.title)) return false;
  return readPlacementAssignments(fact.nativeDescriptionHTML).every(label => INDIA_OR_ABROAD_LOCATION_REGEX.test(label)
    || (/^(?:.+,\s*)?India$/i.test(label) && !matchesNonIndiaLocationMarker(label)));
}

function excludeBangladeshWorksite(doc, row, fact, address) {
  const visibleLabels = [...new Set(doc.nodes(node => !node.inert && hasClass(node, 'jobGeoLocation')).map(doc.text))];
  requireNative(row.locations[0] === BANGLADESH_WITH_INDIA_CODE
    && visibleLabels.length === 1 && visibleLabels[0] === BANGLADESH_WITH_INDIA_CODE
    && address.addressLocality === BANGLADESH && address.addressRegion === 'Bang'
    && address.nativeCountryCode === 'IN' && !address.postalCode && !address.streetAddress,
  'Afcons Bangladesh worksite does not reconcile with the country-code conflict');
  requireNative(readPlacementAssignments(fact.nativeDescriptionHTML).every(label => label === BANGLADESH_WITH_INDIA_CODE
    || (/^(?:.+,\s*)?Bangladesh$/i.test(label) && !/\bIndia\b/i.test(label))),
  'Afcons Bangladesh worksite conflicts with the role description');
  return { excluded: true, reason: 'native-bangladesh-worksite-corroborated',
    publicId: row.jobId, requisitionId: row.requisitionId, sourceUrl: row.sourceUrl, worksiteCountry: BANGLADESH,
    nativeListingLocation: row.locations[0], nativeVisibleLocation: visibleLabels[0], nativeAddresses: fact.nativeLocations };
}

export function parseDetail(html, row) {
  const doc = docOf(html), fact = parseNativeRole(html, row, NATIVE_CONFIG);
  const countryCodeConflict = row.locationScope === 'country-code-conflict';
  if (fact.excluded) {
    requireNative(!countryCodeConflict || fact.reason === 'native-visible-source-closed',
      'Afcons role detail did not resolve the country-code conflict');
    return fact;
  }
  requireNative(fact.sourceDetailComplete === true, 'Missing complete native role description');
  requireNative(fact.nativeDatePosted && fact.postingDate, 'Missing native source publication evidence');
  const application = new URL(fact.applyUrl); requireNative(!application.hash && application.search === '?locale=en_US', 'Native application query changed');
  const nativeAddress = oneNative(fact.nativeLocations, 'native Afcons address');
  if (countryCodeConflict) return excludeBangladeshWorksite(doc, row, fact, nativeAddress);
  const placementOption = row.locationScope === 'india-or-abroad', countryOnly = row.locationScope === 'india-wide';
  requireNative(placementOption || countryOnly || row.locationScope === 'india-city', 'Unqualified native India location scope');
  requireNative(nativeAddress.nativeCountryCode === 'IN', 'Native role lacks typed India country');
  if (placementOption) {
    if (!confirmsIndiaPlacementOption(row, fact, nativeAddress)) throw Object.assign(
      Error('Afcons India-or-abroad placement is unresolved or carries a more specific foreign assignment'),
      { code: 'NATIVE_SCOPE_UNKNOWN', incompleteScope: true });
  } else if (countryOnly) requireNative(nativeAddress.addressLocality === 'India', 'Native country-wide locality disagrees');
  else requireNative([nativeAddress.addressLocality, nativeAddress.addressRegion, nativeAddress.nativeCountryCode, nativeAddress.postalCode].filter(Boolean).join(', ') === row.locations[0], 'Native India city/state/postal labels disagree');
  const countryLocation = INDIA_WIDE_LOCATION_REGEX.test(row.nativeRegionLabel) ? INDIA_WIDE_LOCATION_LABEL : 'India';
  const location = placementOption ? INDIA_OR_ABROAD_LOCATION_LABEL : countryOnly ? countryLocation : fact.location;
  return { ...fact, id: row.requisitionId, jobId: row.requisitionId, requisitionId: row.requisitionId,
    nativeDetailRequisitionID: fact.requisitionId, nativeRequisitionEvidence: 'explicit-native-listing-Job-Req-ID;detail-field-unavailable',
    city: countryOnly || placementOption ? null : fact.city, location, locations: [location],
    nativeIndiaLocationGranularity: placementOption ? 'india-or-abroad' : countryOnly ? 'country-only' : 'city',
    nativeRegionLabelMeaningKnown: !countryOnly && !placementOption,
    ...(placementOption ? { state: null, sourceCountryScopeUnresolved: true } : {}),
    sourceRemoteStatusUnresolved: true, remoteStatus: readWorkArrangement(fact.nativeDescriptionHTML),
    nativeListingRecord: row, nativeListingDateDay: row.nativeListingDateDay, nativeListingDateMeaning: row.nativeListingDateMeaning,
    nativeVisibleGenericDateLabels: doc.nodes(node => hasClass(node, 'jobDate')).map(node => doc.text(node)),
    lifecycleCleanupAllowed: false, publicEligibility: null, applicationVisited: false };
}
export function createSourceConfig() {
  let model = null;
  return { source: 'afconsinfrastructure', companyName: 'Afcons Infrastructure', boardURL: SEARCH, validateURL, handoffs: [{ url: HOME, verify: verifyHome }],
    recheckAllListingPages: true, allowPartialOnClosingFailure: true,
    parseListing: (html, url) => { const page = parseNativeTilePage(html, url, model, { validateURL, nativeConfig: NATIVE_CONFIG, apiPrefix: API, parseTile }); if (!model) model = page.model; return page; },
    parseDetail, candidateForIndia: row => row.countryCode === 'IN', sameReadIdentity: (left, right) => validateURL(left).href === validateURL(right).href,
    pageFingerprint: page => JSON.stringify({ total: page.reportedTotal, records: page.records.map(row => [row.id, row.requisitionId, row.title, row.locations, row.nativeListingDateLabel]), errors: page.errors }),
  };
}
