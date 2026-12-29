import assert from 'node:assert/strict'
import test from 'node:test'
import { currentQuadeyeObservationURLs, isCurrentQuadeyeObservation, readCurrentQuadeyeRound } from './currentObservation20261129.js'

const current = '/_next/static/chunks/0bepvbb8xvflo.js'
const December19 = '/_next/static/chunks/1ibo2y1vcdxuy.js'
const page = (...sources) => '<html><head>' + sources.map(source => '<script src="' + source + '"></script>').join('') + '</head></html>'
const publisher = 'https://www.quadeye.com'

test('Quadeye recognizes exactly the newly declared job renderer alongside reviewed history', () => {
  assert.equal(isCurrentQuadeyeObservation(page(current)), true)
  assert.equal(isCurrentQuadeyeObservation(page(December19)), true)
  assert.equal(isCurrentQuadeyeObservation(page(current.replace('0bep', '1bep'))), false)
  assert.ok(currentQuadeyeObservationURLs.includes(publisher + current))
})

test('Quadeye still rejects a mixed deployment and an incomplete current declaration before public data access', async () => {
  const io = { read() { assert.fail('No requests may use an ambiguous or incomplete carrier') } }
  await assert.rejects(readCurrentQuadeyeRound(io, { text: page(December19, current) }), /unique reviewed current publisher cohort/)
  await assert.rejects(readCurrentQuadeyeRound(io, { text: page(current) }), /literal Flight records/)
})
