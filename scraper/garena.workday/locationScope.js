import { extractActiveDescription } from '../../scraper-support/utils/activeNativeHtml.js';
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js';

const CITIES = Object.freeze({
  bangalore: 'India',
  bangkok: 'Thailand',
  bengaluru: 'India',
  casablanca: 'Morocco',
  dhaka: 'Bangladesh',
  hanoi: 'Vietnam',
  'ho chi minh city': 'Vietnam',
  istanbul: 'Türkiye',
  jakarta: 'Indonesia',
  karachi: 'Pakistan',
  manila: 'Philippines',
  seoul: 'South Korea',
  tokyo: 'Japan',
});

const normalized = value => value.trim().replace(/\s+/g, ' ').toLowerCase();

export function listedLocations(labels) {
  return labels.map(label => {
    const key = normalized(label);
    return { label, country: Object.hasOwn(CITIES, key) ? CITIES[key] : nativeLocationCountryName(label) };
  });
}

export const isOutsideIndia = locations => locations.length > 0
  && locations.every(location => location.country && location.country !== 'India');

export function roleLocationScope(fact, locations) {
  const description = [fact.nativeJobDescriptionHTML, fact.nativeJobRequirementsHTML]
    .map(extractActiveDescription).filter(Boolean).join(' ');
  const role = '(?:(?:full|part)[ -]time )?(?:position|role)';
  const assignment = new RegExp('\\b(?:(?:this|the) ' + role + ' (?:is|will be)|this is an? ' + role
    + ') (?:based|located) in ([^.,;]{1,90}?)(?= (?:and|with|on)\\b|[.,;]|$)', 'giu');
  const worksiteClaims = [...description.matchAll(assignment)].map(match => match[1].trim());
  const worksiteCountries = listedLocations(worksiteClaims).map(location => location.country);
  const worksiteIndia = worksiteCountries.includes('India');
  const worksiteForeign = worksiteCountries.some(country => country && country !== 'India')
    || worksiteClaims.some(claim => normalized(claim) === 'europe');
  const indiaLocations = locations.filter(location => location.country === 'India').map(location => location.label);

  if ((indiaLocations.length || worksiteIndia) && worksiteForeign) return { state: 'unresolved', worksiteClaims };
  if (worksiteIndia && isOutsideIndia(locations)) return { state: 'unresolved', worksiteClaims };
  if (indiaLocations.length || worksiteIndia) {
    return { state: 'india', indiaLocations: indiaLocations.length ? indiaLocations : worksiteClaims.filter((_, index) => worksiteCountries[index] === 'India'), worksiteClaims };
  }
  if (worksiteForeign && worksiteClaims.every((claim, index) => worksiteCountries[index] || normalized(claim) === 'europe')) {
    return { state: 'outside-india', worksiteClaims };
  }
  return { state: 'unresolved', worksiteClaims };
}
