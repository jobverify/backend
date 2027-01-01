const API_ORIGIN = 'https://api.github.com'
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024
const MAX_CONTENT_BYTES = 1024 * 1024
const SHA = /^[a-f0-9]{40}$/i
const GROUP_ID = /^[a-f0-9]{16}$/
const SOURCE_ID = /^[a-z0-9][a-z0-9._-]{0,127}$/
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const positiveInteger = value => Number.isSafeInteger(value) && value > 0
const positiveId = value => positiveInteger(value) ? String(value)
  : typeof value === 'string' && /^[1-9][0-9]{0,19}$/.test(value) ? value : null
const timestamp = value => (typeof value === 'string' || value instanceof Date) ? new Date(value).getTime() : NaN
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const validateRepository = repository => {
  if (typeof repository !== 'string' || !/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9][a-z0-9._-]{0,99}$/i.test(repository)
    || repository.split('/').some(part => part.includes('..'))) throw new TypeError('Invalid GitHub repository.')
  return repository
}

const validateBranch = branch => {
  if (typeof branch !== 'string' || branch.length > 200 || !/^[a-z0-9][a-z0-9._/-]*$/i.test(branch)
    || branch.includes('..') || branch.includes('//') || branch.endsWith('/') || branch.endsWith('.')
    || branch.split('/').some(part => part.endsWith('.lock'))) throw new TypeError('Invalid default branch.')
  return branch
}

/** Only the configured default-branch source workflow can authorize repairs. */
export const repairRunContext = event => {
  if (!isRecord(event) || !isRecord(event.repository) || !isRecord(event.workflow_run)) throw new TypeError('Missing trusted source workflow context.')
  const repository = validateRepository(event.repository.full_name)
  const defaultBranch = validateBranch(event.repository.default_branch)
  const run = event.workflow_run
  // GitHub can put the custom run title in run.name. The workflow file path identifies the workflow.
  const trustedWorkflowPath = run.path === '.github/workflows/scraper.yml'
    || run.path === `.github/workflows/scraper.yml@${defaultBranch}`
  if (run.head_repository?.full_name !== repository || run.head_branch !== defaultBranch
    || !trustedWorkflowPath
    || run.event !== 'workflow_dispatch' || run.status !== 'completed'
    || !positiveInteger(run.id) || !positiveInteger(run.run_attempt)
    || typeof run.head_sha !== 'string' || !SHA.test(run.head_sha)) throw new TypeError('Untrusted source workflow run or SHA.')
  return { repository, defaultBranch, sourceRunId: String(run.id), sourceRunAttempt: String(run.run_attempt), workflowSha: run.head_sha.toLowerCase() }
}

const validateRoute = route => {
  if (typeof route !== 'string' || !route || route.length > 4000 || !/^[a-z0-9]/i.test(route)
    || /[\x00-\x20\x7f\\#]/.test(route) || route.includes('://')) throw new TypeError('Invalid GitHub API route.')
  let decodedPath = route.split('?')[0]
  try {
    for (let index = 0; index < 5; index++) {
      const next = decodeURIComponent(decodedPath)
      if (next === decodedPath) break
      decodedPath = next
      if (index === 4) throw new Error('Nested encoding')
    }
  } catch { throw new TypeError('Invalid GitHub API route encoding.') }
  if (/[\x00-\x20\x7f\\:?#]/.test(decodedPath) || decodedPath.includes('//')
    || decodedPath.split('/').some(part => part === '.' || part === '..')) throw new TypeError('Invalid GitHub API route traversal.')
}

const cancelBody = async response => {
  try { await response.body?.cancel() } catch { /* Error response bodies are deliberately discarded. */ }
}

const responseJson = async response => {
  if (Number(response.headers?.get('content-length')) > MAX_RESPONSE_BYTES) {
    await cancelBody(response)
    throw new Error('GitHub response size limit exceeded.')
  }
  if (!response.body) return null
  if (typeof response.body.getReader !== 'function') throw new Error('GitHub response is not a readable stream.')
  const reader = response.body.getReader(), chunks = []
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!(value instanceof Uint8Array)) throw new Error('Invalid response chunk')
      bytes += value.byteLength
      if (bytes > MAX_RESPONSE_BYTES) {
        try { await reader.cancel() } catch { /* Keep the bounded response error. */ }
        throw new Error('Response too large')
      }
      chunks.push(Buffer.from(value))
    }
  } catch { throw new Error('GitHub response could not be read within its size limit.') }
  finally { reader.releaseLock() }
  if (!bytes) return null
  try { return JSON.parse(Buffer.concat(chunks, bytes).toString('utf8')) }
  catch { throw new Error('GitHub response was not valid JSON.') }
}

/** Send credentials only to GitHub's repository API and never follow redirects. */
export const githubRequest = async ({ repository, token, route, method = 'GET', body, fetchImpl = fetch } = {}) => {
  validateRepository(repository)
  validateRoute(route)
  if (typeof token !== 'string' || !token || token.length > 4096 || /[\x00-\x20\x7f]/.test(token)) throw new TypeError('A valid GitHub API token is required.')
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(method) || typeof fetchImpl !== 'function') throw new TypeError('Invalid GitHub request method or transport.')
  const url = new URL(`${API_ORIGIN}/repos/${repository}/${route}`)
  if (url.origin !== API_ORIGIN || !url.pathname.startsWith(`/repos/${repository}/`)) throw new TypeError('Invalid GitHub API route origin.')
  let serialized
  try { serialized = body === undefined ? undefined : JSON.stringify(body) }
  catch { throw new TypeError('GitHub request body must be JSON data.') }
  let response
  try {
    response = await fetchImpl(url.href, {
      method, redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(serialized === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(serialized === undefined ? {} : { body: serialized }),
    })
  } catch { throw new Error('GitHub API transport failed.') }
  if (!response || !Number.isInteger(response.status) || response.status < 100 || response.status > 599) throw new Error('GitHub API returned an invalid response.')
  if (response.status < 200 || response.status >= 300) {
    await cancelBody(response)
    throw new Error(`GitHub API request failed with HTTP ${response.status}.`)
  }
  return responseJson(response)
}

/** Reserve this run's place under the rolling daily cap; incomplete pages deny. */
export const shouldScheduleRepairs = ({ runs, currentRunId, maxDailyRuns, now = new Date() } = {}) => {
  const reference = timestamp(now), current = positiveId(currentRunId)
  if (!Number.isFinite(reference) || !current || !Number.isSafeInteger(maxDailyRuns) || maxDailyRuns < 1 || maxDailyRuns > 100) return false
  const rows = Array.isArray(runs) ? runs : runs?.workflow_runs
  if (!Array.isArray(rows) || rows.length > 100) return false
  if (!Array.isArray(runs) && (!Number.isSafeInteger(runs?.total_count) || runs.total_count !== rows.length || runs.total_count > 100)) return false
  const seen = new Set()
  let recent = 0
  for (const row of rows) {
    const id = positiveId(row?.id), created = timestamp(row?.created_at)
    if (!id || seen.has(id) || !Number.isFinite(created) || created > reference) return false
    seen.add(id)
    if (id !== current && created >= reference - 24 * 60 * 60 * 1000) recent++
  }
  return recent < maxDailyRuns
}

/** Malformed cooldown evidence blocks publication instead of allowing duplicates. */
export const prBlocksRepair = ({ pulls, groupId, cooldownHours, now = new Date() } = {}) => {
  const reference = timestamp(now)
  if (!GROUP_ID.test(groupId || '') || !Number.isFinite(reference)
    || !Number.isFinite(cooldownHours) || cooldownHours < 0 || !Array.isArray(pulls) || pulls.length >= 100) return true
  const marker = `<!-- scraper-repair:${groupId} -->`
  for (const pull of pulls) {
    const updated = timestamp(pull?.updated_at)
    if (!isRecord(pull) || !['open', 'closed'].includes(pull.state) || (pull.body != null && typeof pull.body !== 'string')
      || !Number.isFinite(updated) || updated > reference) return true
    if ((pull.body || '').includes(marker) && (pull.state === 'open' || updated >= reference - cooldownHours * 60 * 60 * 1000)) return true
  }
  return false
}

const validateFiles = (files, sources) => {
  if (!Array.isArray(files) || files.length < 1 || files.length > 8) throw new TypeError('Repair publication file count limit exceeded.')
  const paths = new Set(), validated = []
  let bytes = 0
  for (const file of files) {
    const path = file?.path
    if (typeof path !== 'string' || path.length > 500 || !/^scraper\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._/-]*$/i.test(path)
      || path.includes('..') || path.includes('//') || path.split('/').some(part => !part || part.startsWith('.') || part === 'node_modules')
      || paths.has(path) || !sources.includes(path.split('/')[1])) throw new TypeError('Repair publication contains an unsafe or duplicate file path.')
    const relative = path.split('/').slice(2).join('/')
    if (!relative.endsWith('.js') && !(/^(?:fixtures|test-data)\/.+\.(?:json|html)$/.test(relative))) throw new TypeError('Repair publication file path is outside allowed source code or fixtures.')
    if (typeof file.content !== 'string' || file.content.includes('\0')
      || Buffer.from(file.content, 'utf8').toString('utf8') !== file.content
      || (file.mode != null && file.mode !== '100644') || (file.type != null && file.type !== 'blob')) throw new TypeError('Repair publication file content or mode is invalid.')
    bytes += Buffer.byteLength(file.content, 'utf8')
    if (bytes > MAX_CONTENT_BYTES) throw new TypeError('Repair publication content byte limit exceeded.')
    paths.add(path)
    validated.push({ path, content: file.content })
  }
  return validated
}

const structuredReport = report => {
  const stack = new Set()
  let nodes = 0
  const inspect = (value, depth) => {
    if (++nodes > 10_000 || depth > 20) throw new TypeError('Repair quality report is too large.')
    if (value === null || ['string', 'boolean'].includes(typeof value) || (typeof value === 'number' && Number.isFinite(value))) return
    if (!isRecord(value) && !Array.isArray(value)) throw new TypeError('Repair quality report must contain JSON data.')
    if (stack.has(value) || (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value)))) throw new TypeError('Repair quality report must contain plain JSON data.')
    stack.add(value)
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
      if (Array.isArray(value) && key === 'length') continue
      if (!Object.hasOwn(descriptor, 'value')) throw new TypeError('Repair quality report cannot contain accessors.')
      inspect(descriptor.value, depth + 1)
    }
    stack.delete(value)
  }
  if (!isRecord(report)) throw new TypeError('Repair quality report must be an object.')
  inspect(report, 0)
  const json = JSON.stringify(report, null, 2)
  if (Buffer.byteLength(json, 'utf8') > 32 * 1024) throw new TypeError('Repair quality report byte limit exceeded.')
  return json
}

const trustedWebUrl = (value, repository, suffix) => {
  if (typeof value !== 'string' || value.length > 1000) return null
  try {
    const url = new URL(value)
    return url.origin === 'https://github.com' && !url.username && !url.password && !url.search && !url.hash
      && new RegExp(`^/${escapeRegExp(repository)}/${suffix}$`, 'i').test(url.pathname) ? url.href : null
  } catch { return null }
}

const objectSha = (value, context) => {
  if (typeof value !== 'string' || !SHA.test(value)) throw new Error(`GitHub ${context} did not return a valid SHA.`)
  return value.toLowerCase()
}

/**
 * Publish prevalidated replacement bytes using Git objects only. This module
 * never checks out, imports, or executes candidate files. The caller enforces
 * the changed-line cap; complete existing files may exceed 400 total lines.
 */
export const publishRepairPullRequest = async ({ request, repository, sourceSha, defaultBranch, group, files, report, runUrl, publicationId } = {}) => {
  validateRepository(repository)
  validateBranch(defaultBranch)
  if (typeof request !== 'function' || typeof sourceSha !== 'string' || !SHA.test(sourceSha)) throw new TypeError('Repair publication requires a request function and source SHA.')
  if (!isRecord(group) || !GROUP_ID.test(group.id || '') || !Array.isArray(group.sources) || group.sources.length < 1 || group.sources.length > 5
    || new Set(group.sources).size !== group.sources.length || group.sources.some(source => typeof source !== 'string' || !SOURCE_ID.test(source) || source.includes('..'))) throw new TypeError('Repair publication group identity or sources are invalid.')
  if (typeof publicationId !== 'string' || publicationId.length > 40 || !/^[0-9]+(?:-[0-9]+)?$/.test(publicationId)) throw new TypeError('Repair publication ID is invalid.')
  const sourceRunUrl = trustedWebUrl(runUrl, repository, 'actions/runs/[1-9][0-9]*(?:/attempts/[1-9][0-9]*)?')
  if (!sourceRunUrl) throw new TypeError('Repair publication requires a trusted source run URL.')
  const sources = [...group.sources], replacements = validateFiles(files, sources), reportJson = structuredReport(report)
  const sha = sourceSha.toLowerCase(), branch = `scraper-repair/${group.id}-${publicationId}`
  const title = `fix(scraper): repair ${sources.join(',')}`.slice(0, 200)
  const body = `<!-- scraper-repair:${group.id} -->\n\nSource run: ${sourceRunUrl}\n\nValidation report:\n\n\`\`\`json\n${reportJson}\n\`\`\`\n`
  const call = async (route, options, stage) => {
    try { return await request(route, options) }
    catch { throw new Error(`GitHub repair publication failed during ${stage}.`) }
  }
  const current = await call(`git/ref/heads/${encodeURIComponent(defaultBranch)}`, undefined, 'default branch verification')
  if (objectSha(current?.object?.sha, 'default branch reference') !== sha) throw new Error('Repair source SHA is stale; the default branch advanced.')
  const commit = await call(`git/commits/${sha}`, undefined, 'source commit lookup')
  const baseTree = objectSha(commit?.tree?.sha, 'source commit')
  const tree = []
  for (const file of replacements) {
    const blob = await call('git/blobs', { method: 'POST', body: { content: file.content, encoding: 'utf-8' } }, 'blob creation')
    tree.push({ path: file.path, mode: '100644', type: 'blob', sha: objectSha(blob?.sha, 'blob creation') })
  }
  const newTree = await call('git/trees', { method: 'POST', body: { base_tree: baseTree, tree } }, 'tree creation')
  const newCommit = await call('git/commits', { method: 'POST', body: { message: title, tree: objectSha(newTree?.sha, 'tree creation'), parents: [sha] } }, 'commit creation')
  const newCommitSha = objectSha(newCommit?.sha, 'commit creation')
  const ref = await call('git/refs', { method: 'POST', body: { ref: `refs/heads/${branch}`, sha: newCommitSha } }, 'branch creation')
  try {
    if (ref?.ref !== `refs/heads/${branch}` || objectSha(ref?.object?.sha, 'branch creation') !== newCommitSha) throw new Error('Invalid created branch')
    const pull = await call('pulls', { method: 'POST', body: { title, head: branch, base: defaultBranch, body, draft: true } }, 'draft pull request creation')
    if (!positiveInteger(pull?.number)) throw new Error('Invalid created pull request number')
    const url = trustedWebUrl(pull.html_url, repository, `pull/${pull.number}`)
    if (!url) throw new Error('Invalid created pull request URL')
    return { url, number: pull.number, branch }
  } catch { throw new Error(`Draft pull request publication failed; branch ${branch} may remain.`) }
}
