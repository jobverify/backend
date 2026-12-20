import '../loadEnv.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import mongoose from 'mongoose';
import connectDB from '../db/db.js';
import { refreshCompanyClassifications } from '../src/services/companyClassificationService.js';

// Backfill company filters without invoking the job inference models.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const controller = new AbortController();
  process.once('SIGTERM', () => controller.abort());
  process.once('SIGINT', () => controller.abort());
  try {
    await connectDB();
    const summary = await refreshCompanyClassifications({ signal: controller.signal,
      ...(process.argv.includes('--no-websites') ? { budgetMs: 0 } : {}),
    });
    console.log(JSON.stringify({ companyClassification: summary }));
    if (summary.cancelled) process.exitCode = 1;
  } finally { await mongoose.disconnect(); }
}
