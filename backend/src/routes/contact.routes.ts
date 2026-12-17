import { Router, Request, Response } from 'express';
import { validateRequest } from '../middleware/validator.middleware.js';
import { contactSchema } from '../validators/schemas.js';
import { EmailService } from '../services/email.service.js';
import { NotificationService } from '../services/notification.service.js';
import { User } from '../models/User.js';

const router = Router();

router.post('/', validateRequest({ body: contactSchema }), async (req: Request, res: Response) => {
  try {
    const { name, email, message } = req.body;
    const adminEmail = (process.env.SMTP_SENDER_EMAIL || 'pranithasaripudi@gmail.com').trim();

    // 1. Send email directly to Admin inbox
    const emailResult = await EmailService.sendContactInquiryEmail({
      senderName: name.trim(),
      senderEmail: email.trim(),
      message: message.trim(),
      adminEmail,
    });

    // 2. Also create in-app notification for all active Admin accounts so it appears in their portal bell
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id email').lean();
    await Promise.all(
      admins.map((admin) =>
        NotificationService.createNotification({
          recipientId: admin._id.toString(),
          type: 'system',
          title: `New Contact Inquiry from ${name.trim()}`,
          message: `From ${email.trim()}: "${message.trim().slice(0, 180)}${message.trim().length > 180 ? '...' : ''}"`,
          entityId: admin._id.toString(),
          entityType: 'user',
          metadata: {
            event: 'contact_inquiry',
            senderName: name.trim(),
            senderEmail: email.trim(),
          },
        }).catch(() => null)
      )
    );

    if (!emailResult.success) {
      res.status(502).json({
        success: false,
        message: `Your inquiry was logged in the Admin Portal notifications, but SMTP email delivery failed: ${emailResult.error || 'Unknown SMTP error'}`,
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: `Your message has been sent to ${emailResult.recipient} and recorded in the Admin Portal.`,
      data: {
        recipient: emailResult.recipient,
        messageId: emailResult.messageId,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to deliver message' });
  }
});

export default router;
