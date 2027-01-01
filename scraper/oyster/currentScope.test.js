import assert from 'node:assert/strict'
import test from 'node:test'
import { attachInventoryEvidence, isVerifiedEmptyEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { classifyOysterRole, qualifyOysterInventory } from './currentScope.js'

function role(id, description, overrides = {}) {
  return {
    title: 'Account Manager', jobId: id, country: null,
    sourceNativeRoleDetail: { bound: true }, sourceCurrentNativeRoleQualified: true,
    sourceNativePosting: { isListed: true, descriptionHtml: description },
    sourceNativeAPIRecord: { id, isListed: true }, sourceNativeBoardRecord: { id },
    sourceNativeCountryCodes: ['United States'], sourceNativeCountryEvidence: {},
    ...overrides,
  }
}

const residency = requirement => '<p><strong>Location:</strong> Fully remote. This role requires you to be based within ' + requirement + '.</p>'

test('Oyster qualifies explicit residence requirements, including written UTC ranges', () => {
  for (const requirement of ['the EMEA or AMER regions', 'UTC−6 to UTC+3', '+4 / -4 UTC', '-3 / - 8 UTC',
    'Latin American time zone (UTC−3 to UTC−6) (Colombia, Mexico or Peru) with the required right-to-work status']) {
    assert.equal(classifyOysterRole(role('a', residency(requirement))).scope, 'outside-india', requirement)
  }
  for (const requirement of ['EMEA or APAC', 'UTC+4 to UTC+5:30', 'UTC+0 to UTC+8', '+4 / -4', 'the EMEA region preferred']) {
    assert.equal(classifyOysterRole(role('b', residency(requirement))).scope, 'unresolved', requirement)
  }
  assert.equal(classifyOysterRole(role('c', '<p>Location: Remote. You must overlap with UTC+2 working hours.</p>')).scope, 'unresolved')
  assert.equal(classifyOysterRole(role('d', residency('UTC−5 to UTC+3'), { sourceNativeCountryCodes: ['India'] })).scope, 'unresolved')
})

test('Oyster keeps talent intake separate from advertised vacancies', () => {
  const title = 'Oyster Talent Community Sign Up'
  const intake = role('intake', '<p>Join our Talent Community to be considered for future opportunities.</p>', { title })
  assert.equal(classifyOysterRole(intake).scope, 'talent-community')
  assert.equal(classifyOysterRole(role('unknown', '<p>Apply now.</p>', { title })).scope, 'unresolved')
})

test('Oyster requires the same authoritative board and feed at both ends before verifying an India zero', () => {
  const vacancy = role('a', residency('North America'))
  const discovered = attachInventoryEvidence([vacancy], {
    status: 'discovery-only', firstParty: true, listingComplete: false, pagesFetched: 7,
    surface: 'https://jobs.ashbyhq.com/oyster', verifiedAt: '2026-12-29T20:00:00Z',
  })
  const audit = {
    openingCompany: { qualified: true }, closingCompany: { qualified: true }, issues: [],
    openingBoard: { jobBoard: { jobPostings: [vacancy.sourceNativeBoardRecord] } },
    openingFeed: { jobs: [vacancy.sourceNativeAPIRecord] }, observations: [vacancy],
  }
  audit.closingBoard = structuredClone(audit.openingBoard)
  audit.closingFeed = structuredClone(audit.openingFeed)
  Object.defineProperty(discovered, 'sourceAudit', { value: audit })

  const jobs = qualifyOysterInventory(discovered)
  assert.equal(jobs.length, 0)
  assert.equal(isVerifiedEmptyEvidence(readInventoryEvidence(jobs)), true)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.verifiedPublicVacancyCount, 1)

  audit.closingFeed.jobs = []
  assert.equal(readInventoryEvidence(qualifyOysterInventory(discovered)).status, 'coverage-gap')
})
