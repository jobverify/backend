/**
 * Preview or rebuild the jobs text index for titles and companies.
 *
 * Usage:
 *   node scripts/rebuildJobTextIndex.js
 *   node scripts/rebuildJobTextIndex.js --confirm
 */

import mongoose from 'mongoose'
import connectDB from '../db/db.js'
import Job from '../src/models/Job.js'

const INDEX_NAME = 'job_search_text'
const [INDEX_KEYS, INDEX_OPTIONS] = Job.schema.indexes()
  .find(([, options]) => options.name === INDEX_NAME)

const main = async () => {
  mongoose.set('autoIndex', false)
  mongoose.set('autoCreate', false)
  await connectDB()
  const jobs = mongoose.connection.db.collection(Job.collection.name)
  const current = (await jobs.listIndexes().toArray())
    .find((index) => index.name === INDEX_NAME)

  console.log(JSON.stringify({
    mode: process.argv.includes('--confirm') ? 'rebuild' : 'preview',
    current: current ? { key: current.key, weights: current.weights } : null,
    desired: { key: INDEX_KEYS, weights: INDEX_OPTIONS.weights },
  }, null, 2))

  if (!process.argv.includes('--confirm')) {
    console.log('\nPreview only. Re-run with --confirm to rebuild the index.')
    return
  }

  if (current) await jobs.dropIndex(INDEX_NAME)
  await jobs.createIndex(INDEX_KEYS, INDEX_OPTIONS)

  const stats = await mongoose.connection.db.command({
    collStats: Job.collection.name,
    scale: 1024 * 1024,
  })
  console.log(JSON.stringify({
    rebuilt: INDEX_NAME,
    textIndexMB: stats.indexSizes?.[INDEX_NAME] ?? null,
    totalIndexMB: stats.totalIndexSize,
  }, null, 2))
}

main()
  .catch((error) => {
    console.error('Job text-index rebuild failed:', error)
    process.exitCode = 1
  })
  .finally(() => mongoose.disconnect())
