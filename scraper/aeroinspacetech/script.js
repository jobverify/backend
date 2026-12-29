import { HOMEPAGE_URL, runCurrentAeroin } from './currentPublisher20261229.js'

export { HOMEPAGE_URL }

const OFFICIAL_TITLE_PATTERN = /<title>\s*Aeroin\s+SpaceTech\s+Private\s+Limited\s*<\/title>/i
const OFFICIAL_BRAND_PATTERN = /Aeroin\s+SpaceTech/i
const OFFICIAL_SBRL_PATTERN = /Stratospheric\s+Balloon\s+Rocket\s+Launcher/i
const OFFICIAL_CONTACT_PATTERN = /info@aeroin\.space/i
const PUBLIC_LISTING_PATTERN = /<(?:article|li|div)[^>]+(?:job[-\s_]?(?:card|listing|result)|current[-\s_]?opening)[^>]*>|\b(?:open\s+positions?|current\s+openings?|job\s+openings?)\b|<a[^>]+href=["'][^"']*\/(?:jobs?|careers?)(?:\/|["'])[^>]*>[^<]*(?:apply|view|details)/i

export const hasOfficialSiteSignal = (html) => {
  const page = String(html ?? '')

  return OFFICIAL_TITLE_PATTERN.test(page)
    && OFFICIAL_BRAND_PATTERN.test(page)
    && OFFICIAL_SBRL_PATTERN.test(page)
    && OFFICIAL_CONTACT_PATTERN.test(page)
}

export const pageExposesPublicJobListings = (html) => PUBLIC_LISTING_PATTERN.test(String(html ?? ''))

export const createAeroinSpaceTechScraper = () => ({
  async run(options = {}) {
    const {fetchText}=options
    if(!fetchText||options.fetchImpl)return runCurrentAeroin(options)
    const homepageHtml = await fetchText(HOMEPAGE_URL)

    if (!hasOfficialSiteSignal(homepageHtml)) {
      throw new Error('Aeroin SpaceTech official site no longer matches the verified public surface')
    }

    if (pageExposesPublicJobListings(homepageHtml)) {
      throw new Error('Aeroin SpaceTech official site now exposes public job listings and needs a structured scraper')
    }

    return []
  },
})

export const run = async (options = {}) => createAeroinSpaceTechScraper().run(options)
