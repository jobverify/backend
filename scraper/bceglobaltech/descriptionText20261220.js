import { decodeNativeEntities } from '../../scraper-support/utils/activeNativeHtml.js'

const blockTags = new Set(['address', 'article', 'aside', 'blockquote', 'caption', 'dd', 'div', 'dl', 'dt',
  'fieldset', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr',
  'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul'])
const normalize = value => value.replace(/\s+/g, ' ').trim()

// BCE's native rich text splits words, experience expressions and punctuation
// across inline spans. Preserve literal text-node spaces; an inline tag is not
// a separator. Block elements and BRs still separate visible requirement text.
// Visibility/embedded-content qualification is performed on this same tree by
// roleEvidence before this source-local renderer is used.
export const extractBceDescriptionText = root => {
  const visit = node => {
    if (node.inert || node.tag === 'script' || node.tag === 'style') return ''
    if (node.tag === 'br' || node.tag === 'hr') return '\n'
    const text = node.children.map(child => typeof child === 'string' ? decodeNativeEntities(child) : visit(child)).join('')
    const style = (node.attrs.style || '').replace(/\/\*[\s\S]*?\*\//g, '')
    const displays = [...style.matchAll(/(?:^|;)\s*display\s*:\s*([^;]+)/gi)]
    let block = blockTags.has(node.tag)
    if (displays.length) {
      // No display override occurs in the captured native descriptions. Do not
      // guess at dynamic layout or conflicting declarations on a later record.
      if (displays.length !== 1) throw Error('Unqualified BCE text display boundary')
      const value = displays[0][1].replace(/\s*!important\s*$/i, '').trim().toLowerCase()
      if (['block', 'list-item', 'table', 'table-row', 'table-cell'].includes(value)) block = true
      else if (['inline', 'inline-block', 'contents'].includes(value)) block = false
      else throw Error('Unqualified BCE text display boundary')
    }
    return block ? '\n' + text + '\n' : text
  }
  return normalize(visit(root))
}

const comparisonView = text => {
  const markers = [], pieces = []
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char !== '\u200B') { pieces.push(char); continue }
    const before = text[index - 1], after = text[index + 1]
    const kind = index === 0 || index === text.length - 1 || before === ' ' || after === ' '
      ? 'layout-edge' : /[A-Za-z]/.test(before) && /[A-Za-z]/.test(after) ? 'ascii-word-break' : 'unresolved'
    markers.push({ offset: index, kind, context: text.slice(Math.max(0, index - 32), index + 33) })
    // Unknown numeric, punctuation and script contexts stay literal. Only the
    // two observed classes can participate in a full-text equivalence proof.
    if (kind === 'unresolved') pieces.push(char)
  }
  return { text: normalize(pieces.join('')), markers }
}

// Never remove U+200B from the published description. This separate comparison
// records each marker and requires complete remaining character/word agreement.
// A real source space, different letter, number or criterion still disagrees.
export const compareBceDescriptionText = (left, right) => {
  if (left === right) return { equal: true, method: 'literal-rendered-text', leftMarkers: [], rightMarkers: [] }
  const a = comparisonView(left), b = comparisonView(right), equal = a.text === b.text
  return { equal, method: equal ? 'qualified-zero-width-text' : 'different-rendered-text',
    leftMarkers: a.markers, rightMarkers: b.markers }
}
