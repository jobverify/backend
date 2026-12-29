import assert from 'node:assert/strict'
import test from 'node:test'

import { CAREERS_MODULE_URL, CAREERS_URL, HOMEPAGE_URL, hasOfficialHomepageSignal, run } from './script.js'

const publisher = (url, title, body) => '<!doctype html><html><head><title>' + title + '</title>'
  + '<link rel="canonical" href="' + url + '">'
  + '<script type="module" src="' + CAREERS_MODULE_URL + '"></script></head>'
  + '<body><div id="root">' + body + '</div></body></html>'

const home = publisher(HOMEPAGE_URL, 'SimplyFI · AI agents for trade, banking and lending operations',
  '<nav><a href="/careers">Careers</a></nav>')

const listing = href => publisher(CAREERS_URL, 'Careers · Build the agentic layer for finance · SimplyFI',
  '<div class="roles-count-bar">1 role across 1 team</div><div class="roles-list">'
  + '<a class="role-item-link" href="' + href + '" aria-label="View role: AI Engineer">'
  + '<h3 class="role-title">AI Engineer</h3><span class="team-badge">Engineering</span>'
  + '<span class="type-badge">Full-time</span><p class="role-desc">Build finance models.</p>'
  + '<span class="role-meta-item">Bengaluru</span><span class="role-meta-item">5+ years</span>'
  + '</a></div>')

const page = (url, html, status = 200, contentType = 'text/html') => ({
  url, html, status, headers: { 'content-type': contentType },
})

test('SimplyFI binds current homepage identity to the active exact Careers handoff', () => {
  assert.equal(hasOfficialHomepageSignal(home), true)
  assert.equal(hasOfficialHomepageSignal(home.replace('href="/careers"', 'href="https://other.example/careers"')), false)
  assert.equal(hasOfficialHomepageSignal(home.replace('<nav>', '<template>').replace('</nav>', '</template>')), false)
  assert.equal(hasOfficialHomepageSignal(home.replace('https://www.simplyfi.tech/', 'https://other.example/')), false)
})

test('SimplyFI stops after the verified homepage if its declared careers handoff is absent', async () => {
  const calls = []
  await assert.rejects(run({
    fetchPage: async url => {
      calls.push(url)
      return page(url, home.replace('href="/careers"', 'href="/about"'))
    },
  }), { failureKind: 'coverage_gap', abortRetries: true })
  assert.deepEqual(calls, [HOMEPAGE_URL])
})

test('SimplyFI does not admit a decorated role action or an off-origin detail', async () => {
  for (const href of ['/careers/role?r=r1&action=apply', 'https://other.example/careers/role?r=r1']) {
    const calls = []
    await assert.rejects(run({
      fetchPage: async url => {
        calls.push(url)
        return page(url, url === HOMEPAGE_URL ? home : listing(href))
      },
    }), /unsupported detail destination/)
    assert.deepEqual(calls, [HOMEPAGE_URL, CAREERS_URL])
  }
})

test('SimplyFI fails closed on an unreviewed public role module', async () => {
  const calls = []
  await assert.rejects(run({
    fetchPage: async url => {
      calls.push(url)
      if (url === HOMEPAGE_URL) return page(url, home)
      if (url === CAREERS_URL) return page(url, listing('/careers/role?r=r1'))
      return page(url, 'const changed = []', 200, 'application/javascript')
    },
  }), /reviewed public role module changed/)
  assert.deepEqual(calls, [HOMEPAGE_URL, CAREERS_URL, CAREERS_MODULE_URL])
})

test('SimplyFI stops on a terminal response before following its careers declaration', async () => {
  const calls = []
  await assert.rejects(run({
    fetchPage: async url => {
      calls.push(url)
      return page(url, home, 403)
    },
  }), { failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false })
  assert.deepEqual(calls, [HOMEPAGE_URL])
})
