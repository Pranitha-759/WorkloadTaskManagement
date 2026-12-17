import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { LeaveService } from '../services/leave.service.js';
import { memoryCache } from '../utils/cache.js';

export class LeaveController {
  static async getLeaves(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { employeeId, status, startDate, endDate } = req.query;

      const leaves = await LeaveService.getLeaves({
        organizationId: orgId,
        employeeId: employeeId as string,
        status: status as any,
        startDate: startDate as string,
        endDate: endDate as string,
      });

      res.status(200).json({ success: true, count: leaves.length, data: leaves });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async requestLeave(req: AuthRequest, res: Response): Promise<void> {
    try {
      const employeeId = req.user?._id;
      const orgId = req.user?.organizationId;

      const leave = await LeaveService.requestLeave({
        employeeId: employeeId!,
        organizationId: orgId!,
        ...req.body,
      });

      memoryCache.flush();
      res.status(201).json({ success: true, message: 'Leave request submitted', data: leave });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async approveLeave(req: AuthRequest, res: Response): Promise<void> {
    try {
      const reviewerId = req.user?._id;
      const { comment } = req.body;
      const id = req.params.id as string;

      const leave = await LeaveService.reviewLeave(id, reviewerId!, 'approved', comment);
      memoryCache.flush();
      res.status(200).json({ success: true, message: 'Leave approved successfully', data: leave });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async rejectLeave(req: AuthRequest, res: Response): Promise<void> {
    try {
      const reviewerId = req.user?._id;
      const { comment } = req.body;
      const id = req.params.id as string;

      const leave = await LeaveService.reviewLeave(id, reviewerId!, 'rejected', comment);
      memoryCache.flush();
      res.status(200).json({ success: true, message: 'Leave rejected', data: leave });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async cancelLeave(req: AuthRequest, res: Response): Promise<void> {
    try {
      const employeeId = req.user?._id;
      const id = req.params.id as string;
      const leave = await LeaveService.cancelLeave(id, employeeId!);
      memoryCache.flush();
      res.status(200).json({ success: true, message: 'Leave request cancelled', data: leave });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }
}
