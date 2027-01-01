import { TextDecoder } from 'node:util'

const MAX_DIFF_BYTES = 1024 * 1024
const MAX_HEADER_LENGTH = 8192
const utf8 = new TextDecoder('utf-8', { fatal: true })
const forbiddenDirectoryNames = new Set(['node_modules', '__pycache__'])
const credentialName = /^(?:credentials?|secrets?|tokens?|private[-_]?keys?|id_(?:rsa|dsa|ecdsa|ed25519)|authorized_keys|known_hosts|service[-_]?accounts?)(?:[._-]|$)/i

function invalid(message) {
  throw new Error(`Invalid repair diff: ${message}`)
}

function validateComponent(component) {
  if (!component || component.startsWith('.') || component.endsWith('.') || component.endsWith(' ')
    || /[\\<>:"|?*\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(component)
    || component.normalize('NFC') !== component
    || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(component)
    || forbiddenDirectoryNames.has(component.toLowerCase())
    || credentialName.test(component)) {
    invalid('unsafe or credential-related path component')
  }
}

function validateSources(sources) {
  if (!Array.isArray(sources) || sources.length === 0) invalid('sources must be a nonempty array')
  const selected = new Set()
  const folded = new Set()
  for (const source of sources) {
    if (typeof source !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(source)) {
      invalid('each source must be one exact source folder name')
    }
    try {
      validateComponent(source)
    } catch {
      invalid('unsafe selected source folder')
    }
    if (folded.has(source.toLowerCase())) invalid('duplicate or ambiguous selected source folders')
    selected.add(source)
    folded.add(source.toLowerCase())
  }
  return selected
}

function validatePath(file, selected) {
  if (Buffer.byteLength(file, 'utf8') > 4096) invalid('path is too long')
  const components = file.split('/')
  for (const component of components) validateComponent(component)
  if (components.length < 3 || components[0] !== 'scraper' || !selected.has(components[1])) {
    invalid('path is outside the exact selected scraper sources')
  }
  const fixture = components[2] === 'fixtures' || components[2] === 'test-data'
  const basename = components.at(-1)
  if (!basename.endsWith('.js') && !(fixture && /\.(?:json|html)$/.test(basename))) {
    invalid('path extension must be JavaScript or a supported fixture')
  }
  return {
    fixture,
    test: /(?:\.test|\.spec)\.js$/.test(basename) || basename === 'test.js'
      || components.slice(2, -1).some((component) => /^(?:tests?|__tests__)$/i.test(component)),
    regression: basename.endsWith('.test.js'),
  }
}

export function isRepairSourceCode(file, source) {
  try {
    const { test, fixture } = validatePath(file, new Set([source]))
    return !test && !fixture
  } catch {
    return false
  }
}

// Git quotes names using C escapes and octal UTF-8 bytes, rather than JSON.
function readQuotedPath(value) {
  const bytes = []
  const escapes = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13, '\\': 92, '"': 34 }
  for (let offset = 1; offset < value.length; offset += 1) {
    const character = value[offset]
    if (character === '"') {
      try {
        return { path: utf8.decode(Uint8Array.from(bytes)), end: offset + 1 }
      } catch {
        invalid('quoted path has invalid UTF-8 encoding')
      }
    }
    if (character === '\\') {
      const escaped = value[++offset]
      if (Object.hasOwn(escapes, escaped)) {
        bytes.push(escapes[escaped])
      } else {
        const octal = value.slice(offset, offset + 3)
        if (!/^[0-3][0-7]{2}$/.test(octal)) invalid('unsupported quoted path escape')
        bytes.push(Number.parseInt(octal, 8))
        offset += 2
      }
    } else {
      const codepoint = value.codePointAt(offset)
      const text = String.fromCodePoint(codepoint)
      bytes.push(...Buffer.from(text, 'utf8'))
      if (codepoint > 0xffff) offset += 1
    }
  }
  invalid('unterminated quoted path')
}

function readPath(value) {
  if (value.startsWith('"')) {
    const result = readQuotedPath(value)
    if (result.end !== value.length) invalid('unsupported text after quoted path')
    return result.path
  }
  if (value.includes('"')) invalid('malformed unquoted path')
  return value
}

function removePrefix(file, prefix) {
  if (!file.startsWith(prefix)) invalid('Git path header is missing the expected prefix')
  return file.slice(prefix.length)
}

function readGitHeader(line, selected) {
  if (!line.startsWith('diff --git ') || line.length > MAX_HEADER_LENGTH) invalid('expected a bounded Git diff header')
  const value = line.slice(11)
  let before
  let after
  if (value.startsWith('"')) {
    const first = readQuotedPath(value)
    if (value[first.end] !== ' ') invalid('malformed Git path headers')
    before = first.path
    after = readPath(value.slice(first.end + 1))
  } else if (value.includes('"')) {
    const boundary = value.indexOf(' "')
    if (boundary < 0) invalid('malformed Git path headers')
    before = readPath(value.slice(0, boundary))
    after = readPath(value.slice(boundary + 1))
  } else {
    // For edits and additions Git uses the same path on both sides. Spaces
    // inside an unquoted filename are valid, so splitting on whitespace is unsafe.
    const boundary = Math.floor(value.length / 2)
    if (value.length % 2 !== 1 || value[boundary] !== ' ') invalid('Git path headers disagree')
    before = value.slice(0, boundary)
    after = value.slice(boundary + 1)
  }
  before = removePrefix(before, 'a/')
  after = removePrefix(after, 'b/')
  validatePath(before, selected)
  validatePath(after, selected)
  if (before !== after) invalid('Git path headers disagree; renames and copies are unsupported')
  return before
}

function readUnifiedHeader(line, prefix) {
  if (!line?.startsWith(prefix) || line.length > MAX_HEADER_LENGTH) invalid('missing or unsupported unified path header')
  let value = line.slice(prefix.length)
  // Git terminates an unquoted filename containing spaces with a tab.
  if (value.endsWith('\t')) value = value.slice(0, -1)
  return readPath(value)
}

function readRange(start, count) {
  const range = { start: Number(start), count: count === undefined ? 1 : Number(count) }
  if (!Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.count)
    || range.start < 0 || range.count < 0 || (range.start === 0 && range.count !== 0)
    || !Number.isSafeInteger(range.start + range.count)) invalid('invalid hunk range')
  range.position = range.start + (range.count === 0 ? 1 : 0)
  return range
}

/**
 * Validate patch structure and source scope, without reading or changing files.
 * Callers must verify the actual base files/modes, apply in an isolated checkout,
 * and run independent validation. This cannot establish that candidate JS is safe.
 */
export function validateRepairDiff({ diff, sources, maxFiles = 8, maxChangedLines = 400 } = {}) {
  const selected = validateSources(sources)
  for (const limit of [maxFiles, maxChangedLines]) {
    if (!Number.isSafeInteger(limit) || limit <= 0) invalid('limits must be positive safe integers')
  }
  if (typeof diff !== 'string') invalid('patch must be UTF-8 text in a string')
  if (Buffer.byteLength(diff, 'utf8') > MAX_DIFF_BYTES) invalid('patch byte size exceeds 1 MiB')
  if (Buffer.from(diff, 'utf8').toString('utf8') !== diff) invalid('patch has invalid UTF-8 encoding')
  if (diff.includes('\0')) invalid('patch contains NUL encoding')
  if (!diff || !diff.endsWith('\n')) invalid('patch is empty or missing its final newline')

  const lines = diff.slice(0, -1).split('\n')
  const files = []
  const fileKeys = []
  let cursor = 0
  let changedLines = 0
  let hasRegression = false

  while (cursor < lines.length) {
    const file = readGitHeader(lines[cursor++], selected)
    const key = file.toLowerCase()
    if (fileKeys.some((other) => other === key || other.startsWith(`${key}/`) || key.startsWith(`${other}/`))) {
      invalid('duplicate path or file-directory collision')
    }
    fileKeys.push(key)
    files.push(file)
    if (files.length > maxFiles) invalid('file count exceeds the configured file limit')

    const properties = validatePath(file, selected)
    let isNew = false
    if (lines[cursor] === 'new file mode 100644') {
      isNew = true
      cursor += 1
    }
    const index = /^index ([0-9a-f]{4,64})\.\.([0-9a-f]{4,64})(?: (100644))?$/.exec(lines[cursor++] ?? '')
    if (!index) invalid('unsupported patch metadata or file mode; binary/delete/rename/copy patches are forbidden')
    if (index[1].length !== index[2].length || /^0+$/.test(index[2])) invalid('unsupported index metadata or deleted file')
    if (isNew ? !/^0+$/.test(index[1]) || index[3] : /^0+$/.test(index[1]) || !index[3]) {
      invalid('new file metadata and index mode disagree')
    }
    const before = readUnifiedHeader(lines[cursor++], '--- ')
    const after = readUnifiedHeader(lines[cursor++], '+++ ')
    if (before !== (isNew ? '/dev/null' : `a/${file}`) || after !== `b/${file}`) {
      invalid('unified path headers disagree with Git headers or new file status')
    }
    if (!isNew && properties.test) invalid('existing test modifications are forbidden')
    if (!isNew && properties.fixture) invalid('existing fixture modifications are forbidden')

    let hunks = 0
    let previousOldEnd = 1
    let previousNewEnd = 1
    let oldNoNewline = false
    let newNoNewline = false
    while (cursor < lines.length && !lines[cursor].startsWith('diff --git ')) {
      const header = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: [^\r\n]*)?$/.exec(lines[cursor++])
      if (!header) invalid('unsupported metadata or malformed hunk header')
      const oldRange = readRange(header[1], header[2])
      const newRange = readRange(header[3], header[4])
      if (oldRange.position < previousOldEnd || newRange.position < previousNewEnd
        || oldRange.position - previousOldEnd !== newRange.position - previousNewEnd) {
        invalid('hunk coordinates overlap or disagree')
      }
      if (isNew && (hunks !== 0 || oldRange.start !== 0 || oldRange.count !== 0 || newRange.start !== 1 || newRange.count === 0)) {
        invalid('new file hunk must add the complete nonempty file')
      }
      hunks += 1
      let oldLines = 0
      let newLines = 0
      let hunkChanges = 0
      let previousPrefix = ''
      while (cursor < lines.length && !lines[cursor].startsWith('diff --git ') && !lines[cursor].startsWith('@@ ')) {
        const line = lines[cursor++]
        if (line === '\\ No newline at end of file') {
          if (!previousPrefix) invalid('misplaced or duplicate no-newline hunk marker')
          if (previousPrefix !== '+') oldNoNewline = true
          if (previousPrefix !== '-') newNoNewline = true
          previousPrefix = ''
          continue
        }
        const prefix = line[0]
        if (prefix !== ' ' && prefix !== '-' && prefix !== '+') invalid('invalid hunk data line')
        if (prefix !== '+') {
          if (oldNoNewline) invalid('hunk reads beyond an old-file no-newline marker')
          oldLines += 1
        }
        if (prefix !== '-') {
          if (newNoNewline) invalid('hunk writes beyond a new-file no-newline marker')
          newLines += 1
        }
        if (oldLines > oldRange.count || newLines > newRange.count) invalid('hunk data exceeds its declared line counts')
        if (prefix !== ' ') {
          hunkChanges += 1
          changedLines += 1
          if (changedLines > maxChangedLines) invalid('changed line count exceeds the configured line limit')
        }
        previousPrefix = prefix
      }
      if (oldLines !== oldRange.count || newLines !== newRange.count) invalid('hunk data does not match its declared line counts')
      if (hunkChanges === 0) invalid('hunk contains no changes')
      previousOldEnd = oldRange.position + oldRange.count
      previousNewEnd = newRange.position + newRange.count
    }
    if (hunks === 0) invalid('empty file patch has no hunk')
    if (isNew && properties.regression) hasRegression = true
  }
  if (!hasRegression) invalid('patch requires at least one new regression *.test.js file')
  return { files, changedLines }
}
