import assert from 'node:assert/strict'
import test from 'node:test'
import { runCurrentAppInventivPublic } from './currentPublic20261219.js'

const entry = 'https://appinventiv.com/career/'
const js = 'https://appinventiv.com/wp-content/themes/twentynineteen-child/js/'
const version = '1798457918'
const modal = js + 'career_old.js?ver=' + version
const apply = js + 'career-apply.js?ver=' + version

function homepage(modalProgram, applyProgram) {
  const configuration = { ajaxUrl: 'https://appinventiv.com/wp-admin/admin-ajax.php', action: 'appin_jobs_apply', nonce: '0000000000' }
  return '<html><head><title>Careers at Appinventiv | Build the Future of Digital</title><link rel="canonical" href="' + entry + '"></head><body>'
    + '<script id="careerjsold-js" defer src="' + modalProgram + '"></script>'
    + '<script id="career-apply-js-extra">var appinCareerApply=' + JSON.stringify(configuration) + ';</script>'
    + '<script id="career-apply-js" defer src="' + applyProgram + '"></script></body></html>'
}

function exercise(html) {
  const calls = []
  const pending = runCurrentAppInventivPublic({ fetchImpl: async url => {
    calls.push(url)
    assert.equal(url, entry)
    const response = new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    return Object.defineProperty(response, 'url', { value: url })
  } })
  return { calls, pending }
}

test('AppInventiv admits the observed declarations and still checks the complete inline styles', async () => {
  const { calls, pending } = exercise(homepage(modal, apply))
  await assert.rejects(pending, /complete inherited inline styles changed/)
  assert.deepEqual(calls, [entry])
})

test('AppInventiv rejects a mixture of the known career program deployments before any client read', async () => {
  const { calls, pending } = exercise(homepage(modal, apply.replace(version, '1797343082')))
  await assert.rejects(pending, /authored executable script attributes changed/)
  assert.deepEqual(calls, [entry])
})
