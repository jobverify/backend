import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { chmod, lstat, mkdir, mkdtemp, open, opendir, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify, TextDecoder } from 'node:util'

import { validateRepairDiff } from './scraperRepairPatch.js'

const runFile = promisify(execFile)
const MAX_FILES = 1000
const MAX_TREE_BYTES = 32 * 1024 * 1024
const MAX_FILE_BYTES = 2 * 1024 * 1024
const MAX_DIFF_BYTES = 1024 * 1024
const SCRATCH_PREFIX = 'scraper-repair-export-'

function invalid(message) {
  throw new Error(`Cannot export scraper repair: ${message}`)
}

function safeComponent(component) {
  if (!component || component.length > 255 || component.startsWith('.') || component.endsWith('.') || component.endsWith(' ')
    || /[\\/<>:"|?*\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(component)
    || component.normalize('NFC') !== component
    || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(component)
    || /^(?:node_modules|__pycache__)$/i.test(component)
    || /^(?:credentials?|secrets?|tokens?|private[-_]?keys?|id_(?:rsa|dsa|ecdsa|ed25519)|authorized_keys|known_hosts|service[-_]?accounts?)(?:[._-]|$)/i.test(component)) {
    invalid('unsafe, hidden, aliased, or node_modules tree path')
  }
}

function selectedSources(sources) {
  if (!Array.isArray(sources) || sources.length === 0) invalid('sources must be a nonempty array')
  const seen = new Set()
  for (const source of sources) {
    if (typeof source !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(source)
      || source.includes('..') || seen.has(source)) invalid('invalid or duplicate exact source ID')
    safeComponent(source)
    seen.add(source)
  }
  return [...seen]
}

const samePath = (left, right) => process.platform === 'win32'
  ? left.toLowerCase() === right.toLowerCase() : left === right

async function inputRoot(value) {
  if (typeof value !== 'string' || !path.isAbsolute(value) || value.includes('\0')
    || value.split(/[\\/]/).some((component) => component === '.' || component === '..')) {
    invalid('input root must be an absolute canonical directory path')
  }
  const resolved = path.resolve(value)
  const stat = await lstat(resolved)
  if (stat.isSymbolicLink()) invalid('symbolic link input root is forbidden')
  if (!stat.isDirectory()) invalid('input root must be a regular directory')
  const actual = await realpath(resolved)
  if (!samePath(actual, resolved)) invalid('input root uses a symbolic link or canonical path alias')
  return actual
}

async function regularDirectory(directory) {
  const stat = await lstat(directory)
  if (stat.isSymbolicLink()) invalid('symbolic link directories are forbidden')
  if (!stat.isDirectory()) invalid('tree entry must be a regular directory')
  if (await realpath(directory) !== directory) invalid('tree directory has a noncanonical path alias')
}

function unchanged(left, right) {
  return left.dev === right.dev && left.ino === right.ino && left.size === right.size
    && left.mtimeMs === right.mtimeMs && left.ctimeMs === right.ctimeMs
}

async function copyRegularFile(source, destination, observed, budget) {
  if (!observed.isFile() || observed.nlink !== 1) invalid('only regular files with one hard link are allowed')
  if (!Number.isSafeInteger(observed.size) || observed.size > MAX_FILE_BYTES) invalid('individual file byte size exceeds 2 MiB')
  if (++budget.files > MAX_FILES) invalid('tree file count limit exceeds 1000 files')
  budget.bytes += observed.size
  if (budget.bytes > MAX_TREE_BYTES) invalid('aggregate tree byte size exceeds 32 MiB')
  if (await realpath(source) !== source) invalid('tree file uses a symbolic link or canonical path alias')

  const handle = await open(source, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))
  try {
    const before = await handle.stat()
    if (!before.isFile() || before.nlink !== 1 || !unchanged(observed, before)) invalid('regular file changed before copying')
    // Reading one extra byte detects growth without ever allocating from a
    // changing file's unbounded length.
    const bytes = Buffer.alloc(before.size + 1)
    let read = 0
    while (read < bytes.length) {
      const result = await handle.read(bytes, read, bytes.length - read, read)
      if (result.bytesRead === 0) break
      read += result.bytesRead
    }
    const after = await handle.stat()
    const current = await lstat(source)
    if (read !== before.size || !unchanged(before, after) || !unchanged(after, current)
      || !current.isFile() || current.nlink !== 1 || await realpath(source) !== source) {
      invalid('regular file changed while copying')
    }
    const mode = observed.mode & 0o111 ? 0o755 : 0o644
    await writeFile(destination, bytes.subarray(0, read), { flag: 'wx', mode })
    await chmod(destination, mode)
  } finally {
    await handle.close()
  }
}

async function copyDirectory(source, destination, budget, depth = 0) {
  if (depth > 64 || ++budget.directories > 1000) invalid('tree directory depth or count limit exceeded')
  await regularDirectory(source)
  await mkdir(destination)
  const names = new Set()
  const entries = await opendir(source)
  for await (const entry of entries) {
    if (++budget.entries > 5000) invalid('too many source tree entries')
    safeComponent(entry.name)
    const folded = entry.name.toLowerCase()
    if (names.has(folded)) invalid('tree has a case-aliased path collision')
    names.add(folded)
    const child = path.join(source, entry.name)
    if (Buffer.byteLength(child, 'utf8') > 4096) invalid('tree path length limit exceeded')
    const target = path.join(destination, entry.name)
    const stat = await lstat(child)
    if (stat.isSymbolicLink()) invalid('symbolic link tree entries are forbidden')
    if (stat.isDirectory()) await copyDirectory(child, target, budget, depth + 1)
    else await copyRegularFile(child, target, stat, budget)
  }
  await regularDirectory(source)
}

async function copySources(root, repository, sources) {
  const scraper = path.join(root, 'scraper')
  await regularDirectory(scraper)
  const budget = { files: 0, bytes: 0, directories: 0, entries: 0 }
  for (const source of sources) {
    await copyDirectory(path.join(scraper, source), path.join(repository, 'scraper', source), budget)
  }
}

function gitEnvironment(scratch, config) {
  const environment = {}
  for (const key of ['PATH', 'SystemRoot', 'WINDIR', 'COMSPEC', 'PATHEXT']) {
    const actual = Object.keys(process.env).find((name) => name.toUpperCase() === key.toUpperCase())
    if (actual && process.env[actual]) environment[key] = process.env[actual]
  }
  return {
    ...environment,
    HOME: path.join(scratch, 'home'), USERPROFILE: path.join(scratch, 'home'),
    XDG_CONFIG_HOME: path.join(scratch, 'config'), APPDATA: path.join(scratch, 'config'),
    LOCALAPPDATA: path.join(scratch, 'cache'),
    TEMP: path.join(scratch, 'tmp'), TMP: path.join(scratch, 'tmp'), TMPDIR: path.join(scratch, 'tmp'),
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: config, GIT_CONFIG_SYSTEM: config,
    GIT_ATTR_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
    LC_ALL: 'C', LANG: 'C', TZ: 'UTC',
  }
}

async function removeScratch(scratch, temporaryRoot) {
  if (path.dirname(scratch) !== temporaryRoot || !path.basename(scratch).startsWith(SCRATCH_PREFIX)) {
    invalid('scratch cleanup path is outside its verified temporary root')
  }
  const stat = await lstat(scratch)
  if (!stat.isDirectory() || stat.isSymbolicLink() || await realpath(scratch) !== scratch) {
    invalid('scratch cleanup path is no longer a canonical regular directory')
  }
  await rm(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
}

/**
 * Export from stable, stopped input trees. Candidate Git metadata is never
 * opened or executed: only selected regular scraper trees enter a fresh repo.
 * Runtime isolation and verification remain the caller's responsibility.
 */
export async function createIsolatedRepairDiff({ baselineRoot, candidateRoot, sources } = {}) {
  const selected = selectedSources(sources)
  const baseline = await inputRoot(baselineRoot)
  const candidate = await inputRoot(candidateRoot)
  const temporaryRoot = await realpath(os.tmpdir())
  const scratch = await mkdtemp(path.join(temporaryRoot, SCRATCH_PREFIX))
  let failed = false
  let primaryFailure
  let resultDiff
  try {
    const repository = path.join(scratch, 'repo')
    const config = path.join(scratch, 'empty-git-config')
    const hooks = path.join(scratch, 'empty-hooks')
    for (const directory of ['repo', 'home', 'config', 'cache', 'tmp', 'empty-hooks']) await mkdir(path.join(scratch, directory))
    await mkdir(path.join(repository, 'scraper'))
    await writeFile(config, '', { flag: 'wx' })
    const configuration = [
      ['core.hooksPath', hooks], ['core.fsmonitor', 'false'], ['core.attributesFile', config],
      ['core.autocrlf', 'false'], ['core.quotePath', 'true'], ['core.filemode', 'true'],
      ['commit.gpgsign', 'false'], ['tag.gpgsign', 'false'], ['gc.auto', '0'], ['maintenance.auto', 'false'],
      ['pack.threads', '1'], ['index.threads', '1'],
      ['user.name', 'Scraper Repair Baseline'], ['user.email', 'scraper-repair@example.invalid'],
    ].flatMap(([key, value]) => ['-c', `${key}=${value}`])
    const git = async (...args) => {
      try {
        const result = await runFile('git', ['--no-pager', ...configuration, ...args], {
          cwd: repository, env: gitEnvironment(scratch, config), encoding: 'buffer',
          timeout: 30000, maxBuffer: MAX_DIFF_BYTES, windowsHide: true,
        })
        return result.stdout
      } catch {
        invalid('isolated Git failed or its time/output byte limit was exceeded')
      }
    }
    await copySources(baseline, repository, selected)
    await git('init', '--quiet', '--template=')
    await git('add', '--all', '--', 'scraper')
    await git('commit', '--quiet', '--no-verify', '--allow-empty', '-m', 'Trusted scraper repair baseline')
    for (const source of selected) {
      const destination = path.join(repository, 'scraper', source)
      if (path.dirname(destination) !== path.join(repository, 'scraper')) invalid('source replacement escaped its scratch directory')
      await regularDirectory(destination)
      await rm(destination, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    }
    await copySources(candidate, repository, selected)
    const paths = selected.map((source) => `scraper/${source}`)
    await git('add', '--intent-to-add', '--', ...paths)
    const bytes = await git('diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--binary', 'HEAD', '--', ...paths)
    let diff
    try { diff = new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
    catch { invalid('Git patch output is not valid UTF-8 text') }
    validateRepairDiff({ diff, sources: selected })
    resultDiff = diff
  } catch (error) {
    failed = true
    primaryFailure = error
  } finally {
    try {
      await removeScratch(scratch, temporaryRoot)
    } catch (cleanupError) {
      if (!failed) {
        failed = true
        primaryFailure = cleanupError
      } else if (primaryFailure && typeof primaryFailure === 'object') {
        // A killed Git process or file scanner may retain a Windows handle.
        // Keep cleanup inspectable without masking the original rejection.
        try { Object.defineProperty(primaryFailure, 'cleanupError', { value: cleanupError, configurable: true }) }
        catch { /* Preserve even a nonextensible original exception. */ }
      }
    }
  }
  if (failed) throw primaryFailure
  return resultDiff
}
