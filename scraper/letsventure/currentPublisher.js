import { activeHead, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

export const ABOUT_URL = 'https://lvxventures.com/about-us'
const HOME_TITLE = 'Angel Investing & Startup Investing in India | LVX'
const ABOUT_TITLE = 'About LVX | Private Market Investing Platform in India'
const recruiting = /\b(?:careers?|jobs?|vacancies|openings|open (?:roles|positions)|join (?:our|the) team|work with us|recruit(?:ing|ment)?)\b/i

function currentDocument(html, exactUrl, title) {
  const document = readNativeDocument(html)
  const titles = activeHead(html).titles
  const canonicals = document.nodes((node) => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (titles.length !== 1 || titles[0] !== title || canonicals.length !== 1
    || ![exactUrl, exactUrl.replace(/\/$/, '')].includes(canonicals[0].attrs.href)
    || document.nodes((node) => node.tag === 'base').length) return null
  const activeText = document.nodes((node) => node.tag === 'body').map((node) => document.text(node)).join(' ')
  if (!/\bLVX\s*\(formerly LetsVenture\)/i.test(activeText)) return null
  return document
}

function declaresRecruiting(html, document) {
  return activeRecruitmentNavigationDeclarations(html).length > 0 || document.nodes((node) => node.tag === 'a'
    && recruiting.test([node.attrs.href, node.attrs['aria-label'], node.attrs.title, document.text(node)].join(' '))).length > 0
}

export function hasCurrentLvxAboutDeclaration(html, exactUrl) {
  const document = currentDocument(html, exactUrl, HOME_TITLE)
  return Boolean(document && document.nodes((node) => node.tag === 'a' && [ABOUT_URL, '/about-us'].includes(node.attrs.href)).length
    && !declaresRecruiting(html, document))
}

export function verifiesCurrentLvxAbout(html) {
  const document = currentDocument(html, ABOUT_URL, ABOUT_TITLE)
  return Boolean(document && !declaresRecruiting(html, document))
}
