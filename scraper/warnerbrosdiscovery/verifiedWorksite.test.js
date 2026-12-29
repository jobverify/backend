import assert from 'node:assert/strict'
import test from 'node:test'

import { buildJobDetailUrl } from './script.js'
import { confirmUnlocatedWarnerListing } from './verifiedWorksite.js'

const row = {
  jobId: 'R000110291',
  reqId: 'R000110291',
  jobSeqNo: 'WAMEGLOBALR000110291EXTERNALENGLOBAL',
  title: 'Assistant to the President and Chief Creative Officer, DC Studios',
  country: '',
  isMultiLocation: false,
}
const detailUrl = buildJobDetailUrl(row)
const publishedWorksite = '<p>This is a full-time, in-office role based in Austin, Texas.</p>'

function detail({ description = publishedWorksite, countries = ['United States of America'], employer = 'Warner Bros. Discovery' } = {}) {
  const native = { status: 200, data: { job: {
    ...row, companyName: employer, remoteValue: 'Onsite', description,
    standardised_multi_location: countries.map(standardisedCountry => ({ standardisedCountry, standardisedState: 'Texas' })),
  } } }
  const schema = { '@type': 'JobPosting', identifier: { value: row.reqId },
    hiringOrganization: { name: 'Warner Bros. Discovery' }, title: row.title,
    jobLocation: { address: { addressCountry: '' } } }
  return `<html><head><link rel="canonical" href="${detailUrl}">
    <script>phApp.ddo = ${JSON.stringify({ jobDetail: native })};</script>
    <script type="application/ld+json">${JSON.stringify(schema)}</script></head></html>`
}

test('confirms the missing country only from the paired public role and its authored Austin worksite', async () => {
  const country = await confirmUnlocatedWarnerListing(row, { detailUrl, readDetail: async () => detail() })
  assert.equal(country, 'United States of America')
})

test('holds the scope when the employer, authored worksite, or native office set changes', async () => {
  for (const html of [
    detail({ employer: 'Another employer' }),
    detail({ description: '<p>This role can be performed remotely.</p>' }),
    detail({ countries: ['United States of America', 'India'] }),
  ]) {
    assert.equal(await confirmUnlocatedWarnerListing(row, { detailUrl, readDetail: async () => html }), null)
  }
})

test('other listing identities and additional worksite labels are outside this reviewed detail read', async () => {
  for (const candidate of [{ ...row, jobId: 'R000110290' }, { ...row, multi_location: ['Mumbai, India'] }]) {
    assert.equal(await confirmUnlocatedWarnerListing(candidate, {
      detailUrl, readDetail: async () => assert.fail('Unreviewed detail request'),
    }), null)
  }
})
