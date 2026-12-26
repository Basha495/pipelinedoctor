import { Router } from 'express';
import mongoose from 'mongoose';
import { AppError } from '../errors.js';
import { Scan } from '../models/Scan.js';

export function scanRoutes({ scanService }) {
  const router = Router();

  // Starts a scan and answers at once. The page then asks for the scan until it is finished.
  router.post('/', async (req, res) => {
    const { scanId } = await scanService.start(req.body?.project);
    res.status(202).json({ scanId });
  });

  router.get('/:id', async (req, res) => {
    const { id } = req.params;
    const scan = mongoose.isValidObjectId(id) ? await Scan.findById(id).lean() : null;
    if (!scan) throw new AppError(404, 'SCAN_NOT_FOUND', 'This scan was not found. It may have been deleted.');
    const { fullName, status, stage, startedAt, finishedAt, failure, report } = scan;
    res.json({ id, fullName, status, stage, startedAt, finishedAt, failure, report });
  });

  return router;
}
