import { Router } from 'express';
import { lookupPostcode } from '../services/postcodeService.js';

const router = Router();

router.get('/:pc', async (req, res, next) => {
  try {
    const result = await lookupPostcode(req.params.pc);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
