import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { fixture, heldDescription, invokeRecordedFactspan } from './fixtures/current-replay-20261222.mjs'

const required = /<h2>Required Technical Skills<\/h2>\s*(<ul>[\s\S]*?<\/ul>)/
assert.equal(heldDescription.match(required)?.[1].match(/<li>/g)?.length, 6)
assert(heldDescription.indexOf('Required Technical Skills') < heldDescription.indexOf('Preferred Qualifications'))
const section = heldDescription.match(required)[0]
const paragraph = '<p><strong>Desired Experience &amp; Qualifications</strong><br />'
  + '• Experience managing governed BI data models and migrating analytics products across multiple enterprise reporting platforms.<br />'
  + '• Ability to design reusable cloud data pipelines, troubleshoot production reports, and document architecture for engineering teams.</p>'

test('genuine current registered cohort qualifies all five India roles with six required technical criteria', async () => {
  const { jobs, calls, clocks } = await invokeRecordedFactspan()
  assert.equal(jobs.length, 5, 'The genuine required technical criteria must retain role 934')
  assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount, 5)
  assert.equal(jobs.nativeCollectionEvidence.detailsRead, 5)
  assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords, [])
  assert.equal(jobs.nativeCollectionEvidence.indiaRecords, 5)
  assert.equal(jobs.nativeCollectionEvidence.qualifiedInventoryComplete, true)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), false)
  const job = jobs.find(item => item.jobId === '934')
  assert.equal(job.title, 'Senior Principal Analyst - BI Architect')
  for (const text of ['BI Platforms:', 'Cloud:', 'Data Engineering:', 'Architecture:', 'Domain:', 'Leadership:',
    'Preferred Qualifications', 'Experience migrating Tableau workloads to Power BI or Looker.']) assert(job.jobDescription.includes(text), text)
  assert(jobs.every(item => item.countryCode === 'IN' && item.sourceDetailComplete && item.sourceScopeComplete))
  assert.equal(calls.length, 15)
  assert(clocks.every(clock => clock.value === fixture.fixedRecordedTime))
})

test('Factspan accepts authored criteria bullets within a single paragraph', async () => {
  const { jobs } = await invokeRecordedFactspan({ changeHeldDescription: html => html.replace(required, paragraph) })
  const job = jobs.find(item => item.jobId === '934')
  assert.ok(job)
  assert.match(job.jobDescription, /governed BI data models/)
  assert.match(job.jobDescription, /document architecture for engineering teams/)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
})

const controls = [
  ['unqualified technical heading', html => html.replace('<h2>Required Technical Skills</h2>', '<h2>Technical Skills</h2>')],
  ['preferred technical heading', html => html.replace('<h2>Required Technical Skills</h2>', '<h2>Preferred Technical Skills</h2>')],
  ['hidden required section', html => html.replace(section, '<div hidden>' + section + '</div>')],
  ['inert required section', html => html.replace(section, '<template>' + section + '</template>')],
  ['commented required heading', html => html.replace('<h2>Required Technical Skills</h2>', '<!-- <h2>Required Technical Skills</h2> -->')],
  ['one substantive required item', html => html.replace(required, '<h2>Required Technical Skills</h2><ul><li>'
    + 'Advanced enterprise BI platform architecture, cloud data engineering and retail analytics experience across governed production systems. '.repeat(3) + '</li></ul>')],
  ['two brief required items', html => html.replace(required, '<h2>Required Technical Skills</h2><ul><li>Advanced SQL design experience.</li><li>Strong BI architecture skills.</li></ul>')],
  ['missing required list with preferred content retained', html => html.replace(required, '<h2>Required Technical Skills</h2>')],
  ['inline requirements without marked bullets', html => html.replace(required, paragraph.replaceAll('• ', ''))],
  ['inline preferred-only criteria', html => html.replace(required, paragraph.replace('Desired Experience &amp; Qualifications', 'Preferred Qualifications'))],
  ['hidden inline criteria', html => html.replace(required, paragraph.replace('<p>', '<p hidden>'))],
]
for (const [label, changeHeldDescription] of controls) test(label + ' keeps the role held and cleanup disabled', async () => {
  const { jobs, calls } = await invokeRecordedFactspan({ changeHeldDescription })
  assert.equal(jobs.length, 4)
  assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords.map(row => row.jobId), ['934'])
  assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason, /full required native criteria are missing/)
  assert.equal(readInventoryEvidence(jobs).status, 'discovery-only')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(jobs.nativeCollectionEvidence.indiaRecords, null)
  assert(jobs.every(job => job.sourceScopeComplete === false))
  assert.equal(calls.length, 15)
})
