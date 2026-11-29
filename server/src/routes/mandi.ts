import { Router, Request, Response } from 'express';
import { fetchMandiPrices } from '../services/mandiService';

const router = Router();

router.get('/prices', async (req: Request, res: Response) => {
  try {
    const commodity = typeof req.query.commodity === 'string' ? req.query.commodity : undefined;
    const market = typeof req.query.market === 'string' ? req.query.market : undefined;
    const data = await fetchMandiPrices({ commodity, market });
    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch mandi prices' });
  }
});

export default router;
