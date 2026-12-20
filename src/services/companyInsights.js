import { BUSINESS_MODELS, COMPANY_INDUSTRIES, COMPANY_PROFILES, COMPANY_PROFILES_REVIEWED_AT } from '../data/companyProfiles.js';
import { getValidIndiaCityForJob, PUBLIC_JOB_ALLOWED_CITIES } from '../utils/publicJobLocationScope.js';
import websiteProfiles from '../data/companyWebsiteProfiles.json' with { type: 'json' };
import { inferCompanyProfile, normalizeCompanyProfileName } from './companyProfileRules.js';
import { companyProfileHostname, companyHostMatches, companyWebsiteRoot, isSharedHiringHost } from './companyProfileIdentity.js';

const normalizeName = value => String(value || '').normalize('NFKC').trim().toLocaleLowerCase('en').replace(/\s+/g, ' ');
const names = new Map(COMPANY_PROFILES.flatMap(profile => profile.names.map(name => [normalizeCompanyProfileName(name), profile])));
const domains = COMPANY_PROFILES.flatMap(profile => profile.domains.map(domain => ({ domain, profile })));
const websiteByDomain = new Map(websiteProfiles.map(profile => [profile.domain, profile]));
// Extra recorded Indian cities beyond the legacy UI vocabulary. Keep this a
// controlled list: country confirmation alone also admits state/office labels.
const hiringCityLabels = new Map([
  ...PUBLIC_JOB_ALLOWED_CITIES,
  'Hosur', 'Gandhinagar', 'Mohali', 'Udaipur', 'Dehradun', 'Hubli', 'Kanpur',
  'Ambala', 'Dahej', 'Mundra', 'Panoli', 'Rajkot', 'Sri City', 'Barmer',
  'Bhilai', 'Bhuj', 'Chittoor', 'Cuttack', 'Jabalpur', 'Jamnagar', 'Haldia',
  'Haridwar', 'Roorkee', 'Ranchi', 'Sagar', 'Singrauli', 'Sriperumbudur',
  'Thiruvallur', 'Udupi', 'Vapi', 'Manesar', 'Bawal', 'Bahadurgarh',
].map(city => [normalizeName(city), city]));
const unknown = reason => ({
  businessModel: { id: 'unclassified', label: BUSINESS_MODELS.unclassified },
  industry: { id: 'unclassified', label: COMPANY_INDUSTRIES.unclassified },
  sourceUrl: null,
  reviewedAt: null,
  method: null,
  ...(reason ? { reason } : {}),
});

const profileClassification = (profile, method) => ({
  businessModel: { id: profile.businessModel, label: BUSINESS_MODELS[profile.businessModel] },
  industry: { id: profile.industry, label: COMPANY_INDUSTRIES[profile.industry] },
  sourceUrl: profile.sourceUrl || null,
  reviewedAt: method === 'catalog' ? COMPANY_PROFILES_REVIEWED_AT : null,
  method,
  ...(profile.checkedAt ? { assessedAt: profile.checkedAt } : {}),
  ...(profile.rules ? { rules: profile.rules } : {}),
});

export function classifyCompany(company = {}) {
  const matches = new Set();
  const byName = names.get(normalizeCompanyProfileName(company.name));
  if (byName) matches.add(byName);
  const hosts = (Array.isArray(company.domains) ? company.domains : [company.domain]).map(companyProfileHostname).filter(Boolean);
  for (const host of hosts) {
    if (isSharedHiringHost(host)) continue;
    if (byName?.parentDomains?.some(domain => companyHostMatches(host, domain))) continue;
    // Prefer the most specific owned domain, and require a DNS label boundary.
    const match = domains.filter(row => companyHostMatches(host, row.domain))
      .sort((a, b) => b.domain.length - a.domain.length)[0];
    if (match) matches.add(match.profile);
  }
  if (matches.size > 1) return unknown('conflicting-identities');
  if (matches.size === 1) return profileClassification([...matches][0], 'catalog');

  const inferred = hosts.filter(host => !isSharedHiringHost(host))
    .map(host => websiteByDomain.get(companyWebsiteRoot(host))).filter(Boolean);
  if (inferred.length) {
    if (new Set(inferred.map(profile => `${profile.businessModel}:${profile.industry}`)).size > 1) return unknown('conflicting-website-evidence');
    return profileClassification(inferred[0], 'website-rules');
  }
  const nameEvidence = inferCompanyProfile({ name: company.name });
  return nameEvidence.businessModel === 'unclassified' ? unknown() : profileClassification(nameEvidence, 'name-rules');
}

export function getCompanyHiringCities(company = {}) {
  const cities = (Array.isArray(company.hiringCities) ? company.hiringCities : [])
    .map(value => typeof value === 'string' ? { city: value } : value)
    .filter(value => value && typeof value.city === 'string')
    .map(value => {
      const city = getValidIndiaCityForJob({ city: value.city, country: value.country });
      // The visibility helper falls back to Remote for India-only evidence.
      // A hiring-city count needs an actual remote label, not just a country.
      if (city && /\b(?:remote|off[\s-]?site)\b/i.test(value.city)
        && getValidIndiaCityForJob({ city: value.city }) === 'Remote') return 'Remote';
      return city === 'Remote' ? null : hiringCityLabels.get(normalizeName(city)) || null;
    })
    .filter(Boolean)
    .map(city => ({ Bangalore: 'Bengaluru', Gurgaon: 'Gurugram' })[city] || city);
  return [...new Set(cities)].sort((a, b) => a.localeCompare(b, 'en'));
}

export function enrichCompanyInsights(company) {
  return { ...company, classification: classifyCompany(company), insightCities: getCompanyHiringCities(company) };
}

const classificationOf = company => company.classification || classifyCompany(company);
const citiesOf = company => company.insightCities || getCompanyHiringCities(company);

export function matchesCompanyFilters(company, { businessModel = '', industry = '', location = '' } = {}) {
  const classification = classificationOf(company);
  const cities = citiesOf(company);
  return (!businessModel || classification.businessModel.id === businessModel)
    && (!industry || classification.industry.id === industry)
    && (!location || (location === 'unspecified' ? cities.length === 0 : cities.includes(location)));
}

export function buildCompanyInsights(companies = []) {
  const models = new Map();
  const industries = new Map();
  const locations = new Map();
  let classifiedCompanies = 0;
  let totalOpenings = 0;
  let locatedCompanies = 0;
  const increment = (map, id, label) => {
    const row = map.get(id) || { id, label, count: 0 };
    row.count += 1;
    map.set(id, row);
  };
  for (const company of companies) {
    const classification = classificationOf(company);
    const cities = citiesOf(company);
    totalOpenings += Math.max(0, Number(company.activeJobCount) || 0);
    if (classification.businessModel.id !== 'unclassified') classifiedCompanies += 1;
    if (cities.length) locatedCompanies += 1;
    increment(models, classification.businessModel.id, classification.businessModel.label);
    increment(industries, classification.industry.id, classification.industry.label);
    for (const city of cities) increment(locations, city, city);
    if (!cities.length) increment(locations, 'unspecified', 'Not specified');
  }
  const rank = map => [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'en'));
  return {
    totalCompanies: companies.length,
    totalOpenings,
    classifiedCompanies,
    locatedCompanies,
    businessModels: rank(models),
    industries: rank(industries),
    locations: rank(locations),
    generatedAt: new Date().toISOString(),
    classificationsReviewedAt: COMPANY_PROFILES_REVIEWED_AT,
  };
}
