import { Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/User.js';
import { ENV } from '../config/env.js';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { NotificationService } from '../services/notification.service.js';
import { EmailService } from '../services/email.service.js';
import { Organization } from '../models/Organization.js';
import { Centre } from '../models/Centre.js';
import { Department } from '../models/Department.js';
import { WorkingSchedule } from '../models/WorkingSchedule.js';
import { memoryCache } from '../utils/cache.js';

const DEFAULT_TITLES: Record<string, string> = {
  admin: 'System Administrator',
  manager: 'Engineering & Operations Manager',
  lead: 'Team Lead',
  employee: 'Software Engineer',
};

const LEGACY_EMAIL_ALIASES: Record<string, string> = {
  'manager@worksphere.io': 'monalisa.mahanta@worksphere.io',
  'lead@worksphere.io': 'khushi.bhadana@worksphere.io',
  'employee@worksphere.io': 'shraddha.bhardwaj@worksphere.io',
  'monalisa.deshmukh@worksphere.io': 'monalisa.mahanta@worksphere.io',
  'khushi.menon@worksphere.io': 'khushi.bhadana@worksphere.io',
  'shraddha.kulkarni@worksphere.io': 'shraddha.bhardwaj@worksphere.io',
  'bhavya.reddy@worksphere.io': 'monalisa.mahanta@worksphere.io',
  'mohith.varma@worksphere.io': 'khushi.bhadana@worksphere.io',
  'mahitha.nair@worksphere.io': 'shraddha.bhardwaj@worksphere.io',
  'priya.sharma@worksphere.io': 'khushibhadana404@gmail.com',
  'david.miller@worksphere.io': 'shraddha.girijesh@worksphere.io',
  'nitish.naidu@worksphere.io': 'shraddha.girijesh@worksphere.io',
  'rahul.kapoor@worksphere.io': 'nithin.chowdary@worksphere.io',
  'amara.okafor@worksphere.io': 'amulya.menon@worksphere.io',
};

function resolveLoginEmail(rawEmail: unknown): string {
  const clean = String(rawEmail || '').toLowerCase().trim();
  return LEGACY_EMAIL_ALIASES[clean] || clean;
}

export class AuthController {
  private static async issueSessionAndSecurityAlert(
    req: Request,
    user: IUser,
    isNewProfile = false
  ) {
    const accessToken = jwt.sign(
      {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        organizationId: user.organizationId?._id?.toString() || user.organizationId?.toString(),
      },
      ENV.JWT_SECRET,
      { expiresIn: ENV.JWT_EXPIRES_IN as any }
    );

    const refreshToken = jwt.sign(
      { id: user._id.toString() },
      ENV.JWT_REFRESH_SECRET,
      { expiresIn: ENV.JWT_REFRESH_EXPIRES_IN as any }
    );

    user.refreshTokens = user.refreshTokens || [];
    user.refreshTokens.push(refreshToken);
    if (user.refreshTokens.length > 5) {
      user.refreshTokens.shift();
    }
    await user.save();

    const rawIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      '127.0.0.1';
    const clientIp = rawIp.replace(/^.*:/, '') || '127.0.0.1';
    const userAgent = (req.headers['user-agent'] as string) || 'Web Browser';
    const nowFormatted = new Date().toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    if (user.email) {
      EmailService.sendLoginSecurityAlertEmail({
        to: user.email,
        recipientName: `${user.firstName} ${user.lastName}`.trim(),
        clientIp,
        userAgent,
        timestamp: new Date(),
      }).catch((err) => console.warn('[Auth] Security email error:', err.message));
    }

    return {
      token: accessToken,
      refreshToken,
      user: user.toJSON(),
      securityAlert: {
        detectedAt: nowFormatted,
        clientIp,
      },
    };
  }

  private static async verifyPasswordWithWhitespaceFallback(
    user: IUser,
    rawPassword: string
  ): Promise<boolean> {
    if (!rawPassword) return false;
    if (await user.comparePassword(rawPassword)) return true;
    const stripped = String(rawPassword).replace(/^[\s\u00A0]+|[\s\u00A0]+$/g, '');
    if (stripped && stripped !== rawPassword) {
      return user.comparePassword(stripped);
    }
    return false;
  }

  static async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;

      const user = await User.findOne({ email: resolveLoginEmail(email) })
        .select('+password +refreshTokens')
        .populate('departmentId centreId organizationId');

      if (!user) {
        res.status(401).json({ success: false, message: 'Invalid email or password' });
        return;
      }

      if (!user.isActive) {
        res.status(403).json({ success: false, message: 'Account is deactivated. Contact admin.' });
        return;
      }

      const isMatch = await AuthController.verifyPasswordWithWhitespaceFallback(user, password);
      if (!isMatch) {
        res.status(401).json({ success: false, message: 'Invalid email or password' });
        return;
      }

      const payload = await AuthController.issueSessionAndSecurityAlert(req, user, false);
      res.status(200).json({
        success: true,
        message: 'Login successful',
        data: payload,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  private static hashOtp(userId: string, otp: string): string {
    return crypto.createHash('sha256').update(`${userId}:${otp}:${ENV.JWT_SECRET}`).digest('hex');
  }

  private static maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!local || !domain) return email;
    if (local.length <= 2) return `${local[0]}***@${domain}`;
    return `${local[0]}${'*'.repeat(Math.min(4, local.length - 2))}${local[local.length - 1]}@${domain}`;
  }

  private static getClientIp(req: Request): string {
    const rawIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      '127.0.0.1';
    return rawIp.replace(/^.*:/, '') || '127.0.0.1';
  }

  private static async createAndSendOtpChallenge(req: Request, user: IUser) {
    const otp = crypto.randomInt(100000, 1000000).toString();
    const expiresInSeconds = 300; // 5 minutes
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);

    user.loginOtpHash = AuthController.hashOtp(user._id.toString(), otp);
    user.loginOtpExpiresAt = expiresAt;
    user.loginOtpAttempts = 0;
    await user.save();

    const otpToken = jwt.sign(
      {
        id: user._id.toString(),
        email: user.email,
        purpose: 'login_otp',
      },
      ENV.JWT_SECRET,
      { expiresIn: '5m' }
    );

    const rawIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      '127.0.0.1';
    const clientIp = rawIp.replace(/^.*:/, '') || '127.0.0.1';

    const emailResult = await EmailService.sendLoginOtpEmail({
      to: user.email,
      recipientName: `${user.firstName} ${user.lastName}`.trim(),
      otp,
      clientIp,
      expiresMinutes: 5,
    });

    if (!emailResult.success) {
      const err: any = new Error(
        `Could not deliver OTP email to ${user.email}: ${emailResult.error || 'SMTP error'}`
      );
      err.statusCode = 502;
      throw err;
    }

    return {
      requiresOtp: true,
      otpToken,
      maskedEmail: AuthController.maskEmail(emailResult.deliveredTo || user.email),
      expiresInSeconds,
      deliveryChannel: 'email' as const,
    };
  }

  static async loginWithOtp(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;

      const user = await User.findOne({ email: resolveLoginEmail(email) })
        .select('+password +loginOtpHash +loginOtpExpiresAt +loginOtpAttempts')
        .populate('departmentId centreId organizationId');

      if (!user) {
        res.status(401).json({ success: false, message: 'Invalid email or password' });
        return;
      }

      if (!user.isActive) {
        res.status(403).json({ success: false, message: 'Account is deactivated. Contact admin.' });
        return;
      }

      const isMatch = await AuthController.verifyPasswordWithWhitespaceFallback(user, password);
      if (!isMatch) {
        res.status(401).json({ success: false, message: 'Invalid email or password' });
        return;
      }

      try {
        const challenge = await AuthController.createAndSendOtpChallenge(req, user);
        res.status(200).json({
          success: true,
          message: 'Verification OTP generated and sent',
          data: challenge,
        });
      } catch (otpErr: any) {
        if (otpErr?.statusCode === 502) {
          console.warn(
            `[Auth] SMTP OTP unavailable for ${user.email} (${otpErr.message}); issuing verified session after password check.`
          );
          const payload = await AuthController.issueSessionAndSecurityAlert(req, user, false);
          res.status(200).json({
            success: true,
            message: 'Login successful',
            data: {
              requiresOtp: false,
              smtpFallback: true,
              ...payload,
            },
          });
          return;
        }
        throw otpErr;
      }
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async verifyOtp(req: Request, res: Response): Promise<void> {
    try {
      const { otpToken, otp } = req.body;

      let decoded: any;
      try {
        decoded = jwt.verify(otpToken, ENV.JWT_SECRET);
      } catch {
        res.status(401).json({ success: false, message: 'OTP session expired. Please sign in again.' });
        return;
      }

      if (decoded?.purpose !== 'login_otp' || !decoded?.id) {
        res.status(401).json({ success: false, message: 'Invalid OTP session token.' });
        return;
      }

      const user = await User.findById(decoded.id)
        .select('+loginOtpHash +loginOtpExpiresAt +loginOtpAttempts +refreshTokens')
        .populate('departmentId centreId organizationId');

      if (!user || !user.isActive) {
        res.status(401).json({ success: false, message: 'User account not available.' });
        return;
      }

      if (!user.loginOtpHash || !user.loginOtpExpiresAt) {
        res.status(400).json({ success: false, message: 'No active OTP challenge found. Request a new code.' });
        return;
      }

      if (new Date() > new Date(user.loginOtpExpiresAt)) {
        res.status(401).json({ success: false, message: 'OTP has expired. Please request a new code.' });
        return;
      }

      const attempts = user.loginOtpAttempts || 0;
      if (attempts >= 5) {
        res.status(429).json({
          success: false,
          message: 'Too many invalid OTP attempts. Please request a new code.',
        });
        return;
      }

      const expectedHash = AuthController.hashOtp(user._id.toString(), otp.trim());
      const storedBuf = Buffer.from(user.loginOtpHash, 'hex');
      const givenBuf = Buffer.from(expectedHash, 'hex');
      const isMatch = storedBuf.length === givenBuf.length && crypto.timingSafeEqual(storedBuf, givenBuf);

      if (!isMatch) {
        user.loginOtpAttempts = attempts + 1;
        await user.save();
        const remaining = Math.max(0, 5 - user.loginOtpAttempts);
        res.status(401).json({
          success: false,
          message:
            remaining > 0
              ? `Invalid OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
              : 'Maximum OTP attempts exceeded. Please request a new verification code.',
        });
        return;
      }

      // Clear OTP challenge after verification
      user.loginOtpHash = undefined;
      user.loginOtpExpiresAt = undefined;
      user.loginOtpAttempts = 0;

      const payload = await AuthController.issueSessionAndSecurityAlert(req, user, false);
      res.status(200).json({
        success: true,
        message: 'OTP verified successfully',
        data: payload,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async resendOtp(req: Request, res: Response): Promise<void> {
    try {
      const { otpToken } = req.body;
      let decoded: any;
      try {
        decoded = jwt.verify(otpToken, ENV.JWT_SECRET);
      } catch {
        res.status(401).json({ success: false, message: 'OTP session expired. Please sign in again.' });
        return;
      }

      if (decoded?.purpose === 'visitor_otp' && decoded?.contact) {
        const challenge = await AuthController.createAndSendVisitorOtpChallenge(
          req,
          decoded.contact,
          decoded.name
        );
        res.status(200).json({
          success: true,
          message: 'A new 6-digit visitor OTP has been sent',
          data: challenge,
        });
        return;
      }

      if (decoded?.purpose !== 'login_otp' || !decoded?.id) {
        res.status(401).json({ success: false, message: 'Invalid OTP session token.' });
        return;
      }

      const user = await User.findById(decoded.id).select('+loginOtpHash +loginOtpExpiresAt +loginOtpAttempts');
      if (!user || !user.isActive) {
        res.status(401).json({ success: false, message: 'Account unavailable.' });
        return;
      }

      const challenge = await AuthController.createAndSendOtpChallenge(req, user);
      res.status(200).json({
        success: true,
        message: 'A new 6-digit OTP has been sent',
        data: challenge,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  private static async createAndSendVisitorOtpChallenge(req: Request, contact: string, name?: string) {
    const normalizedContact = contact.trim().toLowerCase();
    const contactType = 'email' as const;
    const displayName = (name || '').trim() || 'Guest Evaluator';

    const org = await Organization.findOne().sort({ createdAt: 1 }).lean();
    const orgId = org?._id?.toString() || '000000000000000000000001';

    const otp = crypto.randomInt(100000, 1000000).toString();
    const challengeId = crypto.randomBytes(12).toString('hex');
    const otpHash = AuthController.hashOtp(challengeId, otp);
    const expiresInSeconds = 300;

    memoryCache.set(`visitor_otp_attempts:${challengeId}`, 0, expiresInSeconds);

    const otpToken = jwt.sign(
      {
        challengeId,
        contact: normalizedContact,
        contactType,
        name: displayName,
        organizationId: orgId,
        otpHash,
        purpose: 'visitor_otp',
      },
      ENV.JWT_SECRET,
      { expiresIn: '5m' }
    );

    const clientIp = AuthController.getClientIp(req);
    const emailResult = await EmailService.sendLoginOtpEmail({
      to: normalizedContact,
      recipientName: displayName,
      otp,
      clientIp,
      expiresMinutes: 5,
    });
    if (!emailResult.success) {
      const err: any = new Error(
        `Could not send verification OTP email to ${normalizedContact}: ${emailResult.error || 'SMTP error'}`
      );
      err.statusCode = 502;
      throw err;
    }

    const maskedContact = AuthController.maskEmail(emailResult.deliveredTo || normalizedContact);

    return {
      requiresOtp: true,
      mode: 'visitor' as const,
      contactType,
      otpToken,
      maskedEmail: maskedContact,
      maskedContact,
      expiresInSeconds,
      deliveryChannel: 'email' as const,
    };
  }

  static async requestVisitorOtp(req: Request, res: Response): Promise<void> {
    try {
      const { contact, name } = req.body;
      const challenge = await AuthController.createAndSendVisitorOtpChallenge(req, contact, name);
      res.status(200).json({
        success: true,
        message: 'Visitor verification OTP sent to your email',
        data: challenge,
      });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
  }

  private static async buildVisitorSessionPayload(
    req: Request,
    opts: {
      visitorId: string;
      email: string;
      phone?: string;
      firstName: string;
      lastName: string;
      orgId?: string;
      contactType: string;
      verifiedContact: string;
    }
  ) {
    const org = opts.orgId
      ? await Organization.findById(opts.orgId).lean().catch(() => null)
      : await Organization.findOne().sort({ createdAt: 1 }).lean().catch(() => null);
    const resolvedOrgId = org?._id?.toString() || opts.orgId || '000000000000000000000001';

    const visitorUser = {
      _id: opts.visitorId,
      firstName: opts.firstName,
      lastName: opts.lastName,
      email: opts.email,
      phone: opts.phone,
      role: 'visitor' as const,
      title: 'External Evaluator (Read-Only)',
      organizationId: org
        ? { _id: org._id.toString(), name: org.name, domain: org.domain }
        : resolvedOrgId,
      workingHoursPerDay: 8.5,
      isActive: true,
      isVisitor: true,
      contactType: opts.contactType,
      verifiedContact: opts.verifiedContact,
    };

    const accessToken = jwt.sign(
      {
        id: opts.visitorId,
        email: opts.email,
        phone: opts.phone,
        role: 'visitor',
        firstName: opts.firstName,
        lastName: opts.lastName,
        organizationId: resolvedOrgId,
        isVisitor: true,
      },
      ENV.JWT_SECRET,
      { expiresIn: '4h' }
    );

    const clientIp = AuthController.getClientIp(req);
    console.log(
      `[Visitor] Read-only session granted for ${opts.verifiedContact} (${opts.contactType}) from ${clientIp}`
    );

    return {
      token: accessToken,
      refreshToken: '',
      user: visitorUser,
      visitorAccess: {
        readOnly: true,
        expiresInSeconds: 14400,
        contactType: opts.contactType,
        verifiedContact: opts.verifiedContact,
      },
    };
  }

  static async verifyVisitorOtp(req: Request, res: Response): Promise<void> {
    try {
      const { otpToken, otp } = req.body;

      let decoded: any;
      try {
        decoded = jwt.verify(otpToken, ENV.JWT_SECRET);
      } catch {
        res.status(401).json({ success: false, message: 'Visitor OTP expired. Please request a new code.' });
        return;
      }

      if (decoded?.purpose !== 'visitor_otp' || !decoded?.challengeId || !decoded?.otpHash) {
        res.status(401).json({ success: false, message: 'Invalid visitor OTP session token.' });
        return;
      }

      if (memoryCache.get<boolean>(`visitor_otp_used:${decoded.challengeId}`)) {
        res.status(401).json({ success: false, message: 'This OTP has already been used. Request a new code.' });
        return;
      }

      const attempts = memoryCache.get<number>(`visitor_otp_attempts:${decoded.challengeId}`) || 0;
      if (attempts >= 5) {
        res.status(429).json({
          success: false,
          message: 'Too many invalid OTP attempts. Please request a new verification code.',
        });
        return;
      }

      const expectedHash = AuthController.hashOtp(decoded.challengeId, otp.trim());
      const storedBuf = Buffer.from(decoded.otpHash, 'hex');
      const givenBuf = Buffer.from(expectedHash, 'hex');
      const isMatch = storedBuf.length === givenBuf.length && crypto.timingSafeEqual(storedBuf, givenBuf);

      if (!isMatch) {
        const nextAttempts = attempts + 1;
        memoryCache.set(`visitor_otp_attempts:${decoded.challengeId}`, nextAttempts, 300);
        const remaining = Math.max(0, 5 - nextAttempts);
        res.status(401).json({
          success: false,
          message:
            remaining > 0
              ? `Invalid OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
              : 'Maximum OTP attempts exceeded. Please request a new verification code.',
        });
        return;
      }

      memoryCache.set(`visitor_otp_used:${decoded.challengeId}`, true, 300);

      const rawName = (decoded.name || '').trim();
      const nameParts = rawName && rawName !== 'Guest Evaluator' ? rawName.split(/\s+/) : ['Guest', 'Visitor'];
      const firstName = nameParts[0] || 'Guest';
      const lastName = nameParts.slice(1).join(' ') || 'Visitor';

      const payload = await AuthController.buildVisitorSessionPayload(req, {
        visitorId: decoded.challengeId,
        email: decoded.contactType === 'email' ? decoded.contact : '',
        phone: decoded.contactType === 'phone' ? decoded.contact : undefined,
        firstName,
        lastName,
        orgId: decoded.organizationId,
        contactType: decoded.contactType,
        verifiedContact: decoded.contact,
      });

      res.status(200).json({
        success: true,
        message: 'Visitor verified — showcase evaluation access granted',
        data: payload,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async reviewerDemoLogin(req: Request, res: Response): Promise<void> {
    try {
      const requestedRole = String(req.body?.role || 'visitor').toLowerCase().trim();
      const allowedDemoRoles = new Set(['visitor', 'admin', 'manager', 'lead', 'employee']);
      const targetRole = allowedDemoRoles.has(requestedRole) ? requestedRole : 'visitor';

      if (targetRole === 'visitor') {
        const payload = await AuthController.buildVisitorSessionPayload(req, {
          visitorId: '695000000000000000000001',
          email: 'reviewer@worksphere.demo',
          firstName: 'Community',
          lastName: 'Reviewer',
          contactType: 'reviewer_demo',
          verifiedContact: 'reviewer@worksphere.demo',
        });

        res.status(200).json({
          success: true,
          message: 'Instant reviewer demo session granted',
          data: payload,
        });
        return;
      }

      // Same-team connected evaluation personas (Bangalore Technology Centre team)
      // so reviewers can evaluate full assignment -> submission -> approval workflows end-to-end
      const preferredEmails: Record<string, string[]> = {
        admin: ['pranithasaripudi@gmail.com', 'admin@worksphere.io'],
        manager: ['monalisa.mahanta@worksphere.io', 'monalisa.deshmukh@worksphere.io', 'bhavya.reddy@worksphere.io', 'manager@worksphere.io'],
        lead: ['khushi.bhadana@worksphere.io', 'khushi.menon@worksphere.io', 'mohith.varma@worksphere.io', 'lead@worksphere.io'],
        employee: ['shraddha.bhardwaj@worksphere.io', 'shraddha.kulkarni@worksphere.io', 'mahitha.nair@worksphere.io', 'employee@worksphere.io'],
      };

      let targetUser: any = null;
      for (const candidateEmail of preferredEmails[targetRole] || []) {
        targetUser = await User.findOne({ email: candidateEmail, isActive: true })
          .populate('departmentId centreId organizationId');
        if (targetUser) break;
      }
      if (!targetUser) {
        targetUser = await User.findOne({ role: targetRole, isActive: true })
          .populate('departmentId centreId organizationId');
      }

      if (!targetUser) {
        res.status(404).json({
          success: false,
          message: `No active ${targetRole} demo profile found.`,
        });
        return;
      }

      const orgIdStr =
        targetUser.organizationId?._id?.toString() || targetUser.organizationId?.toString();

      const accessToken = jwt.sign(
        {
          id: targetUser._id.toString(),
          email: targetUser.email,
          role: targetUser.role,
          organizationId: orgIdStr,
          isDemoEvaluator: true,
        },
        ENV.JWT_SECRET,
        { expiresIn: '4h' }
      );

      const userJson = {
        ...targetUser.toJSON(),
        isDemoEvaluator: true,
      };

      console.log(
        `[ReviewerDemo] Passwordless ${targetUser.role} evaluation session granted (${targetUser.email})`
      );

      res.status(200).json({
        success: true,
        message: `Live ${targetUser.role} evaluator access granted`,
        data: {
          token: accessToken,
          refreshToken: '',
          user: userJson,
          evaluatorMode: true,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getRegisterOptions(_req: Request, res: Response): Promise<void> {
    try {
      const org = await Organization.findOne({}).lean();
      if (!org) {
        res.status(200).json({ success: true, data: { centres: [], departments: [] } });
        return;
      }

      const [centres, departments] = await Promise.all([
        Centre.find({ organizationId: org._id, isActive: true }).select('_id name location').lean(),
        Department.find({ organizationId: org._id, isActive: true }).select('_id name centreId').lean(),
      ]);

      res.status(200).json({
        success: true,
        data: { centres, departments },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async register(req: Request, res: Response): Promise<void> {
    try {
      const {
        firstName,
        lastName,
        email,
        password,
        role = 'employee',
        title,
        centreId,
        departmentId,
        workingHoursPerDay = 8.5,
      } = req.body;

      const normalizedEmail = email.toLowerCase().trim();
      const existing = await User.findOne({ email: normalizedEmail });
      if (existing) {
        res.status(409).json({
          success: false,
          message: 'An account with this email already exists. Please sign in instead.',
        });
        return;
      }

      const org = await Organization.findOne({});
      if (!org) {
        res.status(400).json({
          success: false,
          message: 'No active organization found. Seed the database first.',
        });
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

      const createdUser = await User.create({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: normalizedEmail,
        password,
        role,
        title: title?.trim() || DEFAULT_TITLES[role] || 'Team Member',
        organizationId: org._id,
        centreId: resolvedCentreId,
        departmentId: resolvedDeptId,
        workingHoursPerDay: Number(workingHoursPerDay) || 8.5,
        isActive: true,
      });

      await WorkingSchedule.create({
        organizationId: org._id,
        employeeId: createdUser._id,
        dailyHours: Number(workingHoursPerDay) || 8.5,
        workingDays: org.workingSchedule?.workDays || [1, 2, 3, 4, 5, 6],
        shiftName: 'Standard Day Shift',
      });

      memoryCache.flush();

      const populatedUser = await User.findById(createdUser._id)
        .select('+refreshTokens')
        .populate('departmentId centreId organizationId');

      const payload = await AuthController.issueSessionAndSecurityAlert(
        req,
        populatedUser || createdUser,
        true
      );

      res.status(201).json({
        success: true,
        message: 'Profile created successfully',
        data: payload,
      });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Failed to create profile' });
    }
  }

  static async getDemoUsers(req: Request, res: Response): Promise<void> {
    try {
      const demoUsers = [
        {
          role: 'admin',
          name: 'Pranitha Saripudi',
          email: 'pranithasaripudi@gmail.com',
          password: 'Pranitha9',
          title: 'System Administrator',
          department: 'Leadership',
          badge: 'Admin',
        },
        {
          role: 'manager',
          name: 'Monalisa Mahanta',
          email: 'monalisa.mahanta@worksphere.io',
          password: 'Manager@123',
          title: 'Engineering Director',
          department: 'Core Engineering',
          badge: 'Manager (Bangalore)',
        },
        {
          role: 'lead',
          name: 'Khushi Bhadana',
          email: 'khushi.bhadana@worksphere.io',
          password: 'Lead@123',
          title: 'Lead Software Architect',
          department: 'Core Engineering',
          badge: 'Team Lead',
        },
        {
          role: 'employee',
          name: 'Pranitha Saripudi',
          email: 'pranithasaripudii@gmail.com',
          password: 'Pranitha9',
          title: 'Fullstack Developer',
          department: 'Core Engineering',
          team: 'Fullstack Development Team',
          badge: 'Employee (Fullstack)',
        },
        {
          role: 'employee',
          name: 'Shraddha Bhardwaj',
          email: 'shraddha.bhardwaj@worksphere.io',
          password: 'Employee@123',
          title: 'Full Stack Developer',
          department: 'Core Engineering',
          team: 'Core API & Data Team',
          badge: 'Employee (Backend)',
        },
        {
          role: 'employee',
          name: 'Keerthana Iyer',
          email: 'keerthana.iyer@worksphere.io',
          password: 'Employee@123',
          title: 'UI/UX Designer',
          department: 'Product & Design',
          team: 'Product Design Systems',
          badge: 'Employee (Design/UI)',
        },
        {
          role: 'employee',
          name: 'Siddharth Rao',
          email: 'siddharth.rao@worksphere.io',
          password: 'Employee@123',
          title: 'AI Developer',
          department: 'AI & Machine Learning',
          team: 'AI & ML Engineering Team',
          badge: 'Employee (AI/ML)',
        },
        {
          role: 'employee',
          name: 'Karthik Subramanian',
          email: 'karthik.subramanian@worksphere.io',
          password: 'Employee@123',
          title: 'Data Analyst',
          department: 'Data Analytics & BI',
          team: 'Data Analytics & BI Team',
          badge: 'Employee (Analytics)',
        },
        {
          role: 'employee',
          name: 'Sai Charan Reddy',
          email: 'sai.reddy@worksphere.io',
          password: 'Employee@123',
          title: 'AI Developer',
          department: 'AI & Machine Learning',
          team: 'AI & ML Engineering Team',
          badge: 'Employee (AI)',
        },
      ];

      res.status(200).json({ success: true, count: demoUsers.length, data: demoUsers });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async refresh(req: Request, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;
      if (!refreshToken) {
        res.status(400).json({ success: false, message: 'Refresh token required' });
        return;
      }

      const decoded = jwt.verify(refreshToken, ENV.JWT_REFRESH_SECRET) as any;
      const user = await User.findById(decoded.id).select('+refreshTokens');

      if (!user || !user.isActive || !user.refreshTokens?.includes(refreshToken)) {
        res.status(401).json({ success: false, message: 'Invalid or revoked refresh token' });
        return;
      }

      const newAccessToken = jwt.sign(
        {
          id: user._id.toString(),
          email: user.email,
          role: user.role,
          organizationId: user.organizationId.toString(),
        },
        ENV.JWT_SECRET,
        { expiresIn: ENV.JWT_EXPIRES_IN as any }
      );

      res.status(200).json({
        success: true,
        data: {
          token: newAccessToken,
        },
      });
    } catch (err) {
      res.status(401).json({ success: false, message: 'Expired or invalid refresh token' });
    }
  }

  static async logout(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;
      if (req.user && refreshToken && !req.user.isVisitor && req.user.role !== 'visitor') {
        await User.findByIdAndUpdate(req.user._id, {
          $pull: { refreshTokens: refreshToken },
        });
      }
      res.status(200).json({ success: true, message: 'Logged out successfully' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getMe(req: AuthRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }
      if (req.user.role === 'visitor' || req.user.isVisitor) {
        const org = await Organization.findById(req.user.organizationId).lean().catch(() => null);
        res.status(200).json({
          success: true,
          data: {
            _id: req.user._id,
            firstName: req.user.firstName,
            lastName: req.user.lastName,
            email: req.user.email,
            phone: req.user.phone,
            role: 'visitor',
            title: 'External Evaluator (Read-Only)',
            organizationId: org
              ? { _id: org._id.toString(), name: org.name, domain: org.domain }
              : req.user.organizationId,
            workingHoursPerDay: 8.5,
            isActive: true,
            isVisitor: true,
          },
        });
        return;
      }
      const cacheKey = `auth_me:${req.user._id}`;
      const cachedMe = memoryCache.get(cacheKey);
      if (cachedMe) {
        res.status(200).json(cachedMe);
        return;
      }
      const user = await User.findById(req.user._id)
        .populate('departmentId centreId organizationId')
        .lean();

      const payload = {
        success: true,
        data: user ? { ...user, isDemoEvaluator: Boolean(req.user.isDemoEvaluator) } : user,
      };
      if (!req.user.isDemoEvaluator) {
        memoryCache.set(cacheKey, payload, 25);
      }
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async changePassword(req: AuthRequest, res: Response): Promise<void> {
    try {
      if (!req.user || req.user.isVisitor || req.user.role === 'visitor') {
        res.status(403).json({
          success: false,
          message: 'Password management is not available for visitor sessions.',
        });
        return;
      }

      if (req.user.isDemoEvaluator) {
        res.status(403).json({
          success: false,
          message:
            'Password changes are locked in Live Evaluator Demo mode so demo accounts remain accessible to all reviewers.',
        });
        return;
      }

      const { currentPassword, newPassword } = req.body;

      const user = await User.findById(req.user._id)
        .select('+password +refreshTokens')
        .populate('departmentId centreId organizationId');

      if (!user || !user.isActive) {
        res.status(404).json({ success: false, message: 'User account not found or inactive.' });
        return;
      }

      const isCurrentValid = await user.comparePassword(currentPassword);
      if (!isCurrentValid) {
        res.status(401).json({
          success: false,
          message: 'Current or temporary password is incorrect.',
        });
        return;
      }

      const isSameAsExisting = await user.comparePassword(newPassword);
      if (isSameAsExisting) {
        res.status(400).json({
          success: false,
          message: 'New password must be different from your current temporary password.',
        });
        return;
      }

      user.password = newPassword;
      user.mustChangePassword = false;
      user.passwordChangedAt = new Date();
      await user.save();

      memoryCache.del(`dash_stats:${user.role}:${user._id}`);
      memoryCache.del(`auth_user:${user._id}`);
      memoryCache.del(`auth_me:${user._id}`);

      NotificationService.createNotification({
        recipientId: user._id.toString(),
        type: 'system',
        title: 'Security Notice: Password Updated',
        message: 'Your account password was changed to a verified strong password.',
        entityId: user._id.toString(),
        entityType: 'user',
      }).catch((err) => console.warn('[Auth] Password notification error:', err.message));

      res.status(200).json({
        success: true,
        message: 'Password updated successfully.',
        data: {
          user: user.toJSON(),
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async forgotPassword(req: Request, res: Response): Promise<void> {
    try {
      const cleanEmail = String(req.body.email || '').trim().toLowerCase();
      const genericMessage = `If an account exists for ${cleanEmail}, a password reset link has been sent.`;

      const user = await User.findOne({ email: cleanEmail, isActive: true }).select(
        '+passwordResetTokenHash +passwordResetExpiresAt'
      );

      if (!user) {
        res.status(200).json({
          success: true,
          message: genericMessage,
        });
        return;
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresMinutes = 15;

      user.passwordResetTokenHash = tokenHash;
      user.passwordResetExpiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000);
      await user.save();

      const requestOrigin =
        typeof req.headers.origin === 'string' && req.headers.origin.startsWith('http')
          ? req.headers.origin
          : ENV.CORS_ORIGIN;
      const resetUrl = `${requestOrigin.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(rawToken)}`;

      const emailResult = await EmailService.sendPasswordResetEmail({
        to: user.email,
        recipientName: `${user.firstName} ${user.lastName}`.trim(),
        resetUrl,
        clientIp: AuthController.getClientIp(req),
        expiresMinutes,
      });

      if (!emailResult.success) {
        res.status(502).json({
          success: false,
          message: `Failed to send password reset email: ${emailResult.error || 'SMTP delivery failed'}`,
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: genericMessage,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async resetPassword(req: Request, res: Response): Promise<void> {
    try {
      const rawToken = String(req.body.token || '').trim();
      const newPassword = String(req.body.newPassword || '');

      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const user = await User.findOne({
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { $gt: new Date() },
        isActive: true,
      }).select('+password +refreshTokens +passwordResetTokenHash +passwordResetExpiresAt');

      if (!user) {
        res.status(400).json({
          success: false,
          message: 'Password reset link is invalid or has expired. Please request a new one.',
        });
        return;
      }

      const isSameAsExisting = await user.comparePassword(newPassword);
      if (isSameAsExisting) {
        res.status(400).json({
          success: false,
          message: 'New password must be different from your previous password.',
        });
        return;
      }

      user.password = newPassword;
      user.mustChangePassword = false;
      user.passwordChangedAt = new Date();
      user.passwordResetTokenHash = undefined;
      user.passwordResetExpiresAt = undefined;
      user.refreshTokens = [];
      await user.save();

      memoryCache.del(`dash_stats:${user.role}:${user._id}`);
      memoryCache.del(`auth_user:${user._id}`);
      memoryCache.del(`auth_me:${user._id}`);

      NotificationService.createNotification({
        recipientId: user._id.toString(),
        type: 'system',
        title: 'Security Notice: Password Reset Completed',
        message: 'Your WorkSphere password was reset via email verification.',
        entityId: user._id.toString(),
        entityType: 'user',
      }).catch((err) => console.warn('[Auth] Reset password notification error:', err.message));

      res.status(200).json({
        success: true,
        message: 'Your password has been reset successfully. You can now sign in.',
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * Report whether Google OAuth 2.0 is configured on the server
   */
  static async getGoogleAuthStatus(_req: Request, res: Response): Promise<void> {
    const configured = Boolean(ENV.GOOGLE_CLIENT_ID && ENV.GOOGLE_CLIENT_SECRET);
    res.status(200).json({
      success: true,
      data: {
        configured,
        requiredEnv: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_CALLBACK_URL'],
      },
    });
  }

  /**
   * Initiate real Google OAuth 2.0 Authorization Code flow (returns 501 when unconfigured)
   */
  static async startGoogleAuth(req: Request, res: Response): Promise<void> {
    if (!ENV.GOOGLE_CLIENT_ID || !ENV.GOOGLE_CLIENT_SECRET) {
      res.status(501).json({
        success: false,
        message:
          'Google OAuth is not configured on the backend. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.',
      });
      return;
    }

    const origin =
      typeof req.query.redirectOrigin === 'string' && req.query.redirectOrigin.startsWith('http')
        ? req.query.redirectOrigin
        : ENV.CORS_ORIGIN;
    const mode = req.query.mode === 'visitor' ? 'visitor' : 'team';

    const stateToken = jwt.sign(
      { purpose: 'google_oauth_state', redirectOrigin: origin, mode },
      ENV.JWT_SECRET,
      { expiresIn: '5m' }
    );

    const params = new URLSearchParams({
      client_id: ENV.GOOGLE_CLIENT_ID,
      redirect_uri: ENV.GOOGLE_CALLBACK_URL,
      response_type: 'code',
      scope: 'openid email profile',
      state: stateToken,
      prompt: 'select_account',
    });

    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  }

  /**
   * Handle Google OAuth 2.0 Callback, match existing WorkSphere user, and issue short-lived exchange token
   */
  static async handleGoogleCallback(req: Request, res: Response): Promise<void> {
    const fallbackLoginUrl = `${ENV.CORS_ORIGIN}/login`;
    try {
      if (!ENV.GOOGLE_CLIENT_ID || !ENV.GOOGLE_CLIENT_SECRET) {
        res.redirect(`${fallbackLoginUrl}?oauthError=google_not_configured`);
        return;
      }

      const code = req.query.code as string | undefined;
      const state = req.query.state as string | undefined;
      if (!code || !state) {
        res.redirect(`${fallbackLoginUrl}?oauthError=missing_oauth_code`);
        return;
      }

      const decodedState = jwt.verify(state, ENV.JWT_SECRET) as any;
      if (decodedState?.purpose !== 'google_oauth_state') {
        res.redirect(`${fallbackLoginUrl}?oauthError=invalid_oauth_state`);
        return;
      }
      const loginUrl = `${decodedState.redirectOrigin || ENV.CORS_ORIGIN}/login`;

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: ENV.GOOGLE_CLIENT_ID,
          client_secret: ENV.GOOGLE_CLIENT_SECRET,
          redirect_uri: ENV.GOOGLE_CALLBACK_URL,
          grant_type: 'authorization_code',
        }).toString(),
      });

      const tokenJson = (await tokenRes.json()) as any;
      if (!tokenRes.ok || !tokenJson.access_token) {
        res.redirect(`${loginUrl}?oauthError=token_exchange_failed`);
        return;
      }

      const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      const profile = (await userInfoRes.json()) as any;
      if (!userInfoRes.ok || !profile?.email || !profile?.email_verified) {
        res.redirect(`${loginUrl}?oauthError=unverified_google_email`);
        return;
      }

      const verifiedEmail = String(profile.email).toLowerCase();

      if (decodedState.mode === 'visitor') {
        const displayParts = String(profile.name || '').trim().split(/\s+/).filter(Boolean);
        const firstName = String(profile.given_name || displayParts[0] || 'Guest').trim();
        const lastName = String(profile.family_name || displayParts.slice(1).join(' ') || 'Visitor').trim();

        const exchangeToken = jwt.sign(
          {
            purpose: 'google_visitor_exchange',
            email: verifiedEmail,
            firstName,
            lastName,
          },
          ENV.JWT_SECRET,
          { expiresIn: '60s' }
        );

        res.redirect(`${loginUrl}?googleSession=${encodeURIComponent(exchangeToken)}`);
        return;
      }

      const user = await User.findOne({ email: verifiedEmail, isActive: true });
      if (!user) {
        res.redirect(`${loginUrl}?oauthError=account_not_provisioned`);
        return;
      }

      const exchangeToken = jwt.sign(
        { id: user._id.toString(), purpose: 'google_session_exchange' },
        ENV.JWT_SECRET,
        { expiresIn: '60s' }
      );

      res.redirect(`${loginUrl}?googleSession=${encodeURIComponent(exchangeToken)}`);
    } catch (err: any) {
      console.error('[Auth] Google OAuth callback error:', err.message);
      res.redirect(`${fallbackLoginUrl}?oauthError=oauth_failed`);
    }
  }

  /**
   * Exchange ephemeral Google OAuth session token for real WorkSphere JWT & user profile
   */
  static async exchangeGoogleSession(req: Request, res: Response): Promise<void> {
    try {
      const { googleSession } = req.body;
      if (!googleSession || typeof googleSession !== 'string') {
        res.status(400).json({ success: false, message: 'Google session token is required.' });
        return;
      }

      const decoded = jwt.verify(googleSession, ENV.JWT_SECRET) as any;

      if (decoded?.purpose === 'google_visitor_exchange' && decoded?.email) {
        const payload = await AuthController.buildVisitorSessionPayload(req, {
          visitorId: crypto.createHash('sha1').update(String(decoded.email)).digest('hex').slice(0, 24),
          email: String(decoded.email).toLowerCase(),
          firstName: decoded.firstName || 'Guest',
          lastName: decoded.lastName || 'Visitor',
          contactType: 'google',
          verifiedContact: String(decoded.email).toLowerCase(),
        });

        res.status(200).json({
          success: true,
          message: 'Visitor verified via Google — read-only showcase access granted',
          data: payload,
        });
        return;
      }

      if (decoded?.purpose !== 'google_session_exchange' || !decoded?.id) {
        res.status(401).json({ success: false, message: 'Invalid or expired Google session token.' });
        return;
      }

      const user = await User.findById(decoded.id)
        .select('+refreshTokens')
        .populate('departmentId centreId organizationId');

      if (!user || !user.isActive) {
        res.status(403).json({ success: false, message: 'Account not found or deactivated.' });
        return;
      }

      const payload = await AuthController.issueSessionAndSecurityAlert(req, user, false);
      res.status(200).json({
        success: true,
        message: 'Google authentication successful',
        data: payload,
      });
    } catch (err: any) {
      res.status(401).json({ success: false, message: 'Google session expired. Please sign in again.' });
    }
  }
}

