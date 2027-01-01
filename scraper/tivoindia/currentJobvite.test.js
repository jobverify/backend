import assert from 'node:assert/strict'
import test from 'node:test'
import { BOARD, readTiVoRole } from './currentJobvite.js'

const role = { id: 'abcDEFGH', req: '6985', title: 'Software Engineer', location: 'Bangalore, Karnataka', url: BOARD + '/job/abcDEFGH' }
const description = '<p>Develop the video player and operate its production services.</p>'
const address = { '@type': 'PostalAddress', addressLocality: 'Bangalore', addressRegion: 'Karnataka', addressCountry: 'India' }
function rolePage({
  employer = 'Xperi', id = role.id, jsonDescription = description,
  visibleDescription = jsonDescription, worksite = address, apply = role.url + '/apply',
} = {}) {
  const posting = {
    '@context': 'https://schema.org', '@type': 'JobPosting', identifier: id, title: role.title,
    hiringOrganization: employer, jobLocation: [{ '@type': 'Place', address: worksite }],
    datePosted: '2026-12-24', description: jsonDescription,
  }
  return '<html><head><script type="application/ld+json">' + JSON.stringify(posting) + '</script></head><body>'
    + '<h2 class="jv-header">' + role.title + '</h2>'
    + '<p class="jv-job-detail-meta">Engineering Bangalore, Karnataka (Req. #6985)</p>'
    + '<div class="jv-job-detail-description"><h3>Description</h3>' + visibleDescription + '</div>'
    + '<a href="' + apply + '">Apply</a></body></html>'
}

test('TiVo India does not attribute an Xperi vacancy to the TiVo brand based on description text', () => {
  const detail = readTiVoRole(rolePage({ jsonDescription: '<p>Work across products including TiVo and DTS.</p>' }), role)
  assert.equal(detail.organization, 'Xperi')
  assert.equal(detail.brandNamed, false)
  assert.equal(detail.places[0].country, 'India')
  assert.equal(detail.postedAt.raw, '2026-12-24')
})

test('TiVo India recognizes the explicitly named employer and keeps the advertised role application link', () => {
  const detail = readTiVoRole(rolePage({ employer: { '@type': 'Organization', name: 'TiVo India' } }), role)
  assert.equal(detail.organization, 'TiVo India')
  assert.equal(detail.brandNamed, true)
  assert.equal(detail.applyURL, role.url + '/apply')
  assert.equal(detail.description, 'Develop the video player and operate its production services.')
})

test('TiVo India holds conflicting identities, workplaces, descriptions and application links', () => {
  assert.throws(() => readTiVoRole(rolePage({ id: 'different' }), role), /title, employer or public ID/)
  assert.throws(() => readTiVoRole(rolePage({ worksite: { addressCountry: 'United States' } }), role), /worksites disagree/)
  assert.throws(() => readTiVoRole(rolePage({ visibleDescription: '<p>Read the full description after applying.</p>' }), role), /descriptions disagree/)
  assert.throws(() => readTiVoRole(rolePage({ apply: 'https://example.invalid/apply' }), role), /application entry is missing/)
})
