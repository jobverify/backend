import assert from 'node:assert/strict'
import test from 'node:test'
import { CAREERS_URL, readCurrentNoBrokerPage } from './currentNative20261117.js'

const bootURLs = [
  'https://assets.nobroker.in/nb-new/697.8f7aeb88920c4f37cf2f.js',
  'https://assets.nobroker.in/nb-new/main.b680efdab59d8c541842.js',
  'https://assets.nobroker.in/nb-new/7/7.892d7584975eac6fe95c.chunk.js',
  'https://assets.nobroker.in/nb-new/22/22.c94341c72009d263e8dd.chunk.js',
  'https://assets.nobroker.in/nb-new/43/43.05633ed9cdf9a96871ef.chunk.js',
  'https://assets.nobroker.in/nb-new/careers/careers.850045f021215d909e0c.chunk.js',
]

// A synthetic document tests the declarations observed on the current careers page.
const career = `<html><head>
<title>Flats, Houses, Apartments for Rent, Buy, Sale Without Brokerage in India</title>
<link rel="canonical" href="${CAREERS_URL}">
<script type="application/ld+json">{"@type":"WebSite","url":"https://www.nobroker.in"}</script>
</head><body><section class="nb__2PpJ3"><h1>Careers at NoBroker</h1><p>Join an amazing team</p></section>
${bootURLs.map((url, index) => `<script async crossorigin="anonymous" data-chunk="${index < 2 ? 'main' : 'careers'}" src="${url}"></script>`).join('')}
</body></html>`

test('NoBroker accepts the currently declared career program tuple', () => {
  const result = readCurrentNoBrokerPage(career, CAREERS_URL)
  assert.equal(result.programmeProfileId, 'current-20261228')
  assert.deepEqual(result.bootURLs, bootURLs)
})

test('NoBroker still rejects a different program, mixed releases, and new execution attributes', () => {
  for (const changed of [
    career.replace(bootURLs[4], bootURLs[4].replace('assets.nobroker.in', 'example.invalid')),
    career.replace(bootURLs[4], 'https://assets.nobroker.in/nb-new/42/42.6ae35ef0ad3d17b3c0e5.chunk.js'),
    career.replace(`src="${bootURLs[4]}"`, `src="${bootURLs[4]}" onload="unreviewed()"`),
  ]) {
    assert.notEqual(changed, career)
    assert.throws(() => readCurrentNoBrokerPage(changed, CAREERS_URL), /boot programme binding changed/)
  }
})
