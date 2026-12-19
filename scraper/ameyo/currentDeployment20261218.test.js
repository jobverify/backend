import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-corporate-prefix-20261218.json.gz', import.meta.url))))
const sdkURL = 'https://w.recruiterbox.com/static/client-src-served/widget/2176/rbox_api.js'

// These are original public responses. Stop at the first real native request:
// a corporate-only capture cannot establish any native role or inventory.
function prefix(change = () => {}) {
  const controller = new AbortController(), reason = Error('Intentional end of original corporate-only capture')
  const calls = []
  return { calls, reason, options: { signal: controller.signal, requestIntervalMs: 0, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    if (calls.length === fixture.packets.length) {
      assert.equal(url, sdkURL)
      controller.abort(reason)
      throw reason
    }
    const packet = fixture.packets.find(packet => packet.requestedUrl === url)
    assert.ok(packet); assert.ok(!calls.includes(url), 'Each original corporate prefix response is consumed once')
    const body = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(createHash('sha256').update(body).digest('hex'), packet.bodySha256)
    const page = { ...packet, text: body.toString('utf8') }
    change(page); calls.push(url)
    return Object.defineProperty(new Response(page.text, { status: page.status, headers: page.headers }), 'url', { value: page.responseUrl })
  } } }
}

test('reviewed December 18 corporate programs reach only their declared native tenant', async () => {
  const io = prefix()
  await assert.rejects(run(io.options), error => error === io.reason)
  assert.equal(io.calls.length, 18)
})

test('only the already reviewed runtime deployment telemetry literal may vary', async () => {
  const io = prefix(page => {
    if (page.requestedUrl.includes('/turbopack-')) {
      assert.ok(page.text.includes('dpl_7T1KYeewmgr178cuSZ5meinthut9'))
      page.text = page.text.replace('dpl_7T1KYeewmgr178cuSZ5meinthut9', 'dpl_FiniteTelemetryTest')
    }
  })
  await assert.rejects(run(io.options), error => error === io.reason)
  assert.equal(io.calls.length, 18)
})

for (const filename of ['0.ho4i9.xfefh.js', '0n8nlyxi-drgs.js', '0vi8ipico71-6.js', '0ok2a-opfgic~.js', 'turbopack-10_24g.r4q5.6.js']) {
  test('unreviewed executable changes remain blocked in ' + filename, async () => {
    const io = prefix(page => { if (page.requestedUrl.endsWith('/' + filename)) page.text += ';globalThis.unreviewedRecruitmentRule=true;' })
    await assert.rejects(run(io.options), /whole reviewed recruitment client program profile changed/)
    assert.equal(io.calls.at(-1), 'https://exotel.com/_next/static/chunks/' + filename)
  })
}

test('an unreviewed runtime module reference is not treated as deployment telemetry', async () => {
  const io = prefix(page => {
    if (page.requestedUrl.includes('/turbopack-')) {
      assert.ok(page.text.includes('0.ho4i9.xfefh.js'))
      page.text = page.text.replace('0.ho4i9.xfefh.js', 'different-native-client.js')
    }
  })
  await assert.rejects(run(io.options), /whole reviewed recruitment client program profile changed/)
  assert.equal(io.calls.length, 8)
})

for (const [name, markup] of [
  ['hidden base', '<base hidden href="https://foreign.invalid/">'],
  ['base under hidden parent', '<div hidden><base href="https://foreign.invalid/"></div>'],
  ['hidden external program', '<script hidden src="https://foreign.invalid/extra.js"></script>'],
  ['program under hidden parent', '<div hidden><script src="https://foreign.invalid/extra.js"></script></div>'],
  ['hidden inline program', '<script hidden>globalThis.changedHiringRule=true</script>'],
]) test('browser-active ' + name + ' cannot escape corporate qualification', async () => {
  const io = prefix(page => {
    if (page.requestedUrl.endsWith('/about-us/careers/')) page.text = page.text.replace('</head>', markup + '</head>')
  })
  await assert.rejects(run(io.options), /(?:base URL|hidden executable)/)
  assert.equal(io.calls.length, 3)
})

test('template contents remain inert when checking corporate executable carriers', async () => {
  const io = prefix(page => {
    if (page.requestedUrl.endsWith('/about-us/careers/')) page.text = page.text.replace('</head>', '<template><base href="https://foreign.invalid/"><script src="https://foreign.invalid/extra.js"></script></template></head>')
  })
  await assert.rejects(run(io.options), error => error === io.reason)
  assert.equal(io.calls.length, 18)
})

for (const [name, change] of [
  ['a data script', tag => tag.replace('<script ', '<script type="application/json" ')],
  ['a non-executing modern-browser nomodule script', tag => tag.replace('<script ', '<script nomodule ')],
  ['an unreviewed event handler', tag => tag.replace('<script ', '<script onload="globalThis.changedHiringRule=true" ')],
  ['MathML content', tag => '<math>' + tag + '</script></math><script>'],
  ['SVG content', tag => '<svg>' + tag + '</script></svg><script>'],
]) test('the reviewed external program must remain active HTML, not ' + name, async () => {
  const io = prefix(page => {
    if (page.requestedUrl.endsWith('/about-us/careers/')) {
      const found = page.text.match(/<script\s+[^>]*src="[^"]*0-5ym0i88y-cp\.js"[^>]*>/)
      assert.ok(found); page.text = page.text.replace(found[0], change(found[0]))
    }
  })
  await assert.rejects(run(io.options), /active HTML executable/)
  assert.equal(io.calls.length, 3)
})

for (const attribute of ['type="application/json"', 'nomodule', 'type="application/ld+json"']) {
  test('native Flight authority must remain executable rather than ' + attribute, async () => {
    const io = prefix(page => {
      if (page.requestedUrl.endsWith('/about-us/careers/')) {
        assert.ok(page.text.includes('<script>self.__next_f'))
        page.text = page.text.replaceAll('<script>self.__next_f', '<script ' + attribute + '>self.__next_f')
      }
    })
    await assert.rejects(run(io.options), /(?:active HTML executable|native JSON metadata)/)
    assert.equal(io.calls.length, 3)
  })
}
for(const[name,markup]of[
 ['attribute selector','<style>a[href="/about-us/careers/"]{display:none}</style>'],
 ['ancestor opacity','<style>body{opacity:0}</style>'],
 ['conditional stylesheet','<style>@media (min-width:1px){a[href="/about-us/careers/"]{visibility:hidden}}</style>'],
 ['hidden-parent active stylesheet','<div hidden><style>a[href="/about-us/careers/"]{display:none}</style></div>'],
])test('corporate visual authority rejects '+name+' hiding the required handoff',async()=>{const io=prefix(page=>{if(page.requestedUrl==='https://exotel.com/ameyo-contact-center-by-exotel/')page.text=page.text.replace('</head>',markup+'</head>')});await assert.rejects(run(io.options),/visible.*handoff|handoff.*visible/);assert.equal(io.calls.length,3)})
for(const[name,markup]of[
 ['true inert template','<template><style>a[href="/about-us/careers/"]{display:none}</style></template>'],
 ['HTML comment','<!--<style>a[href="/about-us/careers/"]{display:none}</style>-->'],
 ['unrelated original style','<style>p.marketing-only{display:none}</style>'],
])test(name+' does not erase a published visible Careers handoff',async()=>{const io=prefix(page=>{if(page.requestedUrl==='https://exotel.com/ameyo-contact-center-by-exotel/')page.text=page.text.replace('</head>',markup+'</head>')});await assert.rejects(run(io.options),e=>e===io.reason);assert.equal(io.calls.length,18)})
test('JSON metadata stylesheet text does not become a published CSS hiding rule',async()=>{const io=prefix(page=>{if(page.requestedUrl==='https://exotel.com/ameyo-contact-center-by-exotel/')page.text=page.text.replace('</head>','<script type="application/ld+json">'+JSON.stringify({note:'<style>a[href="/about-us/careers/"]{display:none}</style>'})+'</script></head>')});await assert.rejects(run(io.options),e=>e===io.reason);assert.equal(io.calls.length,18)})
