import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { AlertService } from '../services/alert.service.js';

export class AlertController {
  static async getAtRiskSummary(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const data = await AlertService.getAtRiskSummary(orgId!);
      res.status(200).json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async triggerScan(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const data = await AlertService.scanAndGenerateAlerts(orgId);
      res.status(200).json({
        success: true,
        message: 'Proactive workload and deadline risk scan completed successfully.',
        data,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}
