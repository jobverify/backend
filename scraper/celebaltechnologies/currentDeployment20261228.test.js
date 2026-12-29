import assert from 'node:assert/strict'
import test from 'node:test'
import { readCollection20261206, usesCollection20261206 } from './currentCollection20261206.js'
import prior from './collectionProfile20261219.json' with { type: 'json' }

const list = '/_next/static/chunks/pages/careers-bad0b5b6681eceac.js'
const app = '/_next/static/chunks/pages/_app-475f8e5ec348c874.js'
const shared = '/_next/static/chunks/9512-5a46924e5d77ea2a.js'
const build = 'JzKL3blmitB7fYsVthNg8'

function publisher(changes = new Map()) {
  const nextData = { ...prior.pages.list.data, buildId: build }
  const scripts = prior.pages.list.scripts.map(({ src, ...attributes }) => {
    if (!src) return '<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify(nextData) + '</script>'
    const path = (changes.get(src) ?? src).replace('{buildId}', build)
    return '<script src="' + path + '"' + Object.keys(attributes).map(key => ' ' + key).join('') + '></script>'
  })
  return '<html><head><title>Careers - Celebal Technologies</title><meta name="description" content="Empower the future you imagine">'
    + scripts.join('') + '</head><body><a href="https://celebaltech.com/about-us/office-locations">Office Worldwide Locations</a></body></html>'
}

test('Celebal recognizes the current declaration cohort but still pins the complete careers program', async () => {
  const replacements = new Map([
    [new URL(prior.listClient.url).pathname, list],
    ['/_next/static/chunks/pages/_app-c6bddec37adf0d18.js', app],
    ['/_next/static/chunks/9512-eadf6e1e03f57edd.js', shared],
  ])
  const html = publisher(replacements)
  assert.equal(usesCollection20261206(html), true)
  const calls = []
  const run = value => readCollection20261206({ html: value, now: () => '2026-12-28T18:34:50.924Z',
    readText: async url => { calls.push(url); return 'unreviewed program bytes' } })
  await assert.rejects(run(html), /client program changed/)
  assert.deepEqual(calls, ['https://celebaltech.com' + list])

  calls.length = 0
  await assert.rejects(run(html.replace(app, '/_next/static/chunks/pages/_app-c6bddec37adf0d18.js')), /script declaration changed/)
  assert.deepEqual(calls, [])
})
