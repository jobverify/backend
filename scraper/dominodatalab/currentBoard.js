import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { explicitGreenhouseWorksites, readPublishedGreenhouseBoard, rosterText, runPairedGreenhouseRoster } from '../../scraper-support/native-sources/declaredGreenhouse/pairedPublicRoster.js'

const HOME = 'https://domino.ai/careers'
const EMBED = 'https://boards.greenhouse.io/embed/job_board/js?for=dominodatalab'
const BOARD = 'https://job-boards.greenhouse.io/embed/job_board?for=dominodatalab'
const FEED = 'https://boards-api.greenhouse.io/v1/boards/dominodatalab/jobs?content=true'
const CHUNK = '/_next/static/chunks/10xyf4a9am_5q.js'
const CLIENT_SHA256 = 'eb0d60564d0195bc954b261ee791c1ea912d339fa5f77e7588b671b2dfe2e4e0'
const roleUrl = id => 'https://job-boards.greenhouse.io/dominodatalab/jobs/' + id

function findDeclaredClient(html, gap) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(n => n.tag === 'link' && n.attrs.rel === 'canonical').map(n => n.attrs.href)
  if (!isDeepStrictEqual(activeHead(html).titles, ['AI jobs | Solve the world’s most important problems'])
    || !isDeepStrictEqual(canonical, [HOME])) throw gap('the Domino careers publisher changed')
  const records = readLiteralFlightRecords(html, { allowEmptyAsyncStreams: true })
  if (!records) throw gap('the careers page has no native render model')
  const imports = [...records].flatMap(([id, record]) => {
    if (!record.raw.startsWith('I[') || !record.raw.includes('GreenhouseJobsEmbed')) return []
    const [, chunks, name] = JSON.parse(record.raw.slice(1))
    return name === 'GreenhouseJobsEmbed' && Array.isArray(chunks) ? [{ id, chunks }] : []
  })
  if (imports.length !== 1) throw gap('the declared Greenhouse careers module changed')
  const [{ id, chunks }] = imports
  const rendersModule = value => {
    if (!value || typeof value !== 'object') return false
    if (Array.isArray(value) && value[0] === '$' && value[1] === '$L' + id) return true
    return Object.values(value).some(rendersModule)
  }
  if (![...records.values()].some(record => record.kind === 'model' && rendersModule(record.value))) {
    throw gap('the careers route does not render the declared board')
  }
  const candidates = chunks.filter(chunk => typeof chunk === 'string' && URL.canParse(chunk, HOME))
    .map(chunk => new URL(chunk, HOME)).filter(url => url.origin === new URL(HOME).origin
      && url.pathname === CHUNK && /^\?dpl=[a-zA-Z0-9_-]+$/.test(url.search) && !url.username && !url.password && !url.hash)
  if (candidates.length !== 1 || doc.nodes(n => n.tag === 'script' && n.attrs.src
    && URL.canParse(n.attrs.src, HOME) && new URL(n.attrs.src, HOME).href === candidates[0].href).length !== 1) {
    throw gap('the reviewed board client is no longer declared')
  }
  return candidates[0].href
}

const profile = {
  employer: 'Domino', feed: FEED, surface: BOARD, isPostingUrl: row => row.url === roleUrl(row.id),
  worksites(record) {
    return explicitGreenhouseWorksites(record, (label, row) => {
      const place = rosterText(label).replace(/^Remote\s+/i, '')
      if (/^US(?: \(East Coast\))?$/i.test(place)) return 'United States'
      if (/^UK$/i.test(place)) return 'United Kingdom'
      if (['New York, NY', 'New York City, New York'].includes(place)
        && row.offices?.some(office => office.id === 73723 && office.name === 'Remote US')) return 'United States'
      return nativeLocationCountryName(place)
    })
  },
  async readPublisher({ html, script, gap }) {
    const clientUrl = findDeclaredClient(await html(HOME), gap)
    const client = await script(clientUrl)
    if (createHash('sha256').update(client).digest('hex') !== CLIENT_SHA256 || !client.includes('src:"' + EMBED + '"')) {
      throw gap('the rendered Greenhouse client changed')
    }
    const embed = await script(EMBED)
    const declared = [...embed.matchAll(/^\s*boardURI:\s*'([^']+)',\s*$/gm)].map(match => match[1])
    if (!isDeepStrictEqual(declared, [BOARD])) throw gap('the published embed points to another board')
    const rows = readPublishedGreenhouseBoard(await html(BOARD), {
      board: BOARD, title: 'Jobs at Domino', heading: 'Join our team', roleUrl, gap,
    })
    return { clientUrl, rows }
  },
}

export const runCurrentBoard = (provider, options) => runPairedGreenhouseRoster(provider, profile, options)
