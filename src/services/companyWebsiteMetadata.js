import { decodeHTML } from 'entities';
import { fetchPublic } from '../jobVerification/safeFetch.js';
import { companyProfileHostname, companyWebsiteRoot, isCompanyWebsiteEvidence, isSharedHiringHost } from './companyProfileIdentity.js';

const clean = (value, max = 1600) => decodeHTML(String(value || '').replace(/<[^>]*>/g, ' '))
  .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const attribute = (tag, key) => {
  const match = tag.match(new RegExp(`(?:^|\\s)${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? '';
};

export function extractCompanyWebsiteMetadata(html) {
  const descriptions = [];
  for (const tag of html.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []) {
    if (!/^(?:description|og:description|twitter:description)$/i.test(attribute(tag, 'name') || attribute(tag, 'property'))) continue;
    const value = clean(attribute(tag, 'content'));
    if (value && !descriptions.includes(value) && descriptions.length < 3) descriptions.push(value);
  }
  const industries = [];
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const value = JSON.parse(match[1]);
      const entries = [value].flat().flatMap(entry => entry?.['@graph'] || [entry]);
      for (const entry of entries.slice(0, 50)) {
        if (![entry?.['@type']].flat().some(type => /^(?:Organization|Corporation|LocalBusiness)$/i.test(type))) continue;
        industries.push(...[entry.industry].flat().filter(item => typeof item === 'string').map(item => clean(item, 150)));
      }
    } catch { /* Malformed structured metadata is not evidence. */ }
  }
  return { title: clean(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1], 400),
    description: descriptions.join('. '), industries: [...new Set(industries)].slice(0, 10) };
}

export async function fetchCompanyWebsiteMetadata(domain, { fetchPage = fetchPublic, signal, timeoutMs = 8000 } = {}) {
  const host = companyProfileHostname(domain);
  if (!host || isSharedHiringHost(host)) return null;
  const response = await fetchPage(`https://${companyWebsiteRoot(host)}/`, {
    signal, timeoutMs, maxBytes: 2_000_000, maxRedirects: 4, accept: 'text/html,application/xhtml+xml',
  });
  if (response.status !== 200 || !/html/i.test(response.headers?.['content-type'] || '')
    || !isCompanyWebsiteEvidence(domain, response.url)) return null;
  return { ...extractCompanyWebsiteMetadata(response.body), sourceUrl: response.url };
}
