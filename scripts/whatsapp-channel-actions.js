import '../loadEnv.js';
import mongoose from 'mongoose';
import { APIError } from '../src/middleware/errorHandler.js';
import { configureMongoDns } from '../src/utils/mongoDns.js';
import { assertSecureMongoConnection } from '../src/utils/mongoConnectionPolicy.js';
import { createGowaProvider } from '../src/services/gowaProvider.js';
import { readWhatsAppChannelActionsConfig, runWhatsAppChannelActions } from '../src/services/whatsappChannelActions.js';

try {
  const config = readWhatsAppChannelActionsConfig(process.env, process.argv.slice(2));
  const provider = createGowaProvider();
  if (!provider) throw new APIError(503, 'Configure GOWA and pair the device before running this workflow.');
  if (!process.env.MONGO_URI) throw new APIError(503, 'Configure the Jobverify MONGO_URI secret.');
  assertSecureMongoConnection(process.env.MONGO_URI);
  configureMongoDns();
  // Preview must not create collections/indexes as a side effect of model imports.
  await mongoose.connect(process.env.MONGO_URI, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 15_000 });
  const result = await runWhatsAppChannelActions({ ...config, provider });
  console.log(JSON.stringify(result));
  if (!['preview', 'sent', 'empty'].includes(result.status)) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof APIError ? error.message : 'WhatsApp Channel run failed. Check database access, pairing and delivery history.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
