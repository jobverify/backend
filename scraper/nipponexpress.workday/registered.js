import { runNipponCurrentPublication } from './currentPublication20261119.js'

export const run = options => runNipponCurrentPublication({ ...options, publicCatalog: true })
