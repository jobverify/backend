import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COMPANY_PROFILE_RULES_VERSION, inferCompanyProfile } from '../src/services/companyProfileRules.js';
import { companyProfileHostname, companyWebsiteRoot, isCompanyWebsiteEvidence } from '../src/services/companyProfileIdentity.js';

export const COMPANY_PROFILE_RULE_VERSION = COMPANY_PROFILE_RULES_VERSION;

// Input records contain company-owned page title/description/structured industry
// metadata, sourceUrl, fetchedAt and the original company domain. The browser
// never fetches these sites. Only the bounded classification facts are shipped.
export function buildCompanyWebsiteProfiles(records) {
  const profiles = new Map();
  const conflicts = new Set();
  for (const record of records) {
    if (record.error || !isCompanyWebsiteEvidence(record.domain, record.sourceUrl)) continue;
    const result = inferCompanyProfile({
      name: record.name, title: record.title || '',
      description: (record.descriptions || []).join('. '), industries: record.industries || [],
    });
    if (result.method !== 'website-rules' || result.businessModel === 'unclassified') continue;
    const domain = companyWebsiteRoot(companyProfileHostname(record.domain));
    const previous = profiles.get(domain);
    if (previous && (previous.businessModel !== result.businessModel || previous.industry !== result.industry)) {
      conflicts.add(domain);
      continue;
    }
    profiles.set(domain, {
      domain, businessModel: result.businessModel, industry: result.industry,
      sourceUrl: record.sourceUrl, checkedAt: record.fetchedAt,
      method: result.method, rules: result.rules, ruleVersion: COMPANY_PROFILE_RULE_VERSION,
    });
  }
  return [...profiles.values()].filter(profile => !conflicts.has(profile.domain)).sort((a, b) => a.domain.localeCompare(b.domain));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const input = process.argv[process.argv.indexOf('--input') + 1];
  if (!process.argv.includes('--input') || !input) throw new Error('Usage: node scripts/buildCompanyWebsiteProfiles.js --input <official-website-metadata.json> [--output <profiles.json>]');
  const output = process.argv.includes('--output')
    ? resolve(process.argv[process.argv.indexOf('--output') + 1])
    : fileURLToPath(new URL('../src/data/companyWebsiteProfiles.json', import.meta.url));
  const profiles = buildCompanyWebsiteProfiles(JSON.parse(readFileSync(resolve(input), 'utf8')));
  writeFileSync(output, `${JSON.stringify(profiles, null, 2)}\n`);
  console.log(JSON.stringify({ profiles: profiles.length, output }));
}
