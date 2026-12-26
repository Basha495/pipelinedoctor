import express from 'express';
import { AppError, handleErrors } from './errors.js';
import { projectRoutes } from './routes/projects.js';
import { sampleRoutes } from './routes/sample.js';
import { scanRoutes } from './routes/scans.js';

// Builds the app without starting it, so tests can use it directly.
export function createApp({ scanService } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/scans', scanRoutes({ scanService }));
  app.use('/api/projects', projectRoutes());
  app.use('/api/sample', sampleRoutes());

  app.use((req, res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'This address does not exist.'));
  });
  app.use(handleErrors);
  return app;
}
