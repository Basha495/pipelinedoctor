import { readFileSync } from 'node:fs';
import { Router } from 'express';

// A real scan of containerd/containerd, saved as the app itself answered it. It needs no internet and no database.
const sample = JSON.parse(readFileSync(new URL('../sample/containerd-scan.json', import.meta.url), 'utf8'));

export function sampleRoutes() {
  const router = Router();
  router.get('/', (req, res) => {
    res.json(sample);
  });
  return router;
}
