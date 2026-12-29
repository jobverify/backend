import assert from 'node:assert/strict'
import test from 'node:test'
import { ENGLISH_INVENTORY_URL, FRENCH_INVENTORY_URL, collectSocieteGenerale } from './nativeInventory.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const origin = 'https://careers.societegenerale.com'
const id = '2016'
const roleUrl = `${origin}/en/job-offers/lead-expert-${id}-en`
const application = `https://fa-erng-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/${id}/?utm_medium=jobshare&utm_source=External+Job+Share`
const state = locale => ({ path: { currentLanguage: locale, currentPath: 'Technical/toutes-les-offres' }, quantum: {
  all_offers: { [id]: { city: 'IND_A37', country: 'IND', region: '' } },
  quantum_filters: {
    refLocation: { id: { IND: { en: 'India', fr: 'Inde' }, IND_A37: { en: 'Bangalore', fr: 'Bangalore' } },
      en: { India: { id: 'IND', count: 1 } }, fr: { Inde: { id: 'IND', count: 1 } } },
    refContrat: { id: { STANDARD: { en: 'Permanent contract', fr: 'CDI' } },
      en: { 'Permanent contract': { id: 'STANDARD', count: 1 } }, fr: { CDI: { id: 'STANDARD', count: 1 } } },
  },
} })
const page = (url, locale) => `<meta property="og:url" content="${url}">
<script type="application/json" data-drupal-selector="drupal-settings-json">${JSON.stringify(state(locale))}</script>
<main><strong>${locale === 'en' ? 1 : 0}</strong> offre(s)
${locale === 'en' ? `<div data-offer-id="${id}"><a href="${roleUrl}">Lead Expert</a>
<span>Bangalore, India</span><span>Permanent contract</span><span>Risks</span></div>` : ''}</main>`

const sections = ['job-detail-description', 'job-detail-profile', 'job-detail-group']
const paragraphs = ['Lead operational risk reviews.', 'Experience leading evidence reviews.', 'Build cross-functional reporting.']
const fields = { offer_ref: id, country_id: 'IND', localisation_id: 'IND_A37', page_title: 'Lead Expert',
  contract_type_id: 'STANDARD', publication_date: '2026-12-28T12:00:00Z' }
const detail = (nativeApply = application, visibleApply = nativeApply, attributes = '') => `<meta property="og:url" content="${roleUrl}">
<script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', title: 'Lead Expert - Risks - Bangalore, India',
  identifier: { value: id }, hiringOrganization: { name: 'Societe Generale', sameAs: origin },
  jobLocation: { address: { addressCountry: 'India', addressLocality: 'Bangalore' } },
  description: paragraphs.join(' '), employmentType: 'Permanent contract', datePosted: '2026-12-28' })}</script>
<main id="offer-${id}-en"><h1 id="offerTitle">Lead Expert</h1>
<div id="crawl_data">${Object.entries({ ...fields, taleo_url: nativeApply }).map(([key, value]) =>
  `<span id="${key}" data-value="${value.replaceAll('&', '&amp;')}"></span>`).join('')}</div>
${sections.map((section, index) => `<section id="${section}">${paragraphs[index]}</section>`).join('')}
<a class="btnApply" ${attributes} href="${visibleApply.replaceAll('&', '&amp;')}">Apply</a></main>`

const acquire = html => collectSocieteGenerale({ maxRequests: 5, detailConcurrency: 1, fetchText: async url => {
  const native = new Map([[ENGLISH_INVENTORY_URL, page(ENGLISH_INVENTORY_URL, 'en')],
    [FRENCH_INVENTORY_URL, page(FRENCH_INVENTORY_URL, 'fr')], [roleUrl, html]])
  assert(native.has(url), `Unexpected public read ${url}`)
  return { status: 200, url, html: native.get(url) }
} })

test('a shorter numeric SocGen ID with the matching active Oracle handoff survives full proof', async () => {
  const jobs = await acquire(detail())
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, id)
  assert.equal(jobs[0].applyUrl, application)
  assert.equal(jobs[0].atsPlatform, 'oracle-cloud')
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
})

test('Oracle handoffs with a different ID, tenant, or inactive employer anchor remain unqualified', async () => {
  const anotherId = application.replace(`/job/${id}/`, '/job/2330/')
  const anotherTenant = application.replace('fa-erng-saasfaprod1', 'fa-example')
  for (const html of [detail(anotherId), detail(anotherTenant), detail(application, anotherId), detail(application, application, 'hidden')]) {
    const jobs = await acquire(html)
    assert.equal(jobs.length, 0)
    assert.match(readInventoryEvidence(jobs).reason, /detail-apply-identity-unresolved/)
  }
})
