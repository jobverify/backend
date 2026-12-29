import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { validateRepairDiff } from '../scripts/lib/scraperRepairPatch.js'

const sources = ['acme']

function addedFile(file = 'scraper/acme/regression.test.js', content = 'assert.equal(1, 1)') {
  const body = content.split('\n')
  return [
    `diff --git a/${file} b/${file}`,
    'new file mode 100644',
    'index 0000000..1234567',
    '--- /dev/null',
    `+++ b/${file}`,
    `@@ -0,0 +1,${body.length} @@`,
    ...body.map((line) => `+${line}`),
    '',
  ].join('\n')
}

function editedFile(file = 'scraper/acme/script.js') {
  return [
    `diff --git a/${file} b/${file}`,
    'index 1234567..abcdef0 100644',
    `--- a/${file}`,
    `+++ b/${file}`,
    '@@ -1 +1 @@',
    '-export const result = []',
    '+export const result = [{ title: "Engineer" }]',
    '',
  ].join('\n')
}

function validate(diff, options = {}) {
  return validateRepairDiff({ diff, sources, ...options })
}

function gitDiff(t, baseline, updated) {
  const repoDir = mkdtempSync(path.join(os.tmpdir(), 'scraper-repair-patch-'))
  t.after(() => rmSync(repoDir, { recursive: true, force: true }))
  const emptyConfig = path.join(repoDir, 'empty-git-config')
  writeFileSync(emptyConfig, '')
  const git = (...args) => execFileSync('git', ['-c', 'core.autocrlf=false', ...args], {
    cwd: repoDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: emptyConfig,
    },
  })
  const write = (files) => {
    for (const [file, content] of Object.entries(files)) {
      const target = path.join(repoDir, file)
      mkdirSync(path.dirname(target), { recursive: true })
      writeFileSync(target, content)
    }
  }
  git('init', '-q')
  write(baseline)
  git('add', '--', 'scraper')
  write(updated)
  git('add', '--intent-to-add', '--', 'scraper')
  return git('diff', '--no-ext-diff', '--no-color', '--no-renames', '--')
}

test('accepts an actual Git repair, new regression, and new bounded fixtures', (t) => {
  const diff = gitDiff(t, { 'scraper/acme/script.js': 'export const value = 1\n' }, {
    'scraper/acme/script.js': 'export const value = 2\n',
    'scraper/acme/regression.test.js': 'export const regression = true\n',
    'scraper/acme/fixtures/native.json': '{"jobs":[]}\n',
    'scraper/acme/test-data/native.html': '<main>Jobs</main>\n',
  })
  assert.deepEqual(validate(diff), {
    files: [
      'scraper/acme/fixtures/native.json',
      'scraper/acme/regression.test.js',
      'scraper/acme/script.js',
      'scraper/acme/test-data/native.html',
    ],
    changedLines: 5,
  })
})

test('accepts Git quoted UTF-8 paths, unquoted spaces, and no-newline markers', (t) => {
  const diff = gitDiff(t, { 'scraper/acme/script.js': 'old' }, {
    'scraper/acme/script.js': 'new',
    'scraper/acme/café.test.js': 'export const regression = true\n',
    'scraper/acme/space name.js': 'export const helper = true\n',
  })
  assert.match(diff, /\\303\\251/)
  assert.deepEqual(validate(diff), {
    files: ['scraper/acme/café.test.js', 'scraper/acme/script.js', 'scraper/acme/space name.js'],
    changedLines: 4,
  })
})

test('requires a nonempty new regression test rather than an existing test change', () => {
  assert.throws(() => validate(editedFile()), /regression/i)
  for (const file of ['regression.test.js', 'regression.spec.js', 'test.js', 'tests/case.js', '__tests__/case.js']) {
    assert.throws(() => validate(editedFile(`scraper/acme/${file}`) + addedFile()), /existing test/i, file)
  }
  assert.throws(() => validate(addedFile().replace('@@ -0,0 +1,1 @@\n+assert.equal(1, 1)\n', '')), /hunk|empty/i)
})

test('rejects unrelated source folders, shared helpers, and non-JavaScript files', () => {
  for (const file of [
    'scraper/acme-other/script.js', 'scraper/other/script.js', 'scraper-support/runtime.js',
    'scripts/repair.js', 'test/existing.test.js', 'scraper/acme/native.json',
    'scraper/acme/nested/fixtures/native.html', 'scraper/acme/fixtures/run.sh',
    'scraper/acme/run.cmd', 'scraper/acme/run.ps1', 'scraper/acme/run.exe',
    'scraper/acme/package.json', 'scraper/acme/script.JS',
  ]) {
    assert.throws(() => validate(addedFile(file) + addedFile()), /path|source|extension|fixture/i, file)
  }
})

test('rejects fixture edits while accepting newly added JavaScript fixtures', () => {
  for (const file of ['fixtures/native.json', 'test-data/native.html', 'fixtures/helper.js']) {
    assert.throws(() => validate(editedFile(`scraper/acme/${file}`) + addedFile()), /fixture/i, file)
  }
  assert.equal(validate(addedFile('scraper/acme/fixtures/helper.js') + addedFile()).changedLines, 2)
})

test('rejects traversal, hidden paths, platform aliases, credentials, and control characters', () => {
  for (const suffix of [
    '../other/script.js', 'nested/../../script.js', './script.js', 'nested//script.js',
    'nested\\script.js', '.git/config.js', '.hidden.js', 'nested/.hidden/script.js',
    'node_modules/dependency.js', 'NODE_MODULES/dependency.js', 'credentials.js',
    'fixtures/secrets.json', 'fixtures/service-account.json', 'nested/CON.js',
    'nested/script.js.', 'nested /script.js', 'nested/file:stream.js',
    'nested/file\u0000.js', 'nested/file\t.js', 'nested/file\u007f.js', 'nested/file\u202e.js',
  ]) {
    assert.throws(() => validate(addedFile(`scraper/acme/${suffix}`) + addedFile()), undefined, suffix)
  }
})

test('requires every Git and unified header to agree on the selected exact path', () => {
  const valid = editedFile() + addedFile()
  for (const diff of [
    valid.replace('b/scraper/acme/script.js\nindex', 'b/scraper/acme/other.js\nindex'),
    valid.replace('--- a/scraper/acme/script.js', '--- a/scraper/acme/other.js'),
    valid.replace('+++ b/scraper/acme/script.js', '+++ b/scraper/acme/other.js'),
    valid.replace('--- a/scraper/acme/script.js', '--- /dev/null'),
    addedFile().replace('--- /dev/null', '--- a/scraper/acme/regression.test.js'),
    addedFile().replace('+++ b/scraper/acme/regression.test.js', '+++ /dev/null'),
    valid.replace('diff --git a/', 'diff --git /'),
  ]) {
    assert.throws(() => validate(diff), /path|header|new|delete/i)
  }
})

test('decodes quoted paths before validating traversal and escapes', () => {
  const diff = addedFile()
  const quoted = diff
    .replace('a/scraper/acme/regression.test.js b/scraper/acme/regression.test.js',
      '"a/scraper/acme/regression.test.js" "b/scraper/acme/regression.test.js"')
    .replace('+++ b/scraper/acme/regression.test.js', '+++ "b/scraper/acme/regression.test.js"')
  assert.deepEqual(validate(quoted).files, ['scraper/acme/regression.test.js'])
  for (const escaped of ['\\056\\056/other.js', 'nested\\134other.js', 'bad\\011file.js', 'bad\\000file.js', 'bad\\qfile.js', 'bad\\377file.js']) {
    const file = `scraper/acme/${escaped}`
    const malicious = [
      `diff --git "a/${file}" "b/${file}"`, 'new file mode 100644',
      'index 0000000..1234567', '--- /dev/null', `+++ "b/${file}"`,
      '@@ -0,0 +1 @@', '+ok', '',
    ].join('\n')
    assert.throws(() => validate(malicious + addedFile()), undefined, escaped)
  }
})

test('rejects deletes, renames, copies, binary patches, modes, and unsupported metadata', () => {
  const metadata = [
    'deleted file mode 100644', 'old mode 100644', 'new mode 100755',
    'new file mode 120000', 'new file mode 160000', 'new file mode 100755',
    'similarity index 100%', 'rename from scraper/acme/old.js',
    'rename to scraper/acme/new.js', 'copy from scraper/acme/old.js',
    'copy to scraper/acme/new.js', 'GIT binary patch',
    'Binary files a/scraper/acme/script.js and b/scraper/acme/script.js differ',
    'X-Unknown-Metadata: yes',
  ]
  for (const line of metadata) {
    const diff = addedFile().replace('new file mode 100644', line)
    assert.throws(() => validate(diff), /metadata|mode|binary|delete|rename|copy/i, line)
  }
  for (const mode of ['120000', '160000', '100755']) {
    assert.throws(() => validate(editedFile().replace('100644', mode) + addedFile()), /mode|metadata/i)
  }
})

test('rejects duplicate and filesystem-alias paths, including file-directory conflicts', () => {
  assert.throws(() => validate(addedFile() + addedFile()), /duplicate|collision/i)
  assert.throws(() => validate(addedFile('scraper/acme/A.js') + addedFile('scraper/acme/a.js') + addedFile()), /duplicate|collision/i)
  assert.throws(() => validate(addedFile('scraper/acme/file.js') + addedFile('scraper/acme/file.js/helper.js') + addedFile()), /collision/i)
})

test('rejects malformed or missing hunk data and extra patch payload', () => {
  const valid = addedFile()
  for (const diff of [
    '', `\n${valid}`, `\uFEFF${valid}`, `\`\`\`diff\n${valid}\`\`\`\n`,
    valid + 'unexpected payload\n', valid.replace('@@ -0,0 +1,1 @@', '@@ -0,0 +1,2 @@'),
    valid.replace('@@ -0,0 +1,1 @@', '@@ -0,0 +1,0 @@'),
    valid.replace('@@ -0,0 +1,1 @@', '@@ -1,0 +1,1 @@'),
    valid.replace('@@ -0,0 +1,1 @@', '@@ -0,0 +2,1 @@'),
    valid.replace('@@ -0,0 +1,1 @@', '@@ -0,0 +9007199254740992,1 @@'),
    valid.replace('+assert.equal(1, 1)', '?assert.equal(1, 1)'),
    valid.replace('+assert.equal(1, 1)', ' assert.equal(1, 1)'),
    valid.replace('+assert.equal(1, 1)', '\\ No newline at end of file\n+assert.equal(1, 1)'),
    valid.replace('+assert.equal(1, 1)', '+assert.equal(1, 1)\n\\ No newline at end of file\n\\ No newline at end of file'),
    valid.slice(0, -1),
  ]) {
    assert.throws(() => validate(diff), undefined, JSON.stringify(diff.slice(0, 100)))
  }
})

test('checks hunk coordinates and prevents data after an end-of-file marker', () => {
  const hunks = (tail) => editedFile().replace('@@ -1 +1 @@\n-export const result = []\n+export const result = [{ title: "Engineer" }]\n', tail) + addedFile()
  assert.equal(validate(hunks('@@ -1 +1 @@\n-old\n+new\n@@ -5 +5 @@\n-old2\n+new2\n')).changedLines, 5)
  for (const tail of [
    '@@ -1 +2 @@\n-old\n+new\n',
    '@@ -2 +2 @@\n-old\n+new\n@@ -1 +1 @@\n-old2\n+new2\n',
    '@@ -1 +1 @@\n-old\n+new\n@@ -5 +6 @@\n-old2\n+new2\n',
    '@@ -1,2 +1,2 @@\n-old\n\\ No newline at end of file\n+new\n context\n',
    '@@ -1 +1 @@\n context\n',
  ]) {
    assert.throws(() => validate(hunks(tail)), /hunk|newline|change/i, tail)
  }
})

test('enforces byte, file, and changed-line limits before accepting a patch', () => {
  const twoFiles = editedFile() + addedFile()
  assert.equal(validate(twoFiles, { maxFiles: 2, maxChangedLines: 3 }).changedLines, 3)
  assert.throws(() => validate(twoFiles, { maxFiles: 1 }), /file.*limit/i)
  assert.throws(() => validate(twoFiles, { maxChangedLines: 2 }), /line.*limit/i)
  assert.throws(() => validate(addedFile('scraper/acme/fixtures/large.json', 'x'.repeat(1024 * 1024)) + addedFile()), /byte|size/i)
  for (const options of [{ maxFiles: 0 }, { maxFiles: Infinity }, { maxChangedLines: -1 }, { maxChangedLines: 1.5 }]) {
    assert.throws(() => validate(twoFiles, options), /limit/i)
  }
})

test('validates the selection and text encoding rather than broadening the source allowlist', () => {
  for (const selection of [[], ['../acme'], ['acme/other'], ['.git'], ['acme', 'ACME'], 'acme', [null]]) {
    assert.throws(() => validate(addedFile(), { sources: selection }), /source/i)
  }
  assert.throws(() => validateRepairDiff({ diff: Buffer.from(addedFile()), sources }), /text|string/i)
  assert.throws(() => validate(addedFile().replace('assert.equal', '\uD800assert.equal')), /UTF|encoding/i)
  assert.throws(() => validate(addedFile().replace('assert.equal', '\u0000assert.equal')), /NUL|encoding/i)
  assert.deepEqual(validateRepairDiff({ diff: addedFile('scraper/other/regression.test.js'), sources: ['other'] }).files,
    ['scraper/other/regression.test.js'])
})
