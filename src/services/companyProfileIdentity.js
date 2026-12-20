const SHARED_HIRING_DOMAINS = [
  'oraclecloud.com', 'myworkdayjobs.com', 'myworkdaysite.com', 'greenhouse.io', 'greenhouse.com',
  'lever.co', 'workable.com', 'smartrecruiters.com', 'successfactors.com', 'successfactorsjobs.com',
  'icims.com', 'keka.com', 'zohorecruit.com', 'zohorecruit.in', 'zohorecruit.eu',
  'recruitcrm.io', 'recruiterbox.com', 'darwinbox.com', 'darwinbox.in', 'peoplestrong.com',
  'ripplehire.com', 'freshteam.com', 'avature.net', 'applytojob.com', 'bamboohr.com',
  'ashbyhq.com', 'breezy.hr', 'recruitee.com', 'teamtailor.com', 'jobvite.com',
  'iimjobs.com', 'naukri.com', 'linkedin.com', 'indeed.com', 'arbeitsagentur.de',
  'recruiterflow.com', 'paylocity.com', 'eightfold.ai', 'taleo.net', 'jobs2web.com',
  'dayforcehcm.com', 'dayforce.com', 'ultipro.com', 'ukg.com', 'ukg.net', 'adp.com',
  'csod.com', 'hirebridge.com', 'pinpointhq.com', 'hiringroom.com', 'manatal.com',
  'github.io', 'pages.dev', 'netlify.app', 'vercel.app',
];

export function companyProfileHostname(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    const host = url.hostname.replace(/^www\./, '').replace(/\.$/, '');
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port
      || host.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)) return null;
    return host;
  } catch { return null; }
}

export const companyHostMatches = (host, domain) => host === domain || host.endsWith(`.${domain}`);
export const isSharedHiringHost = host => !host || SHARED_HIRING_DOMAINS.some(domain => companyHostMatches(host, domain));

// Used only to compare already validated company source identities. Shared
// hosting/ATS providers are excluded separately, before accepting any evidence.
export function companyWebsiteRoot(host) {
  const parts = host.split('.');
  const countrySuffix = parts.at(-1).length === 2 && /^(?:co|com|net|org|ac|gov|edu)$/.test(parts.at(-2));
  return parts.slice(countrySuffix ? -3 : -2).join('.');
}

export function isCompanyWebsiteEvidence(domain, sourceUrl) {
  const expected = companyProfileHostname(domain);
  const actual = companyProfileHostname(sourceUrl);
  return Boolean(expected && actual && !isSharedHiringHost(expected) && !isSharedHiringHost(actual)
    && companyWebsiteRoot(expected) === companyWebsiteRoot(actual));
}
