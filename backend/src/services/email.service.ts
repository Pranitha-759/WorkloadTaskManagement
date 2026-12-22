import nodemailer, { Transporter } from 'nodemailer';
import dotenv from 'dotenv';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
dotenv.config();

const DEFAULT_PUBLIC_APP_URL = 'https://workload-task-management.vercel.app';

export function resolvePublicAppUrl(preferredOrigin?: string): string {
  const candidates = [
    preferredOrigin,
    process.env.FRONTEND_URL,
    process.env.APP_URL,
    process.env.CORS_ORIGIN,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const parts = String(raw)
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    const nonLocal = parts.find(
      (u) =>
        u.startsWith('http') &&
        !u.includes('localhost') &&
        !u.includes('127.0.0.1')
    );
    if (nonLocal) return nonLocal;
  }
  return DEFAULT_PUBLIC_APP_URL;
}

export interface TaskAssignmentEmailData {
  to: string;
  recipientName: string;
  assignedByName?: string;
  assignedByEmail?: string;
  taskTitle: string;
  taskKey: string;
  description?: string;
  priority?: string;
  projectName?: string;
  estimatedHours?: number;
  startDate?: Date | string;
  dueDate?: Date | string;
  requiredSkills?: string[];
  taskUrl?: string;
}

export class EmailService {
  private static transporter: Transporter | null = null;

  private static getTransporter(): Transporter {
    if (!this.transporter) {
      const host = process.env.SMTP_HOST || 'smtp.gmail.com';
      const port = Number(process.env.SMTP_PORT) || 587;
      const user = (process.env.SMTP_USER || '').trim();
      const rawPass = process.env.SMTP_PASS || '';
      const pass = rawPass.replace(/[\s"']/g, '').trim();
      const isSecure = port === 465;

      this.transporter = nodemailer.createTransport({
        service: host.includes('gmail') ? 'gmail' : undefined,
        host: host.includes('gmail') ? undefined : host,
        port,
        secure: isSecure,
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 8000,
        auth: user && pass && user !== 'mock_user' ? { user, pass } : undefined,
        tls: {
          rejectUnauthorized: false,
        },
      });
    }
    return this.transporter;
  }

  /**
   * Shared mail dispatcher: uses HTTPS EMAIL_WEBHOOK_URL (Google Apps Script / relay) when set
   * so cloud hosts that block outbound SMTP (e.g. Render free tier) deliver real emails over HTTPS,
   * otherwise uses Nodemailer SMTP.
   */
  private static async dispatchMail(mail: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
  }): Promise<{ messageId: string }> {
    const webhookUrl = (process.env.EMAIL_WEBHOOK_URL || '').trim();
    if (webhookUrl) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          redirect: 'follow',
          signal: controller.signal,
          body: JSON.stringify({
            secret: (process.env.EMAIL_WEBHOOK_SECRET || '').trim(),
            to: mail.to,
            subject: mail.subject,
            html: mail.html,
            text: mail.text || '',
            replyTo: mail.replyTo || '',
            fromName: 'WorkSphere Operations',
          }),
        });
        const bodyText = await res.text();
        let parsed: any = null;
        try {
          parsed = JSON.parse(bodyText);
        } catch {
          // Non-JSON response typically means Apps Script access is not set to "Anyone"
        }
        if (!res.ok || !parsed || parsed.ok === false) {
          throw new Error(
            parsed?.error ||
              `Apps Script webhook failed (${res.status}) — verify Web App access is set to "Anyone"`
          );
        }
        return { messageId: parsed.messageId || `webhook-${Date.now()}` };
      } finally {
        clearTimeout(timeoutId);
      }
    }

    const transporter = this.getTransporter();
    const info = await transporter.sendMail(mail);
    return { messageId: info.messageId || `smtp-${Date.now()}` };
  }

  /**
   * Send Task Assignment Email with deadline, assigner, and task details
   */
  static async sendTaskAssignmentEmail(data: TaskAssignmentEmailData): Promise<{ success: boolean; messageId?: string; simulated?: boolean }> {
    const defaultSender = 'Pranitha Saripudi <pranithasaripudi@gmail.com>';
    const sender = process.env.SMTP_FROM || defaultSender;
    const assignerName = data.assignedByName || 'Pranitha Saripudi (Administrator)';
    const assignerEmail = data.assignedByEmail || 'pranithasaripudi@gmail.com';

    // Format dates
    const formatDeadline = (date?: Date | string) => {
      if (!date) return 'Not specified';
      const d = new Date(date);
      return isNaN(d.getTime())
        ? String(date)
        : d.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
    };

    const formattedDueDate = formatDeadline(data.dueDate);
    const formattedStartDate = formatDeadline(data.startDate);
    const taskLink = data.taskUrl || `${resolvePublicAppUrl()}/dashboard/tasks`;
    const priorityColor =
      data.priority === 'critical'
        ? '#ef4444'
        : data.priority === 'high'
        ? '#f97316'
        : data.priority === 'medium'
        ? '#3b82f6'
        : '#10b981';

    const priorityBadge = (data.priority || 'medium').toUpperCase();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>New Task Assignment: ${data.taskTitle}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
    .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
    .header { background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); padding: 28px; color: #ffffff; text-align: left; }
    .header h1 { margin: 0 0 6px 0; font-size: 20px; font-weight: 700; letter-spacing: -0.5px; }
    .header p { margin: 0; font-size: 13px; color: #94a3b8; }
    .body { padding: 28px; }
    .greeting { font-size: 15px; margin-bottom: 16px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #ffffff; background: ${priorityColor}; }
    .task-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; margin: 20px 0; }
    .task-title { font-size: 17px; font-weight: 700; color: #0f172a; margin: 0 0 8px 0; }
    .task-meta { display: table; width: 100%; border-collapse: collapse; margin-top: 14px; }
    .task-meta-row { display: table-row; }
    .task-meta-label { display: table-cell; padding: 6px 0; font-size: 13px; color: #64748b; font-weight: 500; width: 140px; }
    .task-meta-val { display: table-cell; padding: 6px 0; font-size: 13px; color: #0f172a; font-weight: 600; }
    .deadline-highlight { color: #dc2626 !important; font-weight: 700 !important; }
    .section-title { font-size: 14px; font-weight: 700; color: #334155; margin: 20px 0 8px 0; text-transform: uppercase; letter-spacing: 0.5px; }
    .description-box { background: #ffffff; border: 1px solid #e2e8f0; border-left: 4px solid #3b82f6; border-radius: 4px; padding: 14px; font-size: 13px; line-height: 1.6; color: #334155; }
    .cta-container { text-align: center; margin: 32px 0 16px 0; }
    .cta-button { display: inline-block; background-color: #2563eb; color: #ffffff !important; padding: 12px 32px; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 8px; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); }
    .footer { background: #f8fafc; padding: 20px 28px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center; line-height: 1.5; }
    .footer strong { color: #0f172a; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>WorkSphere Workload & Task Dispatch</h1>
      <p>Intelligent Workforce Capacity Management</p>
    </div>
    <div class="body">
      <div class="greeting">
        Hello <strong>${data.recipientName}</strong>,
      </div>
      <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.5; color: #475569;">
        You have been assigned a new task by <strong>${assignerName}</strong> (<a href="mailto:${assignerEmail}" style="color: #2563eb; text-decoration: none;">${assignerEmail}</a>).
      </p>

      <div class="task-box">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <span style="font-size: 12px; font-weight: 600; color: #64748b;">${data.taskKey}</span>
          <span class="badge">${priorityBadge} PRIORITY</span>
        </div>
        <div class="task-title">${data.taskTitle}</div>

        <div class="task-meta">
          <div class="task-meta-row">
            <div class="task-meta-label">Project:</div>
            <div class="task-meta-val">${data.projectName || 'General Enterprise Project'}</div>
          </div>
          <div class="task-meta-row">
            <div class="task-meta-label">Assigned By:</div>
            <div class="task-meta-val">${assignerName} (${assignerEmail})</div>
          </div>
          <div class="task-meta-row">
            <div class="task-meta-label">Start Date:</div>
            <div class="task-meta-val">${formattedStartDate}</div>
          </div>
          <div class="task-meta-row">
            <div class="task-meta-label">Deadline (Due Date):</div>
            <div class="task-meta-val deadline-highlight">${formattedDueDate} ⚠️</div>
          </div>
          <div class="task-meta-row">
            <div class="task-meta-label">Estimated Effort:</div>
            <div class="task-meta-val">${data.estimatedHours || 8} Hours</div>
          </div>
        </div>
      </div>

      ${
        data.description
          ? `
      <div class="section-title">What To Do / Requirements:</div>
      <div class="description-box">
        ${data.description.replace(/\n/g, '<br/>')}
      </div>
      `
          : ''
      }

      ${
        data.requiredSkills && data.requiredSkills.length > 0
          ? `
      <div class="section-title">Target Skills:</div>
      <div style="margin-top: 6px;">
        ${data.requiredSkills
          .map(
            (s) =>
              `<span style="display: inline-block; background: #e0f2fe; color: #0369a1; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; margin: 0 4px 4px 0;">${s}</span>`
          )
          .join('')}
      </div>
      `
          : ''
      }

      <div class="cta-container">
        <a href="${taskLink}" class="cta-button" target="_blank">Open Task in WorkSphere</a>
      </div>
    </div>

    <div class="footer">
      Sent from <strong>${sender}</strong> via WorkSphere.<br/>
      For questions regarding requirements or deadlines, please contact <strong>${assignerEmail}</strong>.
    </div>
  </div>
</body>
</html>
    `;

    const text = `
Hello ${data.recipientName},

You have been assigned task "${data.taskTitle}" (${data.taskKey}) by ${assignerName} (${assignerEmail}).

TASK DETAILS:
- Key: ${data.taskKey}
- Title: ${data.taskTitle}
- Project: ${data.projectName || 'General Project'}
- Priority: ${priorityBadge}
- Estimated Effort: ${data.estimatedHours || 8} Hours
- Start Date: ${formattedStartDate}
- DEADLINE (Due Date): ${formattedDueDate}

WHAT TO DO:
${data.description || 'No additional description provided.'}

Direct Task Link:
${taskLink}

Sender: ${sender}
    `.trim();

    console.log(`\n======================================================`);
    console.log(`[Email Notification Dispatch]`);
    console.log(`FROM:    ${sender}`);
    console.log(`TO:      ${data.to} (${data.recipientName})`);
    console.log(`RE:      New Task Assignment: ${data.taskTitle} (${data.taskKey})`);
    console.log(`ASSIGN:  ${assignerName} <${assignerEmail}>`);
    console.log(`DUE:     ${formattedDueDate}`);
    console.log(`EFFORT:  ${data.estimatedHours || 8} Hours`);
    console.log(`======================================================\n`);

    try {
      const info = await this.dispatchMail({
        from: sender,
        to: data.to,
        subject: `[WorkSphere] Task Assigned: ${data.taskTitle} (${data.taskKey}) - Due: ${formattedDueDate}`,
        text,
        html,
      });

      console.log(`[EmailService] Notification successfully sent to ${data.to}. MessageId: ${info.messageId}`);
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      console.warn(`[EmailService] SMTP delivery logged (simulated or offline): ${err.message}`);
      return { success: true, messageId: `simulated-${Date.now()}`, simulated: true };
    }
  }

  /**
   * Helper to look up assignee, assigner and project, then dispatch task assignment email
   */
  static async notifyTaskAssignment(
    task: any,
    assigneeId: string,
    assignerId?: string,
    requestOrigin?: string
  ): Promise<void> {
    try {
      const [assignee, assigner, project] = await Promise.all([
        User.findById(assigneeId).select('firstName lastName email').lean(),
        assignerId ? User.findById(assignerId).select('firstName lastName email role').lean() : null,
        task.project ? Project.findById(task.project).select('title key').lean() : null,
      ]);

      if (!assignee || !assignee.email) return;

      const assignerName = assigner
        ? `${assigner.firstName} ${assigner.lastName} (${assigner.role === 'admin' ? 'Administrator' : 'Manager'})`
        : 'Pranitha Saripudi (Administrator)';
      const assignerEmail = assigner?.email || 'pranithasaripudi@gmail.com';
      const appUrl = resolvePublicAppUrl(requestOrigin);
      const targetTaskUrl = task?._id
        ? `${appUrl}/dashboard/tasks/${task._id}`
        : `${appUrl}/dashboard/tasks`;

      await this.sendTaskAssignmentEmail({
        to: assignee.email,
        recipientName: `${assignee.firstName} ${assignee.lastName}`.trim(),
        assignedByName: assignerName,
        assignedByEmail: assignerEmail,
        taskTitle: task.title,
        taskKey: task.key,
        description: task.description,
        priority: task.priority,
        projectName: project?.title || 'General Enterprise Project',
        estimatedHours: task.estimatedHours || 8,
        startDate: task.startDate,
        dueDate: task.dueDate,
        taskUrl: targetTaskUrl,
      });
    } catch (err: any) {
      console.error('[EmailService.notifyTaskAssignment] Error sending email notification:', err.message);
    }
  }

  /**
   * Send Login Security Alert Email
   */
  static async sendLoginSecurityAlertEmail(data: {
    to: string;
    recipientName: string;
    clientIp: string;
    userAgent: string;
    timestamp: Date;
  }): Promise<{ success: boolean; messageId?: string; simulated?: boolean }> {
    const defaultSender = 'Pranitha Saripudi <pranithasaripudi@gmail.com>';
    const sender = process.env.SMTP_FROM || defaultSender;

    const formattedTime = data.timestamp.toLocaleString('en-US', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'full',
      timeStyle: 'medium',
    });

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
          .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; }
          .header { background: #0f172a; padding: 24px; text-align: center; color: #ffffff; }
          .badge { display: inline-block; background: #3b82f6; color: #ffffff; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.05em; }
          .content { padding: 32px 24px; line-height: 1.6; }
          .alert-box { background: #eff6ff; border-left: 4px solid #3b82f6; padding: 16px; border-radius: 8px; margin: 20px 0; font-size: 13px; }
          .details-table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
          .details-table td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; }
          .details-table td.label { font-weight: 600; color: #64748b; width: 35%; }
          .footer { background: #f8fafc; padding: 16px 24px; font-size: 11px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <span class="badge">Security Notification</span>
            <h2 style="margin: 12px 0 0; font-size: 20px;">New Sign-In Detected</h2>
          </div>
          <div class="content">
            <p>Hello <strong>${data.recipientName}</strong>,</p>
            <p>We detected a new sign-in to your <strong>WorkSphere Enterprise Portal</strong> account. Details of this session are below:</p>
            
            <div class="alert-box">
              <table class="details-table" style="margin: 0;">
                <tr>
                  <td class="label">Date & Time</td>
                  <td><strong>${formattedTime}</strong></td>
                </tr>
                <tr>
                  <td class="label">IP Address</td>
                  <td><code>${data.clientIp}</code></td>
                </tr>
                <tr>
                  <td class="label">Client / Device</td>
                  <td>${data.userAgent}</td>
                </tr>
              </table>
            </div>

            <p style="font-size: 13px; color: #64748b;">If this was you, you can safely disregard this alert. If you did not sign in or suspect unauthorized access, please contact your administrator or change your password immediately.</p>
          </div>
          <div class="footer">
            WorkSphere Enterprise Workforce & Task Management &bull; Automated Security Service
          </div>
        </div>
      </body>
      </html>
    `;

    try {
      const info = await this.dispatchMail({
        from: sender,
        to: data.to,
        subject: `[Security Alert] New Sign-In to WorkSphere Portal (${data.clientIp})`,
        html: htmlContent,
      });
      console.log(`[EmailService] Login security alert email sent to ${data.to}. MessageId: ${info.messageId}`);
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      console.warn(`[EmailService] SMTP delivery logged (simulated or offline): ${err.message}`);
      return { success: true, messageId: `simulated-security-${Date.now()}`, simulated: true };
    }
  }

  /**
   * Send 6-Digit Login Verification OTP Email
   */
  static async sendLoginOtpEmail(data: {
    to: string;
    recipientName: string;
    otp: string;
    clientIp: string;
    expiresMinutes?: number;
    subjectOverride?: string;
    customHeaderNote?: string;
  }): Promise<{ success: boolean; messageId?: string; deliveredTo?: string; error?: string }> {
    const adminFallback = (process.env.SMTP_SENDER_EMAIL || 'pranithasaripudi@gmail.com').trim();
    const sender = process.env.SMTP_FROM || `WorkSphere Portal <${adminFallback}>`;
    const expiry = data.expiresMinutes || 5;
    const isDemoDomain = data.to.toLowerCase().endsWith('@worksphere.io');
    const deliveryTarget = isDemoDomain ? adminFallback : data.to;
    const subjectLine =
      data.subjectOverride ||
      (isDemoDomain
        ? `${data.otp} is your WorkSphere OTP (${data.recipientName} / ${data.to})`
        : `${data.otp} is your WorkSphere verification code`);

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a; }
          .container { max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 10px; border: 1px solid #e2e8f0; overflow: hidden; }
          .header { background: #0f172a; padding: 22px 24px; color: #ffffff; }
          .header h2 { margin: 0; font-size: 18px; font-weight: 600; }
          .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; }
          .content { padding: 28px 24px; line-height: 1.6; font-size: 14px; color: #334155; }
          .otp-box { margin: 24px 0; padding: 18px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; text-align: center; }
          .otp-code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0f172a; }
          .meta { font-size: 12px; color: #64748b; margin-top: 8px; }
          .footer { background: #f8fafc; padding: 14px 24px; font-size: 11px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>WorkSphere Sign-In Verification Code</h2>
            <p>Two-step authentication security</p>
          </div>
          <div class="content">
            <p>Hello <strong>${data.recipientName}</strong>,</p>
            <p>${data.customHeaderNote || 'Use the one-time verification code below to finish signing in to your WorkSphere portal:'}</p>
            <div class="otp-box">
              <div class="otp-code">${data.otp}</div>
              <div class="meta">Expires in ${expiry} minutes &bull; Requested from IP ${data.clientIp}</div>
            </div>
            <p style="font-size: 12px; color: #64748b;">Never share this code with anyone. If you did not attempt to sign in, you can safely ignore this message and review your password.</p>
          </div>
          <div class="footer">
            WorkSphere Workforce Operations &bull; Security Verification
          </div>
        </div>
      </body>
      </html>
    `;

    try {
      const info = await this.dispatchMail({
        from: sender,
        to: deliveryTarget,
        subject: subjectLine,
        html: htmlContent,
      });
      console.log(`[EmailService] Login OTP sent to ${deliveryTarget} (for ${data.to}). MessageId: ${info.messageId}`);
      return { success: true, messageId: info.messageId, deliveredTo: deliveryTarget };
    } catch (err: any) {
      console.error(`[EmailService] OTP SMTP delivery failed (${deliveryTarget}): ${err.message}`);
      return { success: false, error: err.message };
    }
  }

  /**
   * Send Public Contact Inquiry Email to Admin
   */
  static async sendContactInquiryEmail(data: {
    senderName: string;
    senderEmail: string;
    message: string;
    adminEmail?: string;
  }): Promise<{ success: boolean; messageId?: string; simulated?: boolean; error?: string; recipient: string }> {
    const defaultAdminEmail = process.env.SMTP_SENDER_EMAIL || 'pranithasaripudi@gmail.com';
    const recipient = (data.adminEmail || defaultAdminEmail).trim();
    const sender = process.env.SMTP_FROM || `WorkSphere Portal <${defaultAdminEmail}>`;

    const escapeHtml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const safeName = escapeHtml(data.senderName);
    const safeEmail = escapeHtml(data.senderEmail);
    const safeMsg = escapeHtml(data.message).replace(/\n/g, '<br />');
    const submittedAt = new Date().toLocaleString('en-US', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'full',
      timeStyle: 'short',
    });

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a; }
          .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 10px; border: 1px solid #e2e8f0; overflow: hidden; }
          .header { background: #0f172a; padding: 22px 24px; color: #ffffff; }
          .header h2 { margin: 0; font-size: 18px; font-weight: 600; }
          .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; }
          .content { padding: 26px 24px; font-size: 14px; line-height: 1.6; color: #334155; }
          .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px; }
          .meta-table td { padding: 8px 0; border-bottom: 1px solid #f1f5f9; }
          .meta-table td.label { color: #64748b; font-weight: 600; width: 130px; }
          .msg-box { background: #f8fafc; border: 1px solid #e2e8f0; border-left: 3px solid #0f172a; border-radius: 6px; padding: 16px; color: #0f172a; font-size: 13px; line-height: 1.65; }
          .footer { background: #f8fafc; padding: 14px 24px; font-size: 11px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>New Contact Inquiry — WorkSphere</h2>
            <p>Submitted via Get in Touch portal form</p>
          </div>
          <div class="content">
            <table class="meta-table">
              <tr>
                <td class="label">From</td>
                <td><strong>${safeName}</strong></td>
              </tr>
              <tr>
                <td class="label">Reply Email</td>
                <td><a href="mailto:${safeEmail}">${safeEmail}</a></td>
              </tr>
              <tr>
                <td class="label">Submitted At</td>
                <td>${submittedAt}</td>
              </tr>
            </table>
            <div class="msg-box">${safeMsg}</div>
          </div>
          <div class="footer">
            WorkSphere Enterprise Support &bull; Reply directly to ${safeEmail}
          </div>
        </div>
      </body>
      </html>
    `;

    try {
      const info = await this.dispatchMail({
        from: sender,
        to: recipient,
        replyTo: data.senderEmail,
        subject: `[WorkSphere Inquiry] Message from ${data.senderName}`,
        html: htmlContent,
      });
      console.log(`[EmailService] Contact inquiry email delivered to ${recipient}. MessageId: ${info.messageId}`);
      return { success: true, messageId: info.messageId, simulated: false, recipient };
    } catch (err: any) {
      console.error(`[EmailService] Contact inquiry SMTP failed (${recipient}):`, err.message);
      return {
        success: false,
        simulated: true,
        error: err.message,
        recipient,
      };
    }
  }

  /**
   * Send Onboarding Credentials Email when Admin creates a new employee/lead/manager/admin profile
   */
  static async sendWelcomeCredentialsEmail(data: {
    to: string;
    recipientName: string;
    temporaryPassword: string;
    role: string;
    title?: string;
    departmentName?: string;
    branchName?: string;
    createdByName?: string;
    loginUrl?: string;
  }): Promise<{ success: boolean; messageId?: string; deliveredTo?: string; simulated?: boolean; error?: string }> {
    const adminFallback = (process.env.SMTP_SENDER_EMAIL || 'pranithasaripudi@gmail.com').trim();
    const sender = process.env.SMTP_FROM || `WorkSphere Portal <${adminFallback}>`;
    const isDemoDomain = data.to.toLowerCase().endsWith('@worksphere.io');
    const deliveryTarget = isDemoDomain ? adminFallback : data.to;
    const portalUrl = data.loginUrl || `${resolvePublicAppUrl()}/login`;

    const escapeHtml = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const safeName = escapeHtml(data.recipientName);
    const safeEmail = escapeHtml(data.to);
    const safePass = escapeHtml(data.temporaryPassword);
    const safeRole = escapeHtml(data.role.toUpperCase());
    const safeTitle = escapeHtml(data.title || 'Team Member');
    const safeDept = escapeHtml(data.departmentName || 'Assigned Department');
    const safeBranch = escapeHtml(data.branchName || 'WorkSphere Branch');
    const safeCreator = escapeHtml(data.createdByName || 'WorkSphere Administrator');

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #F5F7FA; margin: 0; padding: 24px; color: #172033; }
          .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 8px; border: 1px solid #E2E8F0; overflow: hidden; }
          .header { background: #17243A; padding: 24px 28px; color: #ffffff; }
          .header h2 { margin: 0; font-size: 19px; font-weight: 600; }
          .header p { margin: 4px 0 0; font-size: 12px; color: #94A3B8; }
          .content { padding: 26px 28px; font-size: 14px; line-height: 1.6; color: #334155; }
          .cred-box { background: #F5F7FA; border: 1px solid #E2E8F0; border-left: 4px solid #2563EB; border-radius: 6px; padding: 18px; margin: 18px 0; }
          .cred-row { margin-bottom: 10px; font-size: 13px; }
          .cred-row:last-child { margin-bottom: 0; }
          .cred-label { color: #64748B; font-weight: 600; display: inline-block; width: 155px; }
          .cred-val { color: #172033; font-weight: 700; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
          .policy-box { background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 6px; padding: 14px 16px; font-size: 12.5px; color: #92400E; margin: 18px 0; }
          .cta-wrap { text-align: center; margin: 24px 0 10px; }
          .cta-btn { display: inline-block; background: #2563EB; color: #ffffff !important; text-decoration: none; font-weight: 600; font-size: 13px; padding: 11px 24px; border-radius: 6px; }
          .footer { background: #F5F7FA; padding: 14px 28px; border-top: 1px solid #E2E8F0; font-size: 11.5px; color: #64748B; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>Welcome to WorkSphere</h2>
            <p>Your workforce account has been provisioned by ${safeCreator}</p>
          </div>
          <div class="content">
            <p>Hello <strong>${safeName}</strong>,</p>
            <p>Your WorkSphere workspace profile has been created for <strong>${safeTitle}</strong> (${safeRole}) in <strong>${safeDept}</strong> &bull; ${safeBranch}.</p>

            <div class="cred-box">
              <div class="cred-row"><span class="cred-label">Sign-In Email:</span> <span class="cred-val">${safeEmail}</span></div>
              <div class="cred-row"><span class="cred-label">Temporary Password:</span> <span class="cred-val">${safePass}</span></div>
              <div class="cred-row"><span class="cred-label">Assigned Role:</span> <span class="cred-val">${safeRole}</span></div>
            </div>

            <div class="policy-box">
              <strong>First-Time Sign-In Security Requirement:</strong><br />
              After signing in with the temporary password above and verifying your 6-digit email OTP, you will be prompted to create a <strong>new strong password</strong> (minimum 8 characters, including uppercase, lowercase, number, and special character).
            </div>

            <div class="cta-wrap">
              <a href="${portalUrl}" class="cta-btn" target="_blank">Sign In to WorkSphere</a>
            </div>
          </div>
          <div class="footer">
            WorkSphere Enterprise Workforce Operations &bull; Keep your credentials confidential.
          </div>
        </div>
      </body>
      </html>
    `;

    const textContent = `
Hello ${data.recipientName},

Your WorkSphere workspace account has been created by ${data.createdByName || 'Administrator'}.

ACCOUNT CREDENTIALS:
- Sign-In Email: ${data.to}
- Temporary Password: ${data.temporaryPassword}
- Role: ${data.role}
- Title: ${data.title || 'Team Member'}
- Department / Branch: ${data.departmentName || 'Assigned'} / ${data.branchName || 'WorkSphere'}

FIRST-TIME LOGIN INSTRUCTIONS:
1. Open ${portalUrl}
2. Sign in with the email and temporary password above and verify your 6-digit OTP.
3. You will be required to create a new strong password (minimum 8 characters with uppercase, lowercase, number, and special character).
    `.trim();

    try {
      const info = await this.dispatchMail({
        from: sender,
        to: deliveryTarget,
        subject: isDemoDomain
          ? `[WorkSphere Account Credentials] ${data.recipientName} (${data.to})`
          : `[WorkSphere] Your Account Login Credentials`,
        text: textContent,
        html: htmlContent,
      });
      console.log(`[EmailService] Welcome credentials email sent to ${deliveryTarget} (for ${data.to}). MessageId: ${info.messageId}`);
      return { success: true, messageId: info.messageId, deliveredTo: deliveryTarget };
    } catch (err: any) {
      console.error(`[EmailService] Welcome credentials SMTP failed (${deliveryTarget}): ${err.message}`);
      return { success: false, simulated: true, deliveredTo: deliveryTarget, error: err.message };
    }
  }

  /**
   * Send Password Reset Email with single-use expiring link
   */
  static async sendPasswordResetEmail(data: {
    to: string;
    recipientName: string;
    resetUrl: string;
    clientIp: string;
    expiresMinutes?: number;
  }): Promise<{ success: boolean; messageId?: string; deliveredTo?: string; error?: string }> {
    const adminFallback = (process.env.SMTP_SENDER_EMAIL || 'pranithasaripudi@gmail.com').trim();
    const sender = process.env.SMTP_FROM || `WorkSphere Portal <${adminFallback}>`;
    const expiry = data.expiresMinutes || 15;
    const isDemoDomain = data.to.toLowerCase().endsWith('@worksphere.io');
    const deliveryTarget = isDemoDomain ? adminFallback : data.to;

    const escapeHtml = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const safeName = escapeHtml(data.recipientName);
    const safeUrl = escapeHtml(data.resetUrl);
    const safeIp = escapeHtml(data.clientIp);

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #F6F8FB; margin: 0; padding: 24px; color: #172033; }
          .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 8px; border: 1px solid #E2E8F0; overflow: hidden; }
          .header { background: #17243A; padding: 22px 26px; color: #ffffff; }
          .header h2 { margin: 0; font-size: 18px; font-weight: 600; }
          .header p { margin: 4px 0 0; font-size: 12px; color: #94A3B8; }
          .content { padding: 26px; font-size: 14px; line-height: 1.6; color: #334155; }
          .cta-wrap { text-align: center; margin: 24px 0; }
          .cta-btn { display: inline-block; background: #2563EB; color: #ffffff !important; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 28px; border-radius: 6px; }
          .meta-box { background: #F6F8FB; border: 1px solid #E2E8F0; border-radius: 6px; padding: 12px 14px; font-size: 12px; color: #64748B; word-break: break-all; }
          .footer { background: #F6F8FB; padding: 14px 26px; font-size: 11px; color: #94A3B8; text-align: center; border-top: 1px solid #E2E8F0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>WorkSphere Password Reset</h2>
            <p>Account recovery request</p>
          </div>
          <div class="content">
            <p>Hello <strong>${safeName}</strong>,</p>
            <p>We received a request to reset your WorkSphere password. Click the button below to choose a new strong password. This link expires in <strong>${expiry} minutes</strong>.</p>
            <div class="cta-wrap">
              <a href="${safeUrl}" class="cta-btn" target="_blank">Reset Password</a>
            </div>
            <div class="meta-box">
              <strong>Or paste this link in your browser:</strong><br />
              ${safeUrl}
            </div>
            <p style="font-size: 12px; color: #64748B; margin-top: 18px;">
              Requested from IP ${safeIp}. If you did not request a password reset, you can safely ignore this email — your existing password will remain unchanged.
            </p>
          </div>
          <div class="footer">
            WorkSphere &bull; Workforce Operations
          </div>
        </div>
      </body>
      </html>
    `;

    const textContent = `
Hello ${data.recipientName},

We received a request to reset your WorkSphere password.
Open the link below within ${expiry} minutes to set a new strong password:

${data.resetUrl}

Requested from IP ${data.clientIp}. If you did not request this, you can safely ignore this email.
    `.trim();

    try {
      const info = await this.dispatchMail({
        from: sender,
        to: deliveryTarget,
        subject: isDemoDomain
          ? `[WorkSphere Password Reset] ${data.recipientName} (${data.to})`
          : `[WorkSphere] Reset your password`,
        text: textContent,
        html: htmlContent,
      });
      console.log(`[EmailService] Password reset email sent to ${deliveryTarget} (for ${data.to}). MessageId: ${info.messageId}`);
      return { success: true, messageId: info.messageId, deliveredTo: deliveryTarget };
    } catch (err: any) {
      console.error(`[EmailService] Password reset SMTP failed (${deliveryTarget}): ${err.message}`);
      return { success: false, deliveredTo: deliveryTarget, error: err.message };
    }
  }

  /**
   * Send Action-Needed Approval Email to Team Lead / Manager when Employee or Lead submits stage work
   */
  static async sendStageApprovalActionEmail(data: {
    to: string;
    recipientName: string;
    submitterName: string;
    submitterRole: string;
    taskKey: string;
    taskTitle: string;
    stageOrder: number;
    stageTitle: string;
    submissionNote?: string;
    attachmentName?: string;
    taskUrl: string;
  }): Promise<{ success: boolean; messageId?: string; deliveredTo?: string; error?: string }> {
    const adminFallback = (process.env.SMTP_SENDER_EMAIL || 'pranithasaripudi@gmail.com').trim();
    const sender = process.env.SMTP_FROM || `WorkSphere Portal <${adminFallback}>`;
    const isDemoDomain = data.to.toLowerCase().endsWith('@worksphere.io');
    const deliveryTarget = isDemoDomain ? adminFallback : data.to;

    const escapeHtml = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const safeRecipient = escapeHtml(data.recipientName);
    const safeSubmitter = escapeHtml(data.submitterName);
    const safeRole = escapeHtml(data.submitterRole === 'lead' ? 'Team Lead' : 'Employee');
    const safeKey = escapeHtml(data.taskKey);
    const safeTitle = escapeHtml(data.taskTitle);
    const safeStage = escapeHtml(`Stage ${data.stageOrder}: ${data.stageTitle}`);
    const safeNote = data.submissionNote ? escapeHtml(data.submissionNote) : '';
    const safeFile = data.attachmentName ? escapeHtml(data.attachmentName) : '';
    const safeUrl = escapeHtml(data.taskUrl);
    const actionLabel = data.submitterRole === 'lead' ? 'Manager Approval Needed' : 'Action Needed: Review & Accept Work';

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #F6F8FB; margin: 0; padding: 24px; color: #172033; }
          .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 8px; border: 1px solid #E2E8F0; overflow: hidden; }
          .header { background: #17243A; padding: 20px 24px; color: #ffffff; }
          .header h2 { margin: 0; font-size: 17px; font-weight: 600; }
          .header p { margin: 4px 0 0; font-size: 12px; color: #93C5FD; }
          .content { padding: 24px; font-size: 14px; line-height: 1.6; color: #334155; }
          .pill { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #DBEAFE; color: #1D4ED8; font-size: 11px; font-weight: 700; margin-bottom: 12px; }
          .box { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 6px; padding: 14px; margin: 14px 0; font-size: 13px; }
          .cta-btn { display: inline-block; background: #16A34A; color: #ffffff !important; text-decoration: none; font-weight: 600; font-size: 13px; padding: 10px 22px; border-radius: 6px; margin-top: 8px; }
          .footer { background: #F6F8FB; padding: 14px 24px; font-size: 11px; color: #94A3B8; text-align: center; border-top: 1px solid #E2E8F0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>WorkSphere &bull; ${escapeHtml(actionLabel)}</h2>
            <p>${safeKey} &middot; ${safeStage}</p>
          </div>
          <div class="content">
            <span class="pill">ACTION NEEDED</span>
            <p>Hello <strong>${safeRecipient}</strong>,</p>
            <p><strong>${safeSubmitter}</strong> (${safeRole}) has completed and submitted work for your review and acceptance before this task can move to the next stage.</p>
            <div class="box">
              <div><strong>Task:</strong> ${safeKey} &mdash; ${safeTitle}</div>
              <div><strong>Submitted Stage:</strong> ${safeStage}</div>
              ${safeFile ? `<div><strong>Attached Deliverable:</strong> ${safeFile}</div>` : ''}
              ${safeNote ? `<div><strong>Submission Note:</strong> ${safeNote}</div>` : ''}
            </div>
            <a class="cta-btn" href="${safeUrl}">Review &amp; Accept Work in WorkSphere</a>
          </div>
          <div class="footer">
            WorkSphere Workforce Operations &bull; Automated Stage Approval Notification
          </div>
        </div>
      </body>
      </html>
    `;

    const textContent = [
      `[${actionLabel}] ${safeKey} - ${data.taskTitle}`,
      `Hello ${data.recipientName},`,
      `${data.submitterName} (${data.submitterRole === 'lead' ? 'Team Lead' : 'Employee'}) submitted ${data.stageTitle} (Stage ${data.stageOrder}) for your review and acceptance.`,
      data.attachmentName ? `Attached file: ${data.attachmentName}` : '',
      data.submissionNote ? `Note: ${data.submissionNote}` : '',
      `Open in WorkSphere: ${data.taskUrl}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const info = await this.dispatchMail({
        from: sender,
        to: deliveryTarget,
        subject: `[WorkSphere Action Needed] Accept ${data.stageTitle} (${data.taskKey}) — ${data.submitterName}`,
        text: textContent,
        html: htmlContent,
      });
      console.log(`[EmailService] Stage approval action email sent to ${deliveryTarget} (for ${data.to}). MessageId: ${info.messageId}`);
      return { success: true, messageId: info.messageId, deliveredTo: deliveryTarget };
    } catch (err: any) {
      console.warn(`[EmailService] Stage approval email warning (${deliveryTarget}): ${err.message}`);
      return { success: false, deliveredTo: deliveryTarget, error: err.message };
    }
  }
}
