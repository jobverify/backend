import assert from 'node:assert/strict'
import test from 'node:test'

import { featuredIndiaCandidates, isCurrentFeaturedRoleURL, readCurrentFeaturedPublicBoard } from './featuredPublicBoard.js'

const id = '59731'
const requisition = '53608BR'
const title = 'Director - Enterprise Architecture & AI Solutions'
const url = 'https://careers.infinite.com/TGnewUI/Search/home/HomeWithPreLoad?partnerid=26656&siteid=5008&PageType=JobDetails&jobid=59731'
const description = 'Lead enterprise architecture, support software delivery and review technical designs with delivery teams.'
const input = (name, model) => `<input id="${name}" value="${JSON.stringify(model).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">`

function makeBoard() {
  const record = { Link: url, Questions: [
    { QuestionName: 'reqid', Value: id }, { QuestionName: 'jobtitle', Value: title }, { QuestionName: 'autoreq', Value: requisition },
  ] }
  return { text: '<title>Search Jobs at | Infinite Computer Solutions</title>' + input('searchResults', { HotJobs: { Job: [record] }, TotalCount: 587 }) }
}

function rolePage(location) {
  return { text: `<title>${title} | Infinite Computer Solutions</title>` + input('preLoadJSON', { JobId: id,
    Jobdetails: { JobSiteId: '5008', Title: title, AutoOptionalReqId: requisition, Link: url, isActive: true, JobDetailQuestions: [
      { QuestionName: 'Location', AnswerValue: location }, { QuestionName: 'Job description', AnswerValue: `<p>${description}</p>` },
    ] } }) }
}

test('Infinite derives only the reviewed public role route from the current board', async () => {
  assert.equal(isCurrentFeaturedRoleURL(url), true)
  assert.equal(isCurrentFeaturedRoleURL(url + '&preview=true'), false)
  assert.equal(isCurrentFeaturedRoleURL(url.replace('careers.infinite.com', 'example.com')), false)
  const allowed = [], calls = []
  const snapshot = await readCurrentFeaturedPublicBoard(makeBoard(), { allowNativeDetail: value => allowed.push(value), read: async value => {
    calls.push(value)
    return rolePage('India ')
  } })
  assert.deepEqual(allowed, [url])
  assert.deepEqual(calls, [url])
  assert.equal(snapshot.advertisedTotal, 587)
  const [job] = featuredIndiaCandidates(snapshot)
  assert.equal(job.country, 'India')
  assert.equal(job.jobDescription, description)
  assert.equal(job.postingDate, null)
  assert.equal(job.lifecycleCleanupAllowed, false)
})

test('Infinite holds a city-only worksite without inventing the role country', async () => {
  const snapshot = await readCurrentFeaturedPublicBoard(makeBoard(), { allowNativeDetail() {}, read: async () => rolePage('Bangalore Campus') })
  assert.equal(snapshot.details[0].location, 'Bangalore Campus')
  assert.equal(snapshot.details[0].country, null)
  assert.deepEqual(featuredIndiaCandidates(snapshot), [])
})
