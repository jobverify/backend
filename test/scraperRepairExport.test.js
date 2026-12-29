import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createIsolatedRepairDiff } from '../scripts/lib/scraperRepairExport.js'
import { validateRepairDiff } from '../scripts/lib/scraperRepairPatch.js'

function write(root, file, content) {
  const target = path.join(root, file)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, content)
  return target
}

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'repair-export-test-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const baselineRoot = path.join(root, 'baseline')
  const candidateRoot = path.join(root, 'candidate')
  for (const directory of [baselineRoot, candidateRoot]) {
    write(directory, 'scraper/acme/script.js', 'export const answer = 1\n')
    write(directory, 'scraper/acme/fixtures/existing.json.gz', Buffer.from([31, 139, 8, 0, 255]))
  }
  write(candidateRoot, 'scraper/acme/script.js', 'export const answer = 2\n')
  write(candidateRoot, 'scraper/acme/regression.test.js', 'export const regression = true\n')
  return { root, baselineRoot, candidateRoot, sources: ['acme'] }
}

function isolatedGit(root, args, options = {}) {
  const emptyConfig = write(root, 'empty-git-config', '')
  return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...args], {
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
      GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: emptyConfig,
    },
    ...options,
  })
}

test('exports a validated actual Git patch that applies cleanly without changing either input', async (t) => {
  const input = fixture(t)
  const diff = await createIsolatedRepairDiff(input)
  assert.deepEqual(validateRepairDiff({ diff, sources: input.sources }), {
    files: ['scraper/acme/regression.test.js', 'scraper/acme/script.js'], changedLines: 3,
  })
  assert.equal(readFileSync(path.join(input.baselineRoot, 'scraper/acme/script.js'), 'utf8'), 'export const answer = 1\n')
  assert.equal(readFileSync(path.join(input.candidateRoot, 'scraper/acme/script.js'), 'utf8'), 'export const answer = 2\n')
  assert.equal(existsSync(path.join(input.baselineRoot, '.git')), false)
  isolatedGit(input.root, ['apply', '--check', '-'], { cwd: input.baselineRoot, input: diff })
  isolatedGit(input.root, ['apply', '-'], { cwd: input.baselineRoot, input: diff })
  assert.equal(readFileSync(path.join(input.baselineRoot, 'scraper/acme/script.js'), 'utf8'), 'export const answer = 2\n')
  assert.equal(readFileSync(path.join(input.baselineRoot, 'scraper/acme/regression.test.js'), 'utf8'), 'export const regression = true\n')
})

test('never loads candidate Git config, root attributes, filters, hooks, or fsmonitor commands', async (t) => {
  const input = fixture(t)
  isolatedGit(input.root, ['init', '--quiet', '--template=', input.candidateRoot])
  const marker = path.join(input.root, 'MALICIOUS_GIT_EXECUTED')
  const payload = write(input.root, 'git-payload.cjs', `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'executed'); process.stdout.write(require('node:fs').readFileSync(0));\n`)
  const command = `"${process.execPath.replaceAll('\\', '/')}" "${payload.replaceAll('\\', '/')}"`
  const quotedCommand = command.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  write(input.candidateRoot, '.git/config', [
    '[core]', '  repositoryformatversion = 0', '  bare = false',
    `  fsmonitor = "${quotedCommand}"`,
    '[filter "sneaky"]', `  clean = "${quotedCommand}"`, '  required = true',
    '[diff]', `  external = "${quotedCommand}"`,
    '[user]', '  name = Malicious', '  email = malicious@example.invalid', '',
  ].join('\n'))
  write(input.candidateRoot, '.gitattributes', 'scraper/**/*.js filter=sneaky\n')
  write(input.candidateRoot, '.git/hooks/pre-commit', `#!/bin/sh\n${command}\n`)
  const diff = await createIsolatedRepairDiff(input)
  assert.equal(validateRepairDiff({ diff, sources: input.sources }).changedLines, 3)
  assert.equal(existsSync(marker), false)
})

test('rejects hidden tree entries and node_modules before Git can interpret attributes', async (t) => {
  for (const file of ['.gitattributes', '.git/config', 'nested/.secret', 'node_modules/evil.js', 'NODE_MODULES/evil.js']) {
    await t.test(file, async (subtest) => {
      const input = fixture(subtest)
      write(input.candidateRoot, `scraper/acme/${file}`, 'export const unsafe = true\n')
      await assert.rejects(createIsolatedRepairDiff(input), /path|hidden|node_modules/i)
    })
  }
})

test('rejects symlinked directories inside either source tree and aliased input roots', async (t) => {
  for (const side of ['baselineRoot', 'candidateRoot']) {
    await t.test(side, async (subtest) => {
      const input = fixture(subtest)
      const target = path.join(input.root, 'outside')
      mkdirSync(target)
      symlinkSync(target, path.join(input[side], 'scraper/acme/linked'), process.platform === 'win32' ? 'junction' : 'dir')
      await assert.rejects(createIsolatedRepairDiff(input), /symbolic|symlink|canonical|alias/i)
    })
  }
  const input = fixture(t)
  const alias = path.join(input.root, 'candidate-alias')
  symlinkSync(input.candidateRoot, alias, process.platform === 'win32' ? 'junction' : 'dir')
  await assert.rejects(createIsolatedRepairDiff({ ...input, candidateRoot: alias }), /symbolic|symlink|canonical|alias/i)
})

test('rejects hard-linked files instead of reading data linked outside the source tree', async (t) => {
  const input = fixture(t)
  const outside = write(input.root, 'outside.js', 'export const outside = true\n')
  linkSync(outside, path.join(input.candidateRoot, 'scraper/acme/hardlink.js'))
  await assert.rejects(createIsolatedRepairDiff(input), /link|regular/i)
})

test('bounds individual files, aggregate bytes and the number of tree files', async (t) => {
  await t.test('per-file bytes', async (subtest) => {
    const input = fixture(subtest)
    write(input.candidateRoot, 'scraper/acme/too-large.js', Buffer.alloc(2 * 1024 * 1024 + 1, 120))
    await assert.rejects(createIsolatedRepairDiff(input), /byte|size|large/i)
  })
  await t.test('aggregate bytes', async (subtest) => {
    const input = fixture(subtest)
    const bytes = Buffer.alloc(2 * 1024 * 1024, 120)
    for (let index = 0; index < 17; index++) write(input.candidateRoot, `scraper/acme/fixtures/large-${index}.json`, bytes)
    await assert.rejects(createIsolatedRepairDiff(input), /byte|size|large/i)
  })
  await t.test('file count', async (subtest) => {
    const input = fixture(subtest)
    for (let index = 0; index < 1001; index++) write(input.candidateRoot, `scraper/acme/many/f-${index}.js`, '')
    await assert.rejects(createIsolatedRepairDiff(input), /file.*limit|too many/i)
  })
})

test('final patch policy rejects missing regression tests, deletions and oversized Git output', async (t) => {
  await t.test('regression required', async (subtest) => {
    const input = fixture(subtest)
    rmSync(path.join(input.candidateRoot, 'scraper/acme/regression.test.js'))
    await assert.rejects(createIsolatedRepairDiff(input), /regression/i)
  })
  await t.test('file deletion', async (subtest) => {
    const input = fixture(subtest)
    rmSync(path.join(input.candidateRoot, 'scraper/acme/script.js'))
    await assert.rejects(createIsolatedRepairDiff(input), /delete|metadata/i)
  })
  await t.test('Git output bytes', async (subtest) => {
    const input = fixture(subtest)
    write(input.candidateRoot, 'scraper/acme/large.js', 'x'.repeat(1024 * 1024))
    await assert.rejects(createIsolatedRepairDiff(input), /byte|size|buffer|limit/i)
  })
})

test('validates exact lower-case source IDs before constructing source paths', async (t) => {
  const input = fixture(t)
  for (const sources of [[], ['../acme'], ['Acme'], ['acme/other'], ['acme\\other'], ['acme.'], ['acme', 'acme'], ['con'], ['.git']]) {
    await assert.rejects(createIsolatedRepairDiff({ ...input, sources }), /source|path/i, JSON.stringify(sources))
  }
  assert.equal(readFileSync(path.join(input.baselineRoot, 'scraper/acme/script.js'), 'utf8'), 'export const answer = 1\n')
})

test('retains the patch-policy failure when temporary cleanup also fails', (t) => {
  const input = fixture(t)
  rmSync(path.join(input.candidateRoot, 'scraper/acme/regression.test.js'))
  const exporter = new URL('../scripts/lib/scraperRepairExport.js', import.meta.url).href
  const script = `
    import * as realFs from 'node:fs/promises';
    import path from 'node:path';
    import { registerHooks } from 'node:module';
    globalThis.exportCleanupFixture = { ...realFs, async rm(target, options) {
      await realFs.rm(target, { ...options, maxRetries: 10, retryDelay: 100 });
      if (path.basename(target).startsWith('scraper-repair-export-')) {
        throw Object.assign(new Error('Simulated temporary cleanup lock'), { code: 'EBUSY' });
      }
    } };
    const names = ['chmod', 'lstat', 'mkdir', 'mkdtemp', 'open', 'opendir', 'realpath', 'rm', 'writeFile'];
    const source = names.map(name => 'export const ' + name + ' = globalThis.exportCleanupFixture.' + name + ';').join('\\n');
    registerHooks({ resolve(specifier, context, next) {
      if (specifier === 'node:fs/promises') return { url: 'data:text/javascript,' + encodeURIComponent(source), shortCircuit: true };
      return next(specifier, context);
    } });
    const { createIsolatedRepairDiff } = await import(${JSON.stringify(exporter)});
    try {
      await createIsolatedRepairDiff(${JSON.stringify(input)});
      console.log(JSON.stringify({ unexpectedSuccess: true }));
    } catch (error) {
      console.log(JSON.stringify({ message: error.message, cleanup: error.cleanupError?.message }));
    }
  `
  const result = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8', timeout: 30000, env: { ...process.env, NODE_OPTIONS: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim())
  assert.match(result.message, /regression/i)
  assert.equal(result.cleanup, 'Simulated temporary cleanup lock')
})
