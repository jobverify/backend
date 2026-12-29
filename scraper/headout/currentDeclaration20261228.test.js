import assert from 'node:assert/strict'
import test from 'node:test'
import { CURRENT_HEADOUT_CLIENTS, runCurrentHeadout } from './currentAshby.js'

const assets = 'https://assets.headout.com/hobrandpages/_next/static/chunks/'
const current = assets + 'app/careers/page-92dcf415f9bb8d8f.js'
const route = assets + '73256-fe3969b23f0183f6.js'
const http = assets + '56859-57f96655d950bf51.js'

test('Headout requires the complete declaration context for the current client', async () => {
  const html = '<html><head><title>Careers at Headout — Help the world head out</title>'
    + '<link rel="canonical" href="https://www.headout.com/careers/">'
    + [current, route, http].map(url => '<script src="' + url + '"></script>').join('')
    + '</head></html>'
  const run = careersHtml => runCurrentHeadout({ careersHtml,
    fetchText: () => assert.fail('Unreviewed declarations must stop before program reads'),
    fetchJson: () => assert.fail('Unreviewed declarations must stop before public board reads') })

  assert.ok(CURRENT_HEADOUT_CLIENTS.includes(current))
  await assert.rejects(run(html), /original browser-active base\/program declaration context changed/)
  await assert.rejects(run(html.replace(current, current.replace('92dc', '82dc'))), /advertised jobs client handoff changed/)
})
