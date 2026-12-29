import test from 'node:test'
import assert from 'node:assert/strict'
import * as source from './script.js'
import {hydrateTurboHireJobs} from '../../scraper-support/utils/turboHireDetails.js'
import {decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'

// Deliberately synthetic contract fixtures, not current employer vacancy evidence.
// They exercise this caller's selected-title path and the unchanged shared verifier.
const employer = source.PROVIDER_METADATA.officialBrandName
const titleIdentity = value => decodeNativeEntities(value).replace(/\s+/g, ' ').trim()
const makePayload = (title = 'Engineer - Platform') => ({Total: 1, Result: [{
  JobId: '11111111-1111-4111-8111-111111111111', JobIdObfuscated: 'synthetic-title-contract',
  JobTitle: title, JobCode: 'SYNTHETIC-TITLE', OrgDetails: {OrgID: source.ORG_ID, OrgName: employer},
  Location: JSON.stringify([{Address: 'Bengaluru, Karnataka, India'}]),
  PublishedDate: null, ExpiryDates: {CAREERPAGE: null},
}]})
const selected = payload => source.extractPublicJobs(payload)
const detailURL = payload => source.API_BASE_URL + '/api/publicjobs/' + payload.Result[0].JobId + '?fieldVisibility=CareerPage'
const invoke = ({payload = makePayload(), jobs = selected(payload), fetchJson, signal} = {}) =>
  hydrateTurboHireJobs({source: source.SOURCE, orgId: source.ORG_ID, employer, origin: source.ORIGIN,
    apiBaseUrl: source.API_BASE_URL, boardUrl: source.BOARD_URL, payload, jobs, fetchJson, headers: {},
    listingUrl: source.FILTERED_JOBS_URL, listingRequest: {method: 'POST'}, signal,
    now: () => '2026-12-21T03:40:00.000Z'})

test('trumindssoftwaresystems: synthetic title forms preserve the unchanged verifier representation', () => {
  const titles = ['Engineer - Platform', 'Engineer \u2013 Platform', 'Director \u2014 Engineering',
    'Lead &#x2013; Platform', 'Lead &ndash; Platform', 'Director &mdash; Engineering',
    'Research &amp; Development', '  Engineer\u00a0  Platform  ',
    'Director &rsquo;Engineering&lsquo;', 'Director &ldquo;Engineering&rdquo;', 'Engineer &AMP; Platform']
  const actual = titles.map(title => selected(makePayload(title))[0]?.title)
  assert.deepEqual(actual, titles.map(titleIdentity))
})

test('trumindssoftwaresystems: a synthetic native title reaches exactly the uncaptured detail boundary', async () => {
  const payload = makePayload('Engineer \u2013 Platform'), calls = []
  const boundary = Error('Synthetic boundary only; no current detail or vacancy evidence')
  await assert.rejects(invoke({payload, fetchJson: async url => {calls.push(url); throw boundary}}),
    error => error === boundary)
  assert.deepEqual(calls, [detailURL(payload)])
})

test('trumindssoftwaresystems: caller title, role ID and public URL contradictions remain fatal before reads', async () => {
  const payload = makePayload()
  for (const change of [{title: 'Engineer \u2013 Platform'}, {jobId: 'another-role'}, {sourceUrl: 'https://other.invalid/job'}]) {
    let calls = 0
    await assert.rejects(invoke({payload, jobs: [{...selected(payload)[0], ...change}],
      fetchJson: async () => {calls++}}), /selected role is outside the current native listing/)
    assert.equal(calls, 0)
  }
})

test('trumindssoftwaresystems: native detail title, employer, workplace and closing contradictions remain distinct', async () => {
  const cases = [
    [detail => {detail.JobTitle = 'Engineer \u2013 Platform'}, /detail role, title or employer contradicts/],
    [detail => {detail.OrgDetails.OrgName = 'Other Employer'}, /detail role, title or employer contradicts/],
    [detail => {detail.Location = JSON.stringify([{Address: 'London, United Kingdom'}])}, /detail workplaces contradict/],
    [detail => {detail.ExpiryDates.CAREERPAGE = '2027-01-01'}, /detail publication or closing date contradicts/],
  ]
  for (const [mutate, message] of cases) {
    const payload = makePayload(), detail = structuredClone(payload.Result[0]), calls = []
    mutate(detail)
    await assert.rejects(invoke({payload, fetchJson: async url => {calls.push(url); return detail}}), message)
    assert.deepEqual(calls, [detailURL(payload)])
  }
})

test('trumindssoftwaresystems: native listing total, duplicate ID and employer guards are unchanged', async () => {
  const mutations = [
    payload => {payload.Total++},
    payload => {payload.Total = 2; payload.Result.push(structuredClone(payload.Result[0]))},
    payload => {payload.Result[0].OrgDetails.OrgID = 'another-organization'},
    payload => {payload.Result[0].OrgDetails.OrgName = 'Other Employer'},
  ]
  for (const mutate of mutations) {
    const payload = makePayload(), jobs = selected(payload)
    mutate(payload)
    let calls = 0
    await assert.rejects(invoke({payload, jobs, fetchJson: async () => {calls++}}),
      error => error.incompleteScope === true && error.abortRetries === true)
    assert.equal(calls, 0)
  }
})

test('trumindssoftwaresystems: foreign and unqualified workplaces do not become India roles', () => {
  for (const address of ['London, United Kingdom', 'Remote', 'Bengaluru']) {
    const payload = makePayload()
    payload.Result[0].Location = JSON.stringify([{Address: address}])
    assert.deepEqual(selected(payload), [])
  }
})

test('trumindssoftwaresystems: transport failure and caller abort do not produce jobs or closing reads', async () => {
  const payload = makePayload(), calls = [], failure = Error('Synthetic detail transport boundary')
  await assert.rejects(invoke({payload, fetchJson: async url => {calls.push(url); throw failure}}),
    error => error === failure)
  assert.deepEqual(calls, [detailURL(payload)])
  const controller = new AbortController(), abort = Error('Synthetic caller abort')
  controller.abort(abort)
  await assert.rejects(invoke({payload, signal: controller.signal,
    fetchJson: async () => {assert.fail('No request after caller abort')}}), error => error === abort)
})

