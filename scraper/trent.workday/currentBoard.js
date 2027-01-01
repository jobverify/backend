import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import {
  getTrentRoleHold, mapTrentPublicJob, observeTrentPublicRole, readTrentJobTiles, readTrentRoleModel,
} from './currentNative20261207.js'

const PAGE_SIZE = 25
const MAX_BOARD_ROWS = 175

function boardPageUrl(board, offset) {
  const url = new URL('search/?q=', board)
  if (offset) url.searchParams.set('startrow', String(offset))
  return url.href
}

function readBoardPage(html, offset) {
  const headings = activeHead(html).titles
  nativeContract(headings.length === 1 && headings[0] === 'trentlimit Jobs', 'the Trent board identity changed')
  const document = readNativeDocument(html)
  const rows = readTrentJobTiles(document)
  const bodies = document.nodes(node => node.tag === 'body')
  nativeContract(bodies.length === 1, 'the Trent listing body is missing')
  const ranges = [...document.text(bodies[0]).matchAll(/Showing (\d+) to (\d+) of (\d+) Jobs/g)]
    .map(match => match.slice(1).map(Number))
  nativeContract(ranges.length === 2 && ranges[0].every((value, i) => value === ranges[1][i]), 'the Trent listing ranges disagree')
  const [start, end, total] = ranges[0]
  // The current publisher displays the page size as the end on later pages.
  // Compare the actual tile count and requested offset before following it.
  nativeContract(total <= MAX_BOARD_ROWS && (total === 0 ? offset === 0 : offset < total)
    && start === (total ? offset + 1 : 0)
    && rows.length === Math.min(PAGE_SIZE, total - offset)
    && (end === rows.length || end === offset + rows.length), 'the Trent page does not reconcile with its native range')
  return { total, rows }
}

async function readBoardRoster(board, read) {
  const first = readBoardPage(await read(boardPageUrl(board, 0)), 0)
  const rows = new Map()
  let page = first
  for (let offset = 0; ; offset += PAGE_SIZE) {
    nativeContract(page.total === first.total, 'the Trent board total changed during pagination')
    for (const row of page.rows) {
      nativeContract(!rows.has(row.id), 'the Trent board repeated a posting across pages')
      rows.set(row.id, row)
    }
    if (rows.size === first.total) return rows
    page = readBoardPage(await read(boardPageUrl(board, offset + PAGE_SIZE)), offset + PAGE_SIZE)
  }
}

const sameTile = (opening, closing) => closing?.url === opening.url
  && closing.title === opening.title && closing.division === opening.division && closing.text === opening.text

const transientRoleReadCodes = new Set([
  'ETIMEDOUT', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET',
])

export async function collectTrentDivision(board, read, source, observedAt, { signal } = {}) {
  const opening = await readBoardRoster(board, read)
  const division = source === 'westside' ? 'Westside' : 'Common'
  const divisionRows = [...opening.values()].filter(row => row.division === division)
  const jobs = [], partialJobs = [], heldRows = [], vacancyObservations = []
  for (const row of divisionRows) {
    let originalText
    try {
      originalText = await read(row.url)
    } catch (error) {
      signal?.throwIfAborted()
      const unavailable = [404, 410].includes(error.httpStatus)
      const transient = !error.httpStatus && (error.name === 'TimeoutError'
        || transientRoleReadCodes.has(error.code) || transientRoleReadCodes.has(error.cause?.code))
      if (!unavailable && !transient) throw error
      heldRows.push({ id: row.id, title: row.title, reason: unavailable ? 'native-role-unavailable' : 'native-role-transport-incomplete' })
      continue
    }
    const proof = { document: readNativeDocument(originalText) }
    const role = readTrentRoleModel(proof, { originalText }, row)
    const reason = getTrentRoleHold(role, source, observedAt)
    const observation = observeTrentPublicRole(role, source, observedAt, reason)
    if (observation) vacancyObservations.push(observation)
    if (!reason) {
      jobs.push(mapTrentPublicJob(role, source, observedAt))
      continue
    }
    heldRows.push({ id: row.id, title: row.title, reason })
    if ((reason === 'native-own-description-empty-or-template' || reason === 'native-local-worksite-unqualified')
      && observation?.country === 'India' && observation.applyUrl) {
      partialJobs.push(mapTrentPublicJob(role, source, observedAt, { detailComplete: false }))
    }
  }
  const closing = await readBoardRoster(board, read)
  nativeContract(opening.size === closing.size && [...opening.values()].every(row => sameTile(row, closing.get(row.id))),
    `the Trent board changed while ${division} role details were collected`)
  return { jobs: [...jobs, ...partialJobs], completeJobCount: jobs.length, partialJobCount: partialJobs.length, heldRows,
    vacancyObservations, boardTotal: opening.size, division, divisionTotal: divisionRows.length }
}
