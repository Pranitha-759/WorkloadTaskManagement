import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware.js';
import { ActivityLog } from '../models/ActivityLog.js';
import mongoose from 'mongoose';

export const logActivity = (action: string, module: string) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    // Run after response finishes to not block client
    res.on('finish', async () => {
      if (res.statusCode < 400 && req.user) {
        try {
          await ActivityLog.create({
            userId: new mongoose.Types.ObjectId(req.user._id),
            organizationId: new mongoose.Types.ObjectId(req.user.organizationId),
            action,
            module,
            details: {
              method: req.method,
              url: req.originalUrl,
              body: req.method !== 'GET' ? req.body : undefined,
            },
            ipAddress: req.ip || req.socket.remoteAddress,
            userAgent: req.headers['user-agent'],
          });
        } catch (err) {
          console.error('[AuditLog] Error writing audit log:', err);
        }
      }
    });

    next();
  };
};

