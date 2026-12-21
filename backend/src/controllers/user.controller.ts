import { Response } from 'express';
import crypto from 'crypto';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { User } from '../models/User.js';
import { EmployeeSkill } from '../models/EmployeeSkill.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Organization } from '../models/Organization.js';
import { Centre } from '../models/Centre.js';
import { Department } from '../models/Department.js';
import { WorkingSchedule } from '../models/WorkingSchedule.js';
import { EmailService } from '../services/email.service.js';
import { memoryCache } from '../utils/cache.js';
import { resolveBestManagerForEmployee } from '../utils/roleSpecialization.js';
import { pickIndianAvatar } from '../utils/indianAvatar.js';
import { resolveRoleTaskScope } from '../utils/leadScope.js';

function generateTemporaryPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const specials = '@#$%&*!';
  const pick = (pool: string) => pool[crypto.randomInt(0, pool.length)];
  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(specials),
    pick(upper),
    pick(lower),
  ];
  return `Ws${chars.join('')}`;
}

export class UserController {
  static async getUsers(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { role, departmentId, search, scope } = req.query;
      const isTeamScoped =
        String(scope || '').toLowerCase() === 'team' &&
        ['manager', 'lead'].includes(req.user?.role || '');

      const cacheKey = `users_list:${orgId}:${isTeamScoped ? `${req.user?.role}:${req.user?._id}` : ''}:${role || ''}:${departmentId || ''}:${search || ''}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      const query: any = { organizationId: orgId, isActive: true };
      if (isTeamScoped && req.user) {
        const roleScope = await resolveRoleTaskScope(req.user);
        const allowedIds = new Set<string>(roleScope.memberIds);
        allowedIds.add(String(req.user._id));
        if (req.user.role === 'lead') {
          const leadDoc = await User.findById(req.user._id).select('managerId').lean();
          if (leadDoc?.managerId) {
            allowedIds.add(leadDoc.managerId.toString());
          }
        }
        query._id = { $in: Array.from(allowedIds) };
      }
      if (role) query.role = role;
      if (departmentId) query.departmentId = departmentId;
      if (search) {
        query.$or = [
          { firstName: { $regex: search, $options: 'i' } },
          { lastName: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
          { title: { $regex: search, $options: 'i' } },
        ];
      }

      const users = await User.find(query)
        .select('firstName lastName email role title avatar departmentId centreId managerId workingHoursPerDay isActive isAvailableForDoubts mentorAvgRating')
        .populate('departmentId', 'name')
        .populate('centreId', 'name location')
        .sort({ firstName: 1 })
        .lean();

      if (isTeamScoped) {
        const roleOrder: Record<string, number> = { manager: 0, lead: 1, employee: 2, admin: 3 };
        users.sort((a: any, b: any) => {
          const rDiff = (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9);
          if (rDiff !== 0) return rDiff;
          return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
        });
      }

      const payload = { success: true, count: users.length, data: users };
      memoryCache.set(cacheKey, payload, 25);
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getUserById(req: AuthRequest, res: Response): Promise<void> {
    try {
      const user = await User.findById(req.params.id)
        .populate('departmentId centreId organizationId')
        .lean();

      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      // Fetch user's skills and team memberships
      const [skills, teams] = await Promise.all([
        EmployeeSkill.find({ employeeId: user._id }).populate('skillId').lean(),
        TeamMembership.find({ userId: user._id, isActive: true }).populate('teamId').lean(),
      ]);

      res.status(200).json({
        success: true,
        data: {
          ...user,
          skills,
          teams,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createUser(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const {
        email,
        password,
        firstName,
        lastName,
        role = 'employee',
        title,
        departmentId,
        centreId,
        managerId,
        skillIds,
        phone,
        workingHoursPerDay = 8.5,
      } = req.body;

      const normalizedEmail = email.toLowerCase().trim();
      const existing = await User.findOne({ email: normalizedEmail });
      if (existing) {
        res.status(409).json({ success: false, message: 'A user with this email already exists' });
        return;
      }

      const defaultTitles: Record<string, string> = {
        admin: 'System Administrator',
        manager: 'Engineering & Operations Manager',
        lead: 'Team Lead',
        employee: 'Software Engineer',
      };

      const org = orgId ? await Organization.findById(orgId).lean() : await Organization.findOne({}).lean();
      if (!org) {
        res.status(400).json({ success: false, message: 'Organization not found' });
        return;
      }

      let resolvedCentreId = centreId || undefined;
      let resolvedDeptId = departmentId || undefined;

      if (!resolvedCentreId) {
        const defaultCentre = await Centre.findOne({ organizationId: org._id, isActive: true }).select('_id').lean();
        if (defaultCentre) resolvedCentreId = defaultCentre._id.toString();
      }
      if (!resolvedDeptId) {
        const deptQuery: any = { organizationId: org._id, isActive: true };
        if (resolvedCentreId) deptQuery.centreId = resolvedCentreId;
        const defaultDept =
          (await Department.findOne(deptQuery).select('_id').lean()) ||
          (await Department.findOne({ organizationId: org._id, isActive: true }).select('_id').lean());
        if (defaultDept) resolvedDeptId = defaultDept._id.toString();
      }

      const resolvedTitle = title?.trim() || defaultTitles[role] || 'Team Member';
      let resolvedManagerId = managerId || undefined;
      if (!resolvedManagerId && (role === 'employee' || role === 'lead')) {
        const [deptDoc, orgManagers] = await Promise.all([
          resolvedDeptId ? Department.findById(resolvedDeptId).select('name').lean() : Promise.resolve(null),
          User.find({ organizationId: org._id, role: 'manager', isActive: true })
            .populate('departmentId', 'name')
            .lean(),
        ]);
        const matchedManager = resolveBestManagerForEmployee(
          {
            title: resolvedTitle,
            departmentId: resolvedDeptId
              ? { _id: resolvedDeptId, name: deptDoc?.name || '' }
              : undefined,
          },
          orgManagers
        );
        if (matchedManager) {
          resolvedManagerId = matchedManager._id.toString();
        }
      }

      const temporaryPassword = (password && password.trim()) || generateTemporaryPassword();

      const createdUser = await User.create({
        email: normalizedEmail,
        password: temporaryPassword,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        role,
        title: resolvedTitle,
        organizationId: org._id,
        departmentId: resolvedDeptId,
        centreId: resolvedCentreId,
        ...(resolvedManagerId ? { managerId: resolvedManagerId } : {}),
        phone,
        avatar: req.body.avatar || pickIndianAvatar(firstName, lastName),
        workingHoursPerDay: Number(workingHoursPerDay) || 8.5,
        mustChangePassword: true,
        isActive: true,
      });

      await WorkingSchedule.create({
        organizationId: org._id,
        employeeId: createdUser._id,
        dailyHours: Number(workingHoursPerDay) || 8.5,
        workingDays: org.workingSchedule?.workDays || [1, 2, 3, 4, 5, 6],
        shiftName: 'Standard Day Shift',
      });

      if (Array.isArray(skillIds) && skillIds.length > 0) {
        const uniqueSkillIds = Array.from(new Set(skillIds.filter(Boolean).map(String)));
        await EmployeeSkill.insertMany(
          uniqueSkillIds.map((sId) => ({
            employeeId: createdUser._id,
            skillId: sId,
            proficiency: 4,
          })),
          { ordered: false }
        ).catch(() => null);
      }

      memoryCache.flush();

      const populatedUser = await User.findById(createdUser._id)
        .populate('departmentId', 'name')
        .populate('centreId', 'name location')
        .lean();

      const creatorName = req.user
        ? `${req.user.firstName} ${req.user.lastName}`.trim()
        : 'WorkSphere Administrator';

      const emailResult = await EmailService.sendWelcomeCredentialsEmail({
        to: normalizedEmail,
        recipientName: `${firstName.trim()} ${lastName.trim()}`.trim(),
        temporaryPassword,
        role,
        title: createdUser.title,
        departmentName: (populatedUser?.departmentId as any)?.name,
        branchName: (populatedUser?.centreId as any)?.name,
        createdByName: creatorName,
      });

      res.status(201).json({
        success: true,
        message: 'Workforce profile created successfully',
        data: {
          ...(populatedUser || createdUser.toJSON()),
          credentialsEmailSent: emailResult.success,
          credentialsEmailTo: emailResult.deliveredTo || normalizedEmail,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async updateUser(req: AuthRequest, res: Response): Promise<void> {
    try {
      const allowedUpdates = ['firstName', 'lastName', 'title', 'role', 'departmentId', 'centreId', 'phone', 'isActive', 'workingHoursPerDay'];
      const updates: any = {};
      for (const key of allowedUpdates) {
        if (req.body[key] !== undefined) {
          updates[key] = req.body[key];
        }
      }

      const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true })
        .populate('departmentId centreId')
        .lean();

      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      res.status(200).json({ success: true, data: user });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

