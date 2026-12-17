import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { Skill } from '../models/Skill.js';
import { Holiday } from '../models/Holiday.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { WorkingSchedule } from '../models/WorkingSchedule.js';

const router = Router();

router.use(authenticate);

// Skills
router.get('/skills', async (req: AuthRequest, res: Response) => {
  try {
    const skills = await Skill.find().sort({ category: 1, name: 1 }).lean();
    res.status(200).json({ success: true, count: skills.length, data: skills });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/skills', requireRole(['admin', 'manager', 'lead', 'visitor']), async (req: AuthRequest, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    const category = String(req.body?.category || 'General').trim() || 'General';
    const description = req.body?.description ? String(req.body.description).trim() : undefined;
    if (!name) {
      res.status(400).json({ success: false, message: 'Skill name is required' });
      return;
    }

    const existing = await Skill.findOne({
      name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    });
    if (existing) {
      res.status(200).json({ success: true, data: existing });
      return;
    }

    const skill = await Skill.create({ name, category, ...(description ? { description } : {}) });
    res.status(201).json({ success: true, data: skill });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Holidays
router.get('/holidays', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.user?.organizationId;
    const holidays = await Holiday.find({ organizationId: orgId }).sort({ date: 1 }).lean();
    res.status(200).json({ success: true, count: holidays.length, data: holidays });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/holidays', requireRole(['admin', 'manager', 'visitor']), async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.user?.organizationId;
    const holiday = await Holiday.create({ ...req.body, organizationId: orgId });
    res.status(201).json({ success: true, data: holiday });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Audit Logs
router.get('/audit-logs', requireRole(['admin', 'visitor']), async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.user?.organizationId;
    const logs = await ActivityLog.find({ organizationId: orgId })
      .populate('userId', 'firstName lastName email role')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.status(200).json({ success: true, count: logs.length, data: logs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

