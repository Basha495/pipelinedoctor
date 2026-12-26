import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { connectDatabase } from './db.js';
import { createGitHubClient } from './github/client.js';
import { createScanService } from './scans/scanService.js';

const projectDir = join(import.meta.dirname, '..', '..');
const envFile = join(projectDir, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig(process.env);

console.log('Starting the database. The first run downloads MongoDB (about 600 MB).');
const database = await connectDatabase({
  uri: config.mongodbUri,
  dataDir: join(projectDir, '.data', 'mongo'),
});

const github = createGitHubClient({ fetch, token: config.githubToken });
const scanService = createScanService({ github });
await scanService.recover();

const server = createApp({ scanService }).listen(config.port, '127.0.0.1', async (error) => {
  if (error) {
    console.error(`Could not start on port ${config.port}: ${error.message}`);
    await database.stop();
    process.exit(1);
  }
  console.log(`Server ready on http://127.0.0.1:${config.port}`);
});

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  server.close();
  await database.stop();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
