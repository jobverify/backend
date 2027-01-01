import assert from 'node:assert/strict'
import test from 'node:test'

import { BOARD as BARRACUDA_BOARD, CORPORATE as BARRACUDA_CAREERS, TENANT } from '../../scraper/barracudanetworks/parser.js'
import { run as runBarracuda } from '../../scraper/barracudanetworks/script.js'
import { publisherConfirmsIndiaRoster, readPublisherRoster } from '../../scraper/checkmarx/publisherRoster.js'
import { BOARD as FYND_BOARD, CAREERS as FYND_CAREERS, ORGANIZATION_ID } from '../../scraper/fynd/parser.js'
import { run as runFynd } from '../../scraper/fynd/script.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const readPages = (pages) => async url => {
  assert.ok(pages.has(url), 'unexpected public read ' + url)
  const render = pages.get(url)
  const content = typeof render === 'function' ? render() : render
  return {
    status: 200, url, bodyComplete: true, body: Buffer.from(content),
    headers: { 'content-type': url.endsWith('.careers.json') ? 'application/json' : 'text/html' },
  }
}

const fyndPages = (location) => {
  const role = {
    id: 'internalrole01', publicToken: 'publicrole01', title: 'Retail Engineer',
    location, publishedAt: '2026-12-28T00:00:00Z',
  }
  const model = { careerPage: {
    slug: 'gofynd', externalCareerUrl: FYND_CAREERS, organization: { id: ORGANIZATION_ID, name: 'Fynd', slug: 'gofynd' },
  }, jobs: [role] }
  return new Map([
    [FYND_CAREERS, '<iframe title="Fynd open positions" src="' + FYND_BOARD + '"></iframe>'],
    [FYND_BOARD, '<script>window.__INITIAL_DATA__=' + JSON.stringify(model) + ';window.__SSR_PUBLIC_ROUTE__=true;</script>'
      + '<section aria-labelledby="open-positions-heading"><h2 id="open-positions-heading">Open Positions (1)</h2>'
      + '<a href="' + FYND_BOARD + '/jobs/' + role.publicToken + '"><h4>' + role.title + '</h4>'
      + '<span class="min-w-0 break-words">' + location + '</span></a></section>'],
  ])
}

test('Fynd verifies zero India roles only when the complete public roster supplies country scope', async () => {
  const jobs = await runFynd({ transport: readPages(fyndPages('London, United Kingdom')) })
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)

  await assert.rejects(runFynd({ transport: readPages(fyndPages('Remote')) }), error => {
    assert.equal(error.nativeEvidence.verifiedZeroInventory, false)
    assert.equal(error.nativeEvidence.failures[0].stage, 'native-detail')
    return true
  })
})

const jobviteOrigin = new URL(BARRACUDA_BOARD).origin
const jobviteRole = id => jobviteOrigin + '/barracuda-networks-inc/job/' + id
const companyFeed = new URL('/content/barracuda-corp/us/en/company/careers/test.careers.json', BARRACUDA_CAREERS)
const india = { addressCountry: 'India', addressLocality: 'Bangalore', addressRegion: 'Karnataka' }
const us = { addressCountry: 'United States', addressLocality: 'Campbell', addressRegion: 'California' }
const uk = { addressCountry: 'United Kingdom', addressLocality: 'Reading' }
const georgia = { addressCountry: 'United States', addressLocality: 'Alpharetta', addressRegion: 'Georgia' }
const employer = '<h1>Barracuda Networks Inc. Careers</h1><script>var native = { companyEId: "' + TENANT + '" };</script>'
const desc = '<p>Develop systems for the company’s release workflow. Work with the infrastructure team to design and maintain tests, monitor product reliability, and improve the operator documentation for customer-facing services and their integrations.</p>'

function barracudaPages({ missingAddress = false, movingRoster = false } = {}) {
  const roles = [
    { id: 'native01', title: 'Engineer', country: 'India', location: 'Bangalore, India', listed: 'Bangalore, Karnataka', addresses: [india] },
    { id: 'native02', title: 'Support Engineer', country: 'United States', location: 'Campbell, California, United States',
      listed: '2 Locations', addresses: missingAddress ? [us] : [us, india] },
    { id: 'native03', title: 'Analyst', country: 'United States', location: 'Campbell, California, United States',
      listed: '2 Locations', addresses: [us, uk] },
    { id: 'native04', title: 'Account Associate', country: 'United States', location: 'Alpharetta, GA',
      listed: 'Alpharetta, Georgia', addresses: [georgia] },
  ]
  let feedReads = 0
  const pages = new Map([
    [BARRACUDA_CAREERS, '<h1>Your Barracuda career starts here</h1><div data-cmp-hook-careers-room="cardsContainerFeatured"'
      + ' data-panel-endpoint="' + companyFeed.pathname + '"></div>'],
    [companyFeed.href, () => {
      feedReads++
      return JSON.stringify({ locations: [], categories: [], jobs: roles.map(role => ({
        eId: role.id, title: role.title, location: role.location, postingType: 'External',
        detailLink: 'https://app.jobvite.com/CompanyJobs/Job.aspx?j=' + role.id,
        applyLink: 'https://app.jobvite.com/CompanyJobs/Careers.aspx?k=Apply&j=' + role.id + '&c=' + TENANT,
        customField: [
          { key: 'Country/Territory', value: role.country },
          { key: 'Work Designation', value: movingRoster && feedReads === 2 ? 'Remote' : 'Hybrid' },
        ],
      })) })
    }],
    [BARRACUDA_BOARD, employer + '<table>' + roles.map(role => '<tr><td><a href="' + new URL(jobviteRole(role.id)).pathname
      + '">' + role.title + '</a></td><td class="jv-job-list-location">' + role.listed + '</td></tr>').join('') + '</table>'],
  ])
  for (const role of roles) {
    const posting = {
      '@type': 'JobPosting', identifier: role.id, title: role.title, datePosted: '2026-12-20', description: desc,
      hiringOrganization: { name: 'Barracuda Networks Inc.' }, jobLocation: role.addresses.map(address => ({ address })),
    }
    pages.set(jobviteRole(role.id), employer + '<script type="application/ld+json">' + JSON.stringify(posting) + '</script>'
      + '<h2>' + role.title + '</h2><div class="jv-job-detail-meta">' + role.location + '</div>'
      + '<div class="jv-job-detail-description">' + desc + '</div>'
      + '<a class="jv-button-apply" href="' + jobviteRole(role.id) + '/apply">Apply</a>')
  }
  return pages
}

test('Barracuda finds an India worksite in a grouped role even when its primary location is abroad', async () => {
  const jobs = await runBarracuda({ transport: readPages(barracudaPages()) })
  assert.deepEqual(jobs.map(job => [job.jobId, job.city, job.country]), [
    ['native01', 'Bangalore', 'India'],
    ['native02', 'Bangalore', 'India'],
  ])
  assert.deepEqual(jobs[0].nativeCollectionEvidence.exclusions.map(role => role.id), ['native03', 'native04'])
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 2)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Barracuda withholds inventory proof for an incomplete grouped detail or a changing corporate feed', async () => {
  for (const settings of [{ missingAddress: true }, { movingRoster: true }]) {
    const jobs = await runBarracuda({ transport: readPages(barracudaPages(settings)) })
    assert.ok(jobs.some(job => job.jobId === 'native01'))
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(readInventoryEvidence(jobs).listingComplete, false)
    assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  }
})

const corporateCheckmarx = rows => '<table><caption>Open positions at Checkmarx</caption>'
  + '<thead><tr><th>Position</th><th>Department</th><th>Location</th><th></th></tr></thead><tbody>'
  + rows.map(([uid, location]) => '<tr><td><a href="/job-openings/position/' + uid + '/">A Role</a></td>'
    + '<td>Engineering</td><td>' + location + '</td><td><a href="/job-openings/position/' + uid + '/">Apply now</a></td></tr>').join('')
  + '</tbody></table>'
const comeetRole = (uid, country) => ({ uid, location: { country }, is_internal: false })

test('Checkmarx verifies the India roster when corporate careers and Comeet agree on the public role IDs', () => {
  const publisher = readPublisherRoster(corporateCheckmarx([['AA.BBB', 'IN, Pune'], ['BB.CCC', 'US, Dallas']]))
  assert.equal(publisherConfirmsIndiaRoster(publisher, [
    comeetRole('AA.BBB', 'IN'), comeetRole('BB.CCC', 'US'), comeetRole('CC.DDD', 'ES'),
  ]), true)
  assert.equal(publisherConfirmsIndiaRoster(publisher, [
    comeetRole('AA.BBB', 'IN'), comeetRole('BB.CCC', 'US'), comeetRole('CC.DDD', 'IN'),
  ]), false)
  assert.equal(publisherConfirmsIndiaRoster(publisher, [
    comeetRole('AA.BBB', 'IN'), comeetRole('BB.CCC', 'US'), comeetRole('CC.DDD', ''),
  ]), false)
  assert.throws(() => readPublisherRoster(corporateCheckmarx([['AA.BBB', 'IN, Pune'], ['AA.BBB', 'IN, Pune']])),
    /duplicate role/i)
})
