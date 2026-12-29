import assert from 'node:assert/strict'
import test from 'node:test'
import { BOARD, CAREERS, PORTAL, reviewedPublicProgrammes, runCurrentMaveric } from './adrenalin20261206.js'

const shell = main => `<html><head><base href="/CANDMICROSITE/"><script src="assets/js/AdrV.js"></script>
  <script src="assets/js/AdrX.js"></script>${main}</head><body></body></html>`
const current = '<script type="module" src="main-EVITJBM7.js"></script>'
const historical = '<script type="module" src="main-TOAFWZDQ.js"></script>'

test('Maveric accepts each reviewed deployment and rejects an extra or unactivated main declaration', () => {
  assert.equal(reviewedPublicProgrammes(shell(current)).at(-1).url, PORTAL + 'main-EVITJBM7.js')
  assert.equal(reviewedPublicProgrammes(shell(historical)).at(-1).url, PORTAL + 'main-TOAFWZDQ.js')
  assert.equal(reviewedPublicProgrammes(shell(historical + current)), null)
  assert.equal(reviewedPublicProgrammes(shell(current + '<script src="main-unknown.js"></script>')), null)
  assert.equal(reviewedPublicProgrammes(shell(current.replace('type="module"', 'type="text/plain"'))), null)
})

test('Maveric rejects changed supporting program bytes before any native read', async () => {
  const requests = []
  await assert.rejects(runCurrentMaveric({
    requestIntervalMs: 0,
    fetchText: async url => {
      requests.push(url)
      if (url === CAREERS) return `<a href="${BOARD}">Find your next job</a>`
      if (url === PORTAL) return shell(current)
      return 'changed program'
    },
    fetchJson: async () => assert.fail('Native call after an unreviewed program'),
  }), /public inventory\/encoder program changed/)
  assert.deepEqual(requests, [CAREERS, PORTAL, PORTAL + 'assets/js/AdrV.js'])
})
