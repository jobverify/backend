import assert from 'node:assert/strict'
import test from 'node:test'
import { run } from './script.js'

const home = 'https://www.outdoors91.com/'
const terms = home + 'terms'
const careers = home + 'career'
const css = home + 'public/build/91/web/css/bundle.css?id=799'
const script = home + 'public/build/91/web/js/bundle-min.js?id=824'

function publisher(stylesheet, controller) {
  return '<html><head><title>Work with us at 91 | Ninety One Careers</title>'
    + '<link href="' + stylesheet + '" rel="preload" as="style" onload="this.onload=null;this.rel=\'stylesheet\'">'
    + '<script src="' + controller + '"></script></head>'
    + '<body><main id="careerMain"><h1>Join our Team</h1><a href="' + terms + '">Terms</a></main></body></html>'
}

function exercise(stylesheet, controller) {
  const pages = new Map([
    [home, '<title>Ninety One Official | Home</title><a href="' + terms + '">Terms</a><a href="' + careers + '">Careers</a>'],
    [terms, '<title>Ninety One Cycles | Terms and Conditions:</title><p>This website www.outdoors91.com is owned and operated by Alphavector (India) Pvt. Ltd bearing Corporate Identity Number U51909GJ1987PTC009908</p>'],
    [careers, publisher(stylesheet, controller)],
  ])
  const calls = []
  const pending = run({ fetchImpl: async url => {
    calls.push(url)
    const response = new Response(pages.get(url) ?? 'unreviewed asset bytes')
    return Object.defineProperty(response, 'url', { value: url })
  } })
  return { calls, pending }
}

test('Alphavector binds the current asset pair and still requires the reviewed stylesheet bytes', async () => {
  const { calls, pending } = exercise(css, script)
  await assert.rejects(pending, /unreviewed presentation stylesheet/)
  assert.deepEqual(calls, [home, terms, careers, css])
})

test('Alphavector rejects a mixed declared asset pair before fetching programs', async () => {
  const { calls, pending } = exercise(css, script.replace('824', '823'))
  await assert.rejects(pending, /accordion controller declaration changed/)
  assert.deepEqual(calls, [home, terms, careers])
})
