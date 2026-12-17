import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { CapacityService } from '../services/capacity.service.js';

export class CapacityController {
  static async getEmployeeCapacity(req: AuthRequest, res: Response): Promise<void> {
    try {
      const employeeId = req.params.employeeId as string;
      const { startDate, endDate } = req.query;

      const now = new Date();
      const start = startDate ? new Date(startDate as string) : new Date(now.getFullYear(), now.getMonth(), 1);
      const end = endDate ? new Date(endDate as string) : new Date(now.getFullYear(), now.getMonth() + 1, 0);

      const capacity = await CapacityService.calculateCapacity(employeeId, start, end);
      res.status(200).json({ success: true, data: capacity });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}
