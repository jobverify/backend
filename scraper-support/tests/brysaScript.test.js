import assert from 'node:assert/strict'
import test from 'node:test'

import { selectBrysaControllerProfile } from '../../scraper/brysa/currentNative20261206.js'
import { ABOUT_URL, CAREERS_URL, CONTACT_URL, HOMEPAGE_URL, createBrysaScraper } from '../../scraper/brysa/script.js'
import { readNativeDocument } from '../utils/activeNativeHtml.js'

const oldCommon = 'https://static.zohocdn.com/recruit/javascript/career-website-common.67c9938d709580c6a75f8bc7b6538152.js'
const currentCommon = 'https://static.zohocdn.com/recruit/javascript/career-website-common.bc1cf3578d906185d8d91593cb9457d7.js'
const currentDetail = 'https://static.zohocdn.com/recruit/javascript/career-website-detailapply.19e80cc4f06aa2c7973032a68df6fcfb.js'
const script = url => `<script src="${url}"></script>`

test('Brysa selects the exact current Zoho controller pair from one active declaration', () => {
  const profile = selectBrysaControllerProfile(readNativeDocument(script(currentCommon)))
  assert.deepEqual(profile.common, [currentCommon, '12ca4d9c431013a541e0aaac189317f345198214b6cee216bbd83c5397c6aeff'])
  assert.deepEqual(profile.detailapply, [currentDetail, '6065a06933effe42771de2dff5f8ed4003b38371e85ae349475cdc33e4d00c7a'])
  const historical = selectBrysaControllerProfile(readNativeDocument(script(oldCommon)))
  assert.equal(historical.common[0], oldCommon)
  assert.match(historical.detailapply[0], /detailapply\.032c54927f87a6f2c52fd1b0d077a85d\.js$/)
})

for (const [name, html] of [
  ['both controller releases', script(currentCommon) + script(oldCommon)],
  ['a changed exact URL', script(`${currentCommon}?candidate=unreviewed`)],
  ['a duplicate declaration', script(currentCommon).repeat(2)],
  ['an inactive declaration', `<template>${script(currentCommon)}</template>`],
]) {
  test(`Brysa refuses ${name}`, () => {
    assert.throws(() => selectBrysaControllerProfile(readNativeDocument(html)), /native controller declaration changed/)
  })
}

const corporatePages = new Map([
  [HOMEPAGE_URL, 'Brysa AI | Salesforce Consulting, AI &amp; Digital Transformation Experts'],
  [ABOUT_URL, 'About Brysa | Salesforce, AI &amp; Digital Transformation Experts'],
  [CONTACT_URL, 'Get in Touch with Brysa for Crm and Salesforce Support Today'],
])

for (const [status, headers] of [[401, {}], [403, {}], [429, {}], [451, {}], [200, { 'cf-mitigated': 'challenge' }]]) {
  test(`Brysa stops after an unavailable or challenged native board HTTP ${status}`, async () => {
    const requests = []
    await assert.rejects(createBrysaScraper().run({ fetchImpl: async (url, init) => {
      requests.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      if (corporatePages.has(url)) {
        const body = `<html><head><title>${corporatePages.get(url)}</title><link rel="canonical" href="${url}"></head>
        <body><p>Brysa Salesforce consulting</p></body></html>`
        return Object.defineProperty(new Response(body), 'url', { value: url })
      }
      assert.equal(url, CAREERS_URL)
      return Object.defineProperty(new Response('<title>Access denied</title>', { status, headers }), 'url', { value: url })
    } }), error => error.status === status && error.abortRetries === true)
    assert.deepEqual(requests, [...corporatePages.keys(), CAREERS_URL])
  })
}
