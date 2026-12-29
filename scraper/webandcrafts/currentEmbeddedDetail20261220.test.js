import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {embeddedListing} from './currentEmbedded20261220.js'
import {mutateEmbeddedFlight} from './testSupport/embeddedFlightMutation20261220.js'

const api = await import('./currentEmbeddedDetail20261220.js').catch(error => error.code === 'ERR_MODULE_NOT_FOUND' ? {} : Promise.reject(error))
const bytes = readFileSync(new URL('./fixtures/current-role20261220.html', import.meta.url))
assert.equal(createHash('sha256').update(bytes).digest('hex'), '0c33249bfa2928d18ed50ce098b1a702839cdfa6bd74155898e5b679132f99d9')
const html = bytes.toString('utf8')
const row = embeddedListing(readFileSync(new URL('./fixtures/current-listing20261220.html', import.meta.url), 'utf8')).rows[0]
const responseUrl = row.url + '?job_id=60&dept=10'
const read = (input = html, options = {}) => {
  assert.equal(typeof api.embeddedRole, 'function', 'current native role parser is required after listing migration')
  return api.embeddedRole(input, row, {responseUrl, observedAt: '2026-12-20T20:21:17.000Z', ...options})
}
const mutateModel = change => mutateEmbeddedFlight(html, 'jobData', change)
const held = (job, pattern) => {
  assert.equal(job.sourceDetailComplete, false)
  assert.match(job.sourceCriteriaHolds.join(' '), pattern)
}

test('genuine native role retains complete rendered criteria independently of unknown country and dates', () => {
  const job = read()
  assert.equal(job.jobId, '60')
  assert.equal(job.requisitionId, 'WAC-BDE-BUS-8265')
  assert.equal(job.sourceDetailComplete, true, JSON.stringify(job.sourceCriteriaHolds))
  assert.deepEqual(job.sourceCriteriaHolds, [])
  assert.equal(job.country, null)
  assert.equal(job.location, 'koratty')
  assert.equal(job.remoteStatus, 'On-Site')
  assert.equal(job.employmentType, null)
  assert.equal(job.postingDate, null)
  assert.equal(job.closingDate, null)
  assert.equal(job.sourceNativeRoleModel.created_at, '2026-03-24T11:15:45.182710Z')
  assert.match(job.sourceDescription, /Minimum of 4 years of experience in IT sales/)
  assert.match(job.sourceDescription, /6\+ years/)
  assert.match(job.sourceRawDescriptionHtml, /Responsibilities/)
  assert.equal(job.lifecycleCleanupAllowed, false)
})

test('separate unused CMS duties and workplace remain intact without replacing current native criteria', () => {
  const job = read()
  assert.equal(job.sourceNativeRoleModel.id, 60)
  assert.equal(job.sourceUnselectedCmsModel.id, 113)
  assert.equal(job.sourceUnselectedCmsModel.place, 'Thrissur')
  assert.match(job.sourceResolvedCmsModel.responsibilities, /Resolve any issues or challenges/)
  assert.doesNotMatch(job.sourceDescription, /Resolve any issues or challenges/)
  assert.equal(job.sourceNativeOwnerProps.data.responsibilities, '$1f')
  assert.equal(job.sourceNativeCriteriaAuthority, 'rendered-jobData-fields-and-complete-native-role-HTML')
})

test('unreviewed native eligibility field is retained and holds only this detail', () => {
  const job = read(mutateModel(owner => { owner.jobData.additionalMandatoryEligibility = 'Professional certification required' }))
  held(job, /unreviewed.*additionalMandatoryEligibility/i)
  assert.equal(job.sourceNativeRoleModel.additionalMandatoryEligibility, 'Professional certification required')
})

test('unreviewed nested designation criteria are retained and held', () => {
  const job = read(mutateModel(owner => { owner.jobData.designation_data.licenceRequired = true }))
  held(job, /unreviewed.*licenceRequired/i)
  assert.equal(job.sourceNativeRoleModel.designation_data.licenceRequired, true)
})

test('unrendered nonempty native prerequisites cannot be silently omitted', () => {
  const job = read(mutateModel(owner => { owner.jobData.pre_requirements = '<p>Active professional licence required.</p>' }))
  held(job, /unrendered.*pre_requirements/i)
  assert.match(job.sourceNativeRoleModel.pre_requirements, /professional licence/)
})

test('a new rendered criterion without matching native input holds the detail and preserves text', () => {
  const changed = html.replace('<h5>Responsibilities</h5>', '<h5>Responsibilities</h5><p>Additional certification is mandatory.</p>')
  assert.notEqual(changed, html)
  const job = read(changed)
  held(job, /rendered.*criteria.*differ/i)
  assert.match(job.sourceDescription, /Additional certification is mandatory/)
})

test('hidden native criterion cannot receive full-detail credit', () => {
  const changed = html.replace('<h5>Responsibilities</h5>', '<h5>Responsibilities</h5><div hidden>Hidden eligibility restriction.</div>')
  const job = read(changed)
  held(job, /hidden|inert/i)
  assert.match(job.sourceRawDescriptionHtml, /Hidden eligibility restriction/)
})

test('native inactive status is a role hold', () => {
  held(read(mutateModel(owner => { owner.jobData.is_active = false })), /active|inactive/i)
})

test('native model title cannot disagree with the actual rendered and listed title', () => {
  held(read(mutateModel(owner => { owner.jobData.title = 'Different native vacancy' })), /title|identity/i)
})

test('literal redirect query cannot contradict the native public ID', () => {
  held(read(html, {responseUrl: row.url + '?job_id=61&dept=10'}), /redirect.*identity|query.*identity/i)
})

test('one disabled actual Apply button is not erased by an enabled duplicate', () => {
  const changed = html.replace('<button type="submit"', '<button disabled type="submit"')
  assert.notEqual(changed, html)
  held(read(changed), /application.*disabled|Apply.*disabled/i)
})

test('authored expired date outside description constrains the complete role', () => {
  held(read(html.replace('</main>', '<time itemprop="validThrough" datetime="2020-01-01"></time></main>')), /expiry|expired/i)
})

test('authored conflicting employer outside description constrains the complete role', () => {
  held(read(html.replace('</main>', '<div>Employer: Other Employer</div></main>')), /employer/i)
})

test('native numeric experience cannot contradict its selected rendered label', () => {
  const job = read(mutateModel(owner => { owner.jobData.experience_range_from = 2 }))
  held(job, /experience.*differ|experience.*contradict/i)
  assert.equal(job.sourceNativeRoleModel.experience_range_from, 2)
  assert.equal(job.experienceRequired, '6+ years')
})

test('native numeric experience cannot silently retain a reversed eligibility range', () => {
  const job = read(mutateModel(owner => { owner.jobData.experience_range_to = 4 }))
  held(job, /experience.*range|range.*experience/i)
  assert.equal(job.sourceNativeRoleModel.experience_range_from, 6)
  assert.equal(job.sourceNativeRoleModel.experience_range_to, 4)
})

test('coherent native and rendered About-only placeholder cannot qualify as complete role criteria', () => {
  const originalDescription = read().sourceRawDescriptionHtml
  assert.match(originalDescription, /^<div\b/)
  const wrapper = originalDescription.match(/^<div\b[^>]*>/)[0]
  const brief = '<p>We are hiring.</p>'
  let changed = mutateModel(owner => {
    owner.jobData.about = brief
    owner.jobData.responsibilities = ''
    owner.jobData.requirements = ''
    owner.jobData.join_team_content = ''
  })
  assert.equal(changed.split(originalDescription).length, 2)
  changed = changed.replace(originalDescription, wrapper + '<h5>About</h5>' + brief + '</div>')
  const job = read(changed)
  assert.equal(job.sourceNativeRoleModel.id, 60)
  assert.equal(job.sourceNativeRoleModel.about, brief)
  assert.equal(job.sourceNativeRoleModel.responsibilities, '')
  assert.equal(job.sourceNativeRoleModel.requirements, '')
  assert.equal(job.sourceNativeApplication.nativeEnabledControlsObserved, true)
  assert.ok(job.sourceNativeSelectedCriteria)
  assert.equal(job.sourceCriteriaHolds.some(reason => /rendered role criteria differ|identity differs|metadata differs/.test(reason)), false)
  held(job, /responsibilities|requirements|criteria.*(?:missing|incomplete)/i)
  assert.match(job.sourceDescription, /We are hiring\./)
  assert.equal(job.sourceUnselectedCmsModel.id, 113)
})
