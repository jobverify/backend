import { createGreenhousePairScraper } from '../../scraper-support/shared/greenhousePairNative20261027.js'
export const CURRENT_DUTCHIE_PROFILE = {
  source: 'dutchie', companyName: 'Dutchie', boardToken: 'thedutchie',
  companyCareerPage: 'https://dutchie.com/business/careers',
  currentPublicDeclaration: {
    url: 'https://api.greenhouse.io/v1/boards/thedutchie/departments?content=true',
    bytes: 4844,
    sha256: 'e086e4960aaeba065c1dcf80d440aa4e6a28218976fdf68f3cde5a1c2cdddec9',
  },
}
export const run = options => createGreenhousePairScraper(CURRENT_DUTCHIE_PROFILE).run(options)
