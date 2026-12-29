import assert from 'node:assert/strict'
import test from 'node:test'

import { geography, primaryDeclaration, postURI } from '../../scraper-support/native-sources/declaredGreenhouse/nativeData.js'
import { NATIVE_GREENHOUSE_PROFILES } from '../../scraper-support/native-sources/declaredGreenhouse/nativeCareers.js'
import { isWorkatoAdministrativeOfficeAncestor, resolveWorkatoWorksites } from './currentWorksites.js'

const { workato } = NATIVE_GREENHOUSE_PROFILES
const title = '<title>Workato Careers | Workato</title>'
const link = '<link rel="modulepreload" href="/_nuxt/CU9IG7WF.js">'
const section = '<section id="open-roles" class="job-viewer">Loading jobs</section>'

test('Workato needs the current active viewer and its uniquely declared module', () => {
  assert.equal(primaryDeclaration(title + link + section, workato), true)
  assert.equal(primaryDeclaration(title + '<template>' + link + '</template>' + section, workato), false)
  assert.equal(primaryDeclaration(title + link + '<div hidden>' + section + '</div>', workato), false)
  assert.equal(primaryDeclaration(title + link + link + section, workato), false)
  assert.equal(primaryDeclaration(title + '<base href="https://example.com/">' + link + section, workato), false)
  assert.equal(primaryDeclaration(title + link.replace('>', ' integrity="sha256-invalid">') + section, workato), false)
})

test('Workato role links require the exact first-party viewer, role ID and anchor', () => {
  const url = 'https://www.workato.com/careers?gh_jid=123#open-roles'
  assert.equal(postURI(url, 123, workato), true)
  assert.equal(postURI(url, 456, workato), false)
  assert.equal(postURI(url.replace('#open-roles', ''), 123, workato), false)
  assert.equal(postURI(url.replace('#open-roles', '&gh_jid=123#open-roles'), 123, workato), false)
  assert.equal(postURI(url.replace('www.workato.com', 'example.com'), 123, workato), false)
})

test('only the reviewed regional parent can carry a different address country', () => {
  const parent = { id: 4038995002, name: 'Region - EMEA', location: 'Porto, Portugal', parent_id: null }
  const office = { id: 4038990002, name: 'London, United Kingdom', location: null, parent_id: parent.id }
  const role = { location: { name: 'London, United Kingdom' }, offices: [office] }
  const index = { nodes: new Map([[parent.id, parent], [office.id, office]]) }

  assert.equal(geography(role, index).sourceNativeCountryConflict, true)
  const result = geography(role, index, isWorkatoAdministrativeOfficeAncestor)
  assert.equal(result.country, 'United Kingdom')
  assert.equal(result.sourceNativeCountryEvidence.administrativeAncestors[0].ancestor.id, parent.id)
  index.nodes.set(parent.id, { ...parent, name: 'Portugal office' })
  assert.equal(geography(role, index, isWorkatoAdministrativeOfficeAncestor).sourceNativeCountryConflict, true)
})

test('the Workato remote clause requires an explicit supported list that includes the posted worksite', () => {
  const role = { sourceNativeContentText: 'Location: Remote \u2014 We are hiring candidates based in Germany, the Netherlands, and Spain.' }
  assert.deepEqual(resolveWorkatoWorksites(role, new Set(['Spain'])), new Set(['Germany', 'Netherlands', 'Spain']))
  assert.equal(resolveWorkatoWorksites(role, new Set(['India'])), null)
  assert.equal(resolveWorkatoWorksites({ sourceNativeContentText: 'Location: Remote' }, new Set(['Spain'])), null)
  assert.equal(resolveWorkatoWorksites({ sourceNativeContentText: role.sourceNativeContentText.replace('Spain', 'APAC') }, new Set(['Germany'])), null)
})
