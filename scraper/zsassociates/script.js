import { createJibeScraper } from '../../scraper-support/shared/jibe.js'
import { currentZSReader } from './currentRead20261219.js'

export const createZSAssociatesScraper = (options = {}) => {
 const scraper = createJibeScraper({
  source: 'zsassociates',
  companyName: 'ZS Associates',
  baseUrl: 'https://jobs.zs.com',
  query: {
    country: 'India',
    internal: 'false',
    separator: '|',
    facetField: 'country|tags4|tags',
  },
  ...options,
 })
 return {
  async run(runOptions = {}) {
   if (runOptions.fetchJson) return scraper.run(runOptions)
   const reader = currentZSReader(runOptions)
   try {
    const jobs = await scraper.run({...runOptions, fetchJson: url => reader.read(url)})
    reader.check()
    return jobs
   } finally { reader.close() }
  },
 }
}

export const run = (options = {}) => createZSAssociatesScraper().run(options)

