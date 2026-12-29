import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveKeeperWorksites } from './currentWorksites.js'

const posting = () => ({ country: 'Ireland', sourceNativeContentText: 'Qualified candidates must permanently reside in Ireland.',
  sourceNativeCountryEvidence: { primary: [{ country: 'Ireland' }],
    assignedOffices: [{ country: null, originalOffice: { name: 'EMEA' } }] } })

test('an authored Ireland residency requirement qualifies the Cork posting with an EMEA office label', () => {
  assert.deepEqual(resolveKeeperWorksites(posting()), new Set(['Ireland']))
})

test('holds an EMEA assignment without the role’s explicit residency requirement', () => {
  const post = posting()
  post.sourceNativeContentText = 'Support Keeper employees across EMEA.'
  assert.equal(resolveKeeperWorksites(post), null)
})

test('holds contradictory assigned country evidence', () => {
  const post = posting()
  post.sourceNativeCountryEvidence.assignedOffices.push({ country: 'India', originalOffice: { name: 'India' } })
  assert.equal(resolveKeeperWorksites(post), null)
})
