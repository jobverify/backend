import { createFirstPartyHTMLScraper } from '../../scraper-support/shared/firstPartyHtmlJobs.js';
import { CONFIG, individualLocalities } from './parser.js';
import { nativePostingJobs } from '../../scraper-support/shared/nativeJobPosting.js';
export function projectJobs(result) {
  return nativePostingJobs(result, CONFIG).map(job => {
    const india = job.nativeCountryAddresses.filter(address => address.country === 'India');
    const localities = india.map(address => individualLocalities(address.raw.addressLocality));
    if (localities.some(cities => cities.length > 1)) {
      job.city = null;
      job.locations = [...new Set(localities.flat().map(city => city + ', India'))];
      job.nativeLocationProjection = 'Explicit source-listed locality components; raw grouped address/postal fields preserved without assigning postal codes to cities.';
    } else if (india.length === 1 && localities[0][0] !== india[0].raw.addressLocality) {
      job.city = localities[0][0];
      job.location = [job.city, india[0].raw.addressRegion, 'India'].filter(Boolean).join(', ');
    }
    return job;
  });
}
const scraper = createFirstPartyHTMLScraper({ ...CONFIG, projectJobs });
export const collect = scraper.collect;
export const runNative = scraper.run;
