import assert from 'node:assert/strict'
import test from 'node:test'
import { MODULE_PROFILES, program, publisher } from './nativeModels.js'

const current = 'index-BvR88TXZ.js'
const synthetic = path => '<html><head><title>Groupon Careers</title>'
  + '<meta name="description" content="Join Groupon and explore open roles, meet our teams.">'
  + '<script type="module" src="/assets/' + path + '"></script></head><body><div id="root"></div></body></html>'

test('Groupon recognizes the new declared graph and still requires the original publisher and program bytes', () => {
  const profile = MODULE_PROFILES.find(value => value.main.path === current)
  assert.ok(profile)
  assert.throws(() => publisher(synthetic(current)), /current whole publisher changed/)
  assert.throws(() => publisher(synthetic('index-unreviewed.js')), /current declared main module changed/)
  assert.throws(() => program('export {}', 'main', profile), /declared main program changed/)
})
