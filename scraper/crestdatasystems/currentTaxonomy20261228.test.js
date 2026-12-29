import assert from 'node:assert/strict'
import test from 'node:test'
import { parseJobs } from './nativeContract.js'

const hybrid = { id: 310, name: 'Hybrid from Ahmedabad or Pune', slug: 'hybrid-from-ahmedabad-or-pune' }
const remote = { id: 140, name: 'Remote', slug: 'remote' }
const usa = { id: 15, name: 'USA', slug: 'usa' }
const now = '2026-12-28T18:49:19.003Z'

test('Crest accepts the observed hybrid taxonomy identity and rejects altered labels and slugs', () => {
  assert.deepEqual(parseJobs([], [hybrid, remote, usa], [], [], now), [])
  assert.throws(() => parseJobs([], [{ ...hybrid, name: 'Hybrid from the USA' }], [], [], now), /Unknown or conflicting native office/)
  assert.throws(() => parseJobs([], [{ ...hybrid, slug: 'remote' }], [], [], now), /Unknown or conflicting native office/)
})

test('Crest holds a conflicting USA and India hybrid assignment', () => {
  const row = { title: { rendered: 'Marketing Manager' }, content: { rendered: '' }, job_location: [310, 140, 15] }
  assert.throws(() => parseJobs([row], [hybrid, remote, usa], [], [], now), /Conflicting native role country taxonomy/)
})
