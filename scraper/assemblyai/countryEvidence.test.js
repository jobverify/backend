import assert from 'node:assert/strict'
import test from 'node:test'

import { readAssemblyAIWorksites } from './countryEvidence.js'

const newYork = { id: 1, name: 'New York City', location: 'New York, NY, USA' }
const london = { id: 2, name: 'London', location: 'London, England, United Kingdom' }
const role = (id, name, offices) => ({ id, location: { name }, offices })

test('AssemblyAI reconciles named job locations against explicitly addressed offices on this board', () => {
  const [current] = readAssemblyAIWorksites([role(1, 'New York, London', [newYork, london])])
  assert.deepEqual(current.advertisedCountries, ['GB', 'US'])
  assert.deepEqual(current.assignedCountries, ['GB', 'US'])
  assert(!current.countryScopeUnresolved)
  assert(!current.conflictingDeclarations)
})

test('AssemblyAI keeps differing posting and office countries in separate declarations', () => {
  const [current] = readAssemblyAIWorksites([role(1, 'London, England', [newYork]), role(2, 'London', [london])])
  assert.deepEqual(current.advertisedCountries, ['GB'])
  assert.deepEqual(current.assignedCountries, ['US'])
  assert(current.conflictingDeclarations)
})

test('AssemblyAI leaves a generic remote office unresolved even with a verified posting location', () => {
  const [current] = readAssemblyAIWorksites([role(1, 'New York City', [{ id: 3, name: 'Remote', location: null }]), role(2, 'New York', [newYork])])
  assert.deepEqual(current.advertisedCountries, ['US'])
  assert.deepEqual(current.assignedCountries, [])
  assert(current.countryScopeUnresolved)
})

test('AssemblyAI refuses to borrow an ambiguous office label across conflicting addressed offices', () => {
  const [current] = readAssemblyAIWorksites([role(1, 'London', []), role(2, 'London', [london]),
    role(3, 'Canada', [{ id: 4, name: 'London', location: 'London, Ontario, Canada' }])])
  assert.deepEqual(current.advertisedCountries, [])
  assert.equal(current.advertised[0].country, null)
  assert(current.countryScopeUnresolved)
})
