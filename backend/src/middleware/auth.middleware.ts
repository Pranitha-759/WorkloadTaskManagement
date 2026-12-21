import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env.js';
import { User, IUser, UserRole } from '../models/User.js';
import { memoryCache } from '../utils/cache.js';

export interface AuthUser {
  _id: string;
  email: string;
  phone?: string;
  role: UserRole;
  organizationId: string;
  centreId?: string;
  departmentId?: string;
  firstName: string;
  lastName: string;
  isVisitor?: boolean;
  isDemoEvaluator?: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    let token: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.query && typeof req.query.token === 'string') {
      token = req.query.token;
    }

    if (!token) {
      res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
      return;
    }

    const decoded = jwt.verify(token, ENV.JWT_SECRET) as any;

    if (decoded.isVisitor && decoded.role === 'visitor') {
      req.user = {
        _id: decoded.id,
        email: decoded.email || '',
        phone: decoded.phone,
        role: 'visitor',
        organizationId: decoded.organizationId,
        firstName: decoded.firstName || 'External',
        lastName: decoded.lastName || 'Visitor',
        isVisitor: true,
      };
      next();
      return;
    }

    const authCacheKey = `auth_user:${decoded.id}`;
    const cachedAuth = memoryCache.get<AuthUser>(authCacheKey);
    if (cachedAuth) {
      req.user = { ...cachedAuth, isDemoEvaluator: Boolean(decoded.isDemoEvaluator) };
      next();
      return;
    }

    const user = await User.findById(decoded.id)
      .select('email role organizationId centreId departmentId firstName lastName isActive')
      .lean();
    if (!user || !user.isActive) {
      res.status(401).json({ success: false, message: 'User not found or account is deactivated.' });
      return;
    }

    const authUser: AuthUser = {
      _id: user._id.toString(),
      email: user.email,
      role: user.role,
      organizationId: user.organizationId.toString(),
      centreId: user.centreId?.toString(),
      departmentId: user.departmentId?.toString(),
      firstName: user.firstName,
      lastName: user.lastName,
    };
    memoryCache.set(authCacheKey, authUser, 30);
    req.user = { ...authUser, isDemoEvaluator: Boolean(decoded.isDemoEvaluator) };

    next();
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      res.status(401).json({ success: false, message: 'Token has expired. Please refresh your session.' });
      return;
    }
    res.status(401).json({ success: false, message: 'Invalid authentication token.' });
  }
};

