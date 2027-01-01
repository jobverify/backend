import assert from 'node:assert/strict'
import test from 'node:test'
import { readCodingNinjasInventory } from '../../scraper/codingninjas/script.js'
import { BOARD, currentFeed } from '../../scraper/freshpaint/currentCollection20261120.js'
import { reconcileFreshpaintIndiaRoles } from '../../scraper/freshpaint/currentConfiguredBoard20261120.js'
import { CAREERS, parseListing } from '../../scraper/imtf/parser.js'
import { kekaRosterSignature } from '../shared/kekaPublicInventory.js'

const description = '<p>Build and maintain secure software for the analytics team.</p>'
const now = '2026-12-30T05:00:00.000Z'
const publishedAt = '2026-12-28T06:00:00.000Z'
const bengaluru = { city: 'Bengaluru', countryName: 'India', countryCode: 'IN' }
const newYork = { city: 'New York', countryName: 'United States', countryCode: 'US' }

function kekaJob(id, jobLocations) {
  return { id, jobLocations, title: 'Software Engineer', jobNumber: 'ENG-' + id,
    description, publishedOn: publishedAt, jobType: 2, departmentName: 'Engineering' }
}

test('Coding Ninjas projects published India locations and uses the tenant’s role link', () => {
  const rows = [kekaJob(201, [newYork, bengaluru]), kekaJob(202, [newYork])]
  const result = readCodingNinjasInventory(rows)
  assert.equal(result.unresolved, 0)
  assert.equal(result.jobs.length, 1)
  const [job] = result.jobs
  assert.equal(job.jobId, '201')
  assert.equal(job.requisitionId, 'ENG-201')
  assert.equal(job.location, 'Bengaluru, India')
  assert.equal(job.postingDate, '2026-12-28')
  assert.match(job.jobDescription, /Build and maintain secure software/)
  assert.equal(job.applyUrl, 'https://codingninjas.keka.com/careers/jobdetails/201')
  assert.equal(job.lifecycleCleanupAllowed, false)
  assert.equal(kekaRosterSignature(rows), kekaRosterSignature([...rows].reverse()))
  assert.notEqual(kekaRosterSignature(rows), kekaRosterSignature([kekaJob(201, [newYork]), rows[1]]))
})

test('Coding Ninjas keeps confirmed roles and holds uncertain worksite inventory', () => {
  const conflict = kekaJob(201, [{ ...bengaluru, countryCode: 'US' }])
  assert.throws(() => readCodingNinjasInventory([conflict]), /unknown geography/)
  const current = readCodingNinjasInventory([conflict, kekaJob(202, [bengaluru])])
  assert.equal(current.unresolved, 1)
  assert.equal(current.jobs[0].jobId, '202')
  assert.equal(current.jobs[0].sourceListingComplete, false)
  assert.deepEqual(readCodingNinjasInventory([kekaJob(203, [newYork])]), { jobs: [], unresolved: 0 })
})

const ashbyLocation = (locality, country) => ({
  location: locality + ', ' + country,
  address: { postalAddress: { addressLocality: locality, addressCountry: country } },
})
const ashbyNewYork = ashbyLocation('New York', 'United States')
const ashbyBengaluru = ashbyLocation('Bengaluru', 'India')

function ashbyJob(suffix, secondaryLocations = []) {
  const id = '10000000-0000-0000-0000-00000000000' + suffix
  const jobUrl = BOARD + '/' + id
  return { id, title: 'Software Engineer', isListed: true, jobUrl, applyUrl: jobUrl + '/application',
    ...ashbyNewYork, secondaryLocations, workplaceType: 'OnSite', employmentType: 'FullTime',
    descriptionHtml: description, descriptionPlain: 'Build and maintain secure software for the analytics team.', publishedAt }
}

function parseAshbyRoster(jobs) {
  const rows = jobs.map(job => ({
    __typename: 'JobPostingBriefsWithIdsAndTeamId', id: job.id, title: job.title, locationName: job.location,
    secondaryLocations: job.secondaryLocations.map(place => ({ locationName: place.location })),
  }))
  return currentFeed(JSON.stringify({ apiVersion: '1', jobs }), { rows }, now).rows
}

test('Freshpaint keeps secondary India worksites from a reconciled Ashby public feed', () => {
  const india = ashbyJob(1, [ashbyBengaluru])
  const foreign = ashbyJob(2)
  const [job, ...others] = reconcileFreshpaintIndiaRoles(parseAshbyRoster([india, foreign]), parseAshbyRoster([foreign, india]))
  assert.deepEqual(others, [])
  assert.equal(job.jobId, india.id)
  assert.equal(job.location, 'Bengaluru, India')
  assert.equal(job.country, 'India')
  assert.equal(job.nativePublishedAt, publishedAt)
  assert.equal(job.applyUrl, india.applyUrl)
  assert.equal(job.sourceNativeDescriptionHTML, description)
  assert.equal(job.lifecycleCleanupAllowed, false)
})

test('Freshpaint rejects closing India workplace and role content changes', () => {
  const india = ashbyJob(1, [ashbyBengaluru])
  const opening = parseAshbyRoster([india])
  assert.throws(() => reconcileFreshpaintIndiaRoles(opening, parseAshbyRoster([ashbyJob(1)])), /closing role identity or workplace/)
  assert.throws(() => reconcileFreshpaintIndiaRoles(opening, parseAshbyRoster([{ ...india, descriptionHtml: '<p>Different public duties.</p>' }])), /closing India description/)
  assert.throws(() => parseAshbyRoster([{ ...india, applicantLocationRequirements: 'United States' }]), /contradict the India workplace scope/)
})

const officialPDF = 'https://27057444.fs1.hubspotusercontent-eu1.net/hubfs/27057444/HR/Apprenticeship.pdf'
const imtfHome = '<a href="' + CAREERS + '">Careers</a>'
const imtfRole = (url, location) => '<div class="imtf-careers-position">' +
  '<a class="imtf-careers-position-1" href="' + url + '"><span>Apprenticeship</span></a>' +
  ['On-site', location, 'IT', 'Temporary'].map(label => '<div class="imtf-careers-position-2">' + label + '</div>').join('') +
  '</div>'

test('IMTF accounts for a corporate Swiss role document alongside Workable listings', () => {
  const role = imtfRole('https://apply.workable.com/imtf/j/3015EF81BA', 'Berlin, Germany')
  const document = imtfRole(officialPDF, 'Givisiez, Fribourg, Switzerland')
  const result = parseListing(imtfHome, role + document)
  assert.deepEqual(result.failures, [])
  assert.equal(result.observedListingCount, 2)
  assert.equal(result.candidates[0].shortcode, '3015EF81BA')
  assert.equal(result.foreignDocumentCandidates[0].country, 'Switzerland')
  assert.equal(result.foreignDocumentCandidates[0].url, officialPDF)
})

test('IMTF keeps a potentially India or unknown corporate role document unresolved', () => {
  for (const [url, location] of [
    [officialPDF, 'Bengaluru, India'],
    [officialPDF, 'APAC'],
    [officialPDF, 'Givisiez or Bengaluru, Switzerland'],
    [officialPDF.replace('27057444.fs1', '37057444.fs1'), 'Givisiez, Switzerland'],
    [officialPDF.replace('Apprenticeship', '%2fApprenticeship'), 'Givisiez, Switzerland'],
  ]) {
    const result = parseListing(imtfHome, imtfRole(url, location))
    assert.equal(result.foreignDocumentCandidates.length, 0)
    assert.match(result.failures[0].message, /Unsafe\/ambiguous advertised role href/)
  }
})
