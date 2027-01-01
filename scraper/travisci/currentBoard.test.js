import assert from 'node:assert/strict'
import test from 'node:test'
import { PUBLIC_WORKABLE_PROFILES } from '../../scraper-support/native-sources/publicWorkableSources/nativeCareers.js'
import { publicURLs } from '../../scraper-support/native-sources/publicWorkableSources/nativeData.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { isVerifiedEmptyEvidence, readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD_ALIAS, IMPRINT } from './currentBoard.js'

const profile = PUBLIC_WORKABLE_PROFILES.find(item => item.source === 'travisci')
const urls = publicURLs(profile)
const now = () => '2026-12-30T09:00:00.000Z'
const empty = '# Travis CI \u2014 All Open Positions\n\n> Last updated: 2026-12-30\n\n' +
  '| Title | Department | Location | Type | Salary | Posted | Details |\n' +
  '|-------|-----------|----------|------|--------|--------|---------|\n\n---\n' +
  'Powered by [Workable](https://www.workable.com)\n'
const snapshot = [IMPRINT, BOARD_ALIAS, urls.board, urls.account, urls.widget, profile.markdownURL]
const registered = () => createCatalogScraper(getScraperCatalog().find(item => item.source === profile.source))

function transport(context, { closingLocation = urls.board, hiddenLink = false } = {}) {
  let clock = Date.parse(now()), aliasVisits = 0
  context.mock.method(Date, 'now', () => { clock += 1700; return clock })
  const calls = []
  const data = new Map([
    [IMPRINT, ['text/html', `<head><title>Imprint - Travis CI</title></head><article id="imprint">
      <address>Travis CI GmbH, Germany</address><a href="${BOARD_ALIAS}"${hiddenLink ? ' hidden' : ''}>Work with Travis CI</a></article>`]],
    [urls.board, ['text/html', `<head><title>Travis CI - Current Openings</title><link rel="canonical" href="${urls.board}">
      <meta name="subdomain" content="travisci"><meta name="account" content="${profile.accountUid}"></head>`]],
    [urls.account, ['application/json', JSON.stringify({ id: profile.accountId, uid: profile.accountUid,
      subdomain: 'travisci', name: 'Travis CI', url: 'https://travis-ci.com' })]],
    [urls.widget, ['application/json', JSON.stringify({ name: 'Travis CI', jobs: [] })]],
    [profile.markdownURL, ['text/markdown', empty]],
  ])
  return { calls, now, async fetchImpl(url, init) {
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    calls.push(url)
    let response
    if (url === BOARD_ALIAS) {
      response = new Response(null, { status: 301, headers: { Location: ++aliasVisits === 1 ? urls.board : closingLocation } })
    } else {
      const packet = data.get(url)
      assert.ok(packet, `Unexpected public read ${url}`)
      response = new Response(packet[1], { headers: { 'content-type': packet[0] } })
    }
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }
}

test('Travis CI verifies an empty configured board after checking the imprint and alias twice', async context => {
  const replay = transport(context)
  const jobs = await registered().run(replay)
  assert.deepEqual(replay.calls, [...snapshot, ...snapshot])
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.configuredPublicCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete, false)
  assert.equal(isVerifiedEmptyEvidence(readInventoryEvidence(jobs)), true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Travis CI keeps a changed alias destination unverified after the closing check', async context => {
  const replay = transport(context, { closingLocation: 'https://apply.workable.com/unrelated/' })
  await assert.rejects(registered().run(replay), /alias no longer redirects to the expected board/)
  assert.deepEqual(replay.calls, [...snapshot, IMPRINT, BOARD_ALIAS])
})

test('Travis CI rejects a hidden publisher link before reading the alias or roster', async context => {
  const replay = transport(context, { hiddenLink: true })
  await assert.rejects(registered().run(replay), /imprint no longer declares its Workable board/)
  assert.deepEqual(replay.calls, [IMPRINT])
})
