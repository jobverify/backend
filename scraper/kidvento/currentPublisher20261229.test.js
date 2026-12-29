import assert from 'node:assert/strict'
import test from 'node:test'

import baselines from './native.scope.json' with { type: 'json' }
import { runNativeInventory } from './native.js'
import { verifyGoogleSitesPublisher } from './publisherChain.js'

const home = 'https://www.kidvento.com/'
const careers = 'https://www.kidvento.com/careers'
const native = 'https://kidvento.keka.com/careers'
const profile = baselines.$publisher.alternatives.find(row => row.baseJs.includes('.ea3siw6SvjA.'))
const closingProfile = baselines.$publisher.alternatives.find(row => row.baseJs.includes('.iiAsOhms3pg.'))
const gapiScript = '<script nonce="synthetic" src="https://apis.google.com/js/client.js?onload=gapiLoaded"></script>'

// Synthetic declaration controls. The four current public programs are verified separately against their original responses.
const official = `<html><head><title>Careers</title><meta property="og:url" content="${careers}"></head><body>
<div data-url="${native}" jscontroller="N0NZx" jsname="jkaScf" aria-label="Whole page embed, Careers at Kidvento Education and Research">
<iframe title="Careers" jsname="WMhH6e" src="${profile.bridge}" width="600" height="360"></iframe></div>
<script id="base-js" nonce="synthetic" src="${profile.baseJs}"></script>${gapiScript}</body></html>`

for (const [label, reviewed] of [['opening KT', profile], ['closing vw', closingProfile]]) {
  test(`Kidvento ${label} declaration selects its exact paired publisher profile`, async () => {
    assert.equal(reviewed.controller, reviewed.baseJs.replace('/m=view', '/m=N0NZx'))
    assert.equal(reviewed.baseJsSha256, baselines.$renderers[reviewed.baseJs])
    assert.equal(reviewed.controllerSha256, baselines.$renderers[reviewed.controller])
    const reads = []
    await assert.rejects(verifyGoogleSitesPublisher(async url => {
      reads.push(url)
      assert.equal(url, careers)
      return official.replace(profile.baseJs, reviewed.baseJs)
    }, baselines.$publisher), /declared active GAPI callback changed/)
    assert.deepEqual(reads, [careers])
  })
}

for (const [label, mutate, message] of [
  ['an unreviewed exact base URL', html => html.replace(profile.baseJs, `${profile.baseJs}?uncaptured=1`), /declared classic controller client changed/],
  ['an inactive controller', html => html.replace('id="base-js"', 'id="base-js" type="application/json"'), /declared classic controller client changed/],
  ['an unrelated embed', html => html.replace(native, 'https://other.keka.com/careers'), /active and visible native embed missing/],
  ['a different public bridge', html => html.replace(profile.bridge, baselines.$publisher.bridge), /owned bridge frame changed/],
  ['a hidden native embed', html => html.replace('jscontroller="N0NZx"', 'hidden jscontroller="N0NZx"'), /active and visible native embed missing/],
  ['a mismatched GAPI nonce', html => html.replace(gapiScript, gapiScript.replace('nonce="synthetic"', 'nonce="foreign"')), /GAPI bootstrap missing or inactive/],
]) {
  test(`Kidvento rejects ${label} before any downstream read`, async () => {
    const reads = []
    await assert.rejects(verifyGoogleSitesPublisher(async url => {
      reads.push(url)
      assert.equal(url, careers)
      return mutate(official)
    }, baselines.$publisher), message)
    assert.deepEqual(reads, [careers])
  })
}

for (const [status, headers] of [[403, {}], [429, {}], [200, { 'cf-mitigated': 'challenge' }]]) {
  test(`Kidvento stops at a publisher access boundary HTTP ${status}`, async () => {
    const reads = []
    await assert.rejects(runNativeInventory({ fetchImpl: async (url, init) => {
      reads.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      return Object.defineProperty(new Response('<title>Access denied</title>', { status, headers }), 'url', { value: url })
    } }), { status, failureKind: 'blocked_or_access_denied', abortRetries: true })
    assert.deepEqual(reads, [home])
  })
}
