import assert from 'node:assert/strict'
import test from 'node:test'

import { PUBLIC_LEVER_PROFILES } from '../../scraper-support/native-sources/publicLeverChannels/nativeCareers.js'
import { currentNuxtRoutes } from '../../scraper-support/native-sources/publicLeverChannels/routeEvidence.js'
import { qualifyVgsBoard } from './currentScope.js'

const profile = PUBLIC_LEVER_PROFILES.verygoodsecurityindia
const past = profile.declaration
const current = past.reviewedAlternates[0]
const page = (url, originalText, bodySHA256) => ({ url, originalText, bodySHA256, usable: true, transportQualified: true,
  bodyBase64: Buffer.from(originalText).toString('base64') })
const routesFor = deployment => deployment.routes.map(route => page(new URL(route.path, profile.primaryURL).href,
  `<script type="module" src="${deployment.router.scriptSpecifier}"></script><link rel="modulepreload" href="${route.componentSpecifier}">
  <div id="lever-jobs-container"></div><a href="#lever-jobs-container">Open roles</a>`))

test('matches the updated router, both components and the exact Lever widget', async () => {
  const router = current.routes.map(route => {
    const basename = route.scriptURL.split('/').at(-1)
    return `name:\`${route.name}\`,path:\`${route.path}\`,component:()=>J(()=>import(\`./${basename}\`)`
  }).join(',')
  const assets = new Map([[current.router.scriptURL, page(current.router.scriptURL, router, current.router.scriptSHA256)],
    ...current.routes.map(route => [route.scriptURL, page(route.scriptURL,
      `accountName:\`verygoodsecurity\`,src:\`${past.embed.scriptURL}\``, route.scriptSHA256)]),
    [past.embed.scriptURL, page(past.embed.scriptURL, 'Reviewed widget fixture', past.embed.scriptSHA256)]])
  const proof = {}, allowed = new Set()
  assert.equal(await currentNuxtRoutes(profile, routesFor(current), async url => assets.get(url), allowed, proof), true)
  assert.deepEqual([...allowed], [...assets.keys()])
  assert.equal(proof.nativeEmbedRecordedBytesMatch, true)
})

test('holds a page that activates two reviewed router deployments', async () => {
  const routes = routesFor(current)
  routes[0].originalText += `<script type="module" src="${past.router.scriptSpecifier}"></script>`
  await assert.rejects(currentNuxtRoutes(profile, routes, () => assert.fail('Ambiguous router must stop acquisition'), new Set(), {}),
    /no unique reviewed deployment/)
})

const role = (jobId, countries, unresolved = false) => ({ jobId, sourceCurrentNativePostingIdentityQualified: true,
  sourceNativeDetailQualified: true, sourceNativeCountries: countries, sourceNativeCountryEvidence: { unresolved } })
const audit = observations => {
  const phase = { qualified: true, nativeEmbedRecordedBytesMatch: true, nativeGroupedCollectionComplete: true,
    nativePostIds: observations.map(row => row.jobId) }
  return { countryFilter: 'India', opening: { ...phase }, closing: { ...phase }, observations,
    observationHistory: observations.map(row => ({ id: row.jobId, earlier: structuredClone(row) })) }
}

test('verifies multiple foreign worksites without assigning a single country', () => {
  const scope = qualifyVgsBoard(audit([role('1', ['United States', 'Canada']), role('2', ['United Kingdom', 'Spain'])]), [])
  assert.equal(scope.configuredIndiaVacancies, 0)
  assert.equal(scope.lifecycleCleanupAllowed, false)
})

test('holds incomplete worksites and requires an exact India role to reach the output', () => {
  assert.equal(qualifyVgsBoard(audit([role('1', ['United States'], true)]), []), null)
  const india = role('2', ['India'])
  assert.equal(qualifyVgsBoard(audit([india]), []), null)
  assert.equal(qualifyVgsBoard(audit([india]), [india]).configuredIndiaVacancies, 1)
})
