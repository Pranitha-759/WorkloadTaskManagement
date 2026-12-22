import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { LeaveService } from '../services/leave.service.js';
import { Leave } from '../models/Leave.js';
import { User } from '../models/User.js';
import { memoryCache } from '../utils/cache.js';
import { getLeadTeamScope } from '../utils/leadScope.js';
import { resolveBestManagerForEmployee } from '../utils/roleSpecialization.js';

export class LeaveController {
  private static async getScopedEmployeeIds(user?: AuthRequest['user']): Promise<string[] | null> {
    if (!user?._id) return [];
    const role = user.role;
    if (role === 'admin' || role === 'visitor') {
      return null; // Full organization visibility
    }
    if (role === 'employee') {
      return [String(user._id)];
    }
    if (role === 'lead') {
      const scope = await getLeadTeamScope(
        String(user._id),
        user.organizationId ? String(user.organizationId) : undefined,
        user.departmentId ? String(user.departmentId) : undefined
      );
      return scope.memberUserIds;
    }
    if (role === 'manager') {
      const orgFilter: any = { isActive: true };
      if (user.organizationId) orgFilter.organizationId = user.organizationId;
      const orgUsers = await User.find(orgFilter)
        .select('_id role title managerId departmentId')
        .populate('departmentId', 'name')
        .lean();
      const managers = orgUsers.filter((u: any) => u.role === 'manager');
      const mgrIdStr = String(user._id);
      const allowed = new Set<string>([mgrIdStr]);

      for (const u of orgUsers) {
        if (u.role === 'admin') continue;
        if (u._id.toString() === mgrIdStr) continue;
        if (u.managerId) {
          if (u.managerId.toString() === mgrIdStr) allowed.add(u._id.toString());
          continue;
        }
        if (u.role === 'employee' || u.role === 'lead') {
          const best = resolveBestManagerForEmployee(u, managers);
          if (best && best._id.toString() === mgrIdStr) {
            allowed.add(u._id.toString());
          }
        }
      }
      return Array.from(allowed);
    }
    return [String(user._id)];
  }

  static async getLeaves(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { employeeId, status, startDate, endDate } = req.query;
      const scopedIds = await LeaveController.getScopedEmployeeIds(req.user);

      const leaves = await LeaveService.getLeaves({
        organizationId: orgId,
        employeeId: employeeId as string,
        employeeIds: scopedIds ?? undefined,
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

  private static async ensureReviewerAuthorization(
    req: AuthRequest,
    leaveId: string,
    res: Response
  ): Promise<boolean> {
    const targetLeave: any = await Leave.findById(leaveId)
      .populate('employeeId', '_id role managerId organizationId')
      .lean();
    if (!targetLeave) {
      res.status(404).json({ success: false, message: 'Leave request not found' });
      return false;
    }

    const empDoc = targetLeave.employeeId;
    const empIdStr = empDoc?._id?.toString() || targetLeave.employeeId?.toString();

    // Corporate compliance: nobody can self-approve or self-reject their own leave request
    if (req.user?.role !== 'visitor' && empIdStr && String(req.user?._id) === empIdStr) {
      res.status(403).json({
        success: false,
        message: 'Corporate Policy: You cannot approve or reject your own leave request.',
      });
      return false;
    }

    if (req.user?.role === 'manager') {
      const scopedIds = await LeaveController.getScopedEmployeeIds(req.user);
      if (scopedIds && !scopedIds.includes(empIdStr)) {
        res.status(403).json({
          success: false,
          message: 'Managers can only review leave requests for employees in their own team.',
        });
        return false;
      }
    }

    if (req.user?.role === 'admin') {
      // Corporate hierarchy: Reporting Managers approve Employee & Team Lead leaves;
      // Admin reviews Managers' leaves (or un-managed staff when no active Manager exists).
      if (['employee', 'lead'].includes(empDoc?.role)) {
        const hasReportingManager =
          Boolean(empDoc?.managerId) ||
          Boolean(
            await User.exists({
              organizationId: targetLeave.organizationId || req.user.organizationId,
              role: 'manager',
              isActive: true,
            })
          );
        if (hasReportingManager) {
          res.status(403).json({
            success: false,
            message:
              'Corporate Policy: Employee and Team Lead leave requests are approved by their Reporting Manager. Admin reviews Manager leave requests.',
          });
          return false;
        }
      }
    }

    return true;
  }

  static async approveLeave(req: AuthRequest, res: Response): Promise<void> {
    try {
      const reviewerId = req.user?._id;
      const { comment } = req.body;
      const id = req.params.id as string;

      if (!(await LeaveController.ensureReviewerAuthorization(req, id, res))) return;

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

      if (!(await LeaveController.ensureReviewerAuthorization(req, id, res))) return;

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
