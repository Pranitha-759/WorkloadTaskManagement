import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const verifyOtpSchema = z.object({
  otpToken: z.string().min(10, 'OTP session token is required'),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code'),
});

export const resendOtpSchema = z.object({
  otpToken: z.string().min(10, 'OTP session token is required'),
});

export const visitorOtpRequestSchema = z.object({
  contact: z.string().trim().email('Please enter a valid email address'),
  name: z.string().trim().max(80).optional(),
});

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(72, 'Password cannot exceed 72 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter (A-Z)')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter (a-z)')
  .regex(/[0-9]/, 'Password must include at least one number (0-9)')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character (e.g. !@#$%^&*)');

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current or temporary password is required'),
    newPassword: strongPasswordSchema,
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'New password must be different from your current temporary password',
    path: ['newPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid work email address'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, 'Valid password reset token is required'),
  newPassword: strongPasswordSchema,
});

export const registerSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Initial password must be at least 6 characters').optional(),
  role: z.enum(['admin', 'manager', 'lead', 'employee']).default('employee'),
  title: z.string().min(2).optional(),
  centreId: z.string().optional(),
  departmentId: z.string().optional(),
  workingHoursPerDay: z.number().min(1).max(16).default(8.5),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token required'),
});

export const taskAttachmentSchema = z.object({
  name: z.string().trim().min(1, 'File name is required').max(180),
  url: z
    .string()
    .max(14_500_000, 'Attachment exceeds 10 MB limit')
    .refine(
      (val) =>
        val.startsWith('data:') || val.startsWith('https://') || val.startsWith('http://'),
      'Attachment must be a valid uploaded file or URL'
    ),
  mimeType: z.string().trim().max(120).optional(),
  fileType: z.enum(['pdf', 'excel', 'image', 'other']).optional(),
  size: z.number().min(0).max(10_485_760).optional().default(0),
});

export const taskStageSchema = z.object({
  title: z.string().trim().min(1, 'Stage title is required').max(120),
  order: z.number().int().min(1).optional(),
  status: z.enum(['pending', 'submitted', 'completed']).default('pending'),
  assignee: z.string().optional().nullable(),
  stakeholderRole: z.string().trim().max(60).optional(),
});

export const createTaskSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters'),
  description: z.string().optional(),
  project: z.string().min(1, 'Project ID is required'),
  department: z.string().min(1, 'Department ID is required'),
  team: z.string().optional(),
  assignee: z.string().optional(),
  requiredSkills: z
    .array(
      z.object({
        skillId: z.string(),
        minProficiency: z.number().min(1).max(5).default(3),
      })
    )
    .optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  status: z
    .enum(['backlog', 'todo', 'in_progress', 'under_review', 'blocked', 'completed', 'cancelled'])
    .default('todo'),
  estimatedHours: z.number().min(0.5, 'Estimated hours must be at least 0.5'),
  stages: z.array(taskStageSchema).optional(),
  attachments: z.array(taskAttachmentSchema).max(12).optional(),
  startDate: z.string(),
  dueDate: z.string(),
});

export const updateTaskSchema = z.object({
  title: z.string().min(3).optional(),
  description: z.string().optional(),
  project: z.string().optional(),
  department: z.string().optional(),
  team: z.string().optional().nullable(),
  assignee: z.string().optional().nullable(),
  status: z
    .enum(['backlog', 'todo', 'in_progress', 'under_review', 'blocked', 'completed', 'cancelled'])
    .optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  estimatedHours: z.number().min(0.5).optional(),
  remainingHours: z.number().min(0).optional(),
  stages: z.array(taskStageSchema).optional(),
  attachments: z.array(taskAttachmentSchema).max(12).optional(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  completedAt: z.string().optional().nullable(),
});

export const toggleTaskStageSchema = z.object({
  status: z.enum(['pending', 'submitted', 'completed']).optional(),
  assignee: z.string().optional().nullable(),
  stakeholderRole: z.string().trim().max(60).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  note: z.string().trim().max(2000).optional(),
});

export const addTaskStageSchema = z.object({
  title: z.string().trim().min(1, 'Stage title is required').max(120),
  assignee: z.string().optional().nullable(),
  stakeholderRole: z.string().trim().max(60).optional(),
});

export const submitTaskDeliverableSchema = z.object({
  attachment: taskAttachmentSchema.optional(),
  stageId: z.string().optional(),
  markStageDone: z.boolean().optional().default(true),
  recipientId: z.string().optional().nullable(),
  sendToChat: z.boolean().optional().default(true),
  note: z.string().trim().max(2000).optional().default(''),
  hoursLogged: z.number().min(0.25, 'Hours must be at least 0.25').max(24, 'Hours cannot exceed 24').nullable().optional(),
});

export const addStageCommentSchema = z
  .object({
    text: z.string().trim().max(2000, 'Comment cannot exceed 2000 characters').optional().default(''),
    imageUrl: z
      .string()
      .max(4_000_000, 'Image attachment exceeds size limit')
      .refine(
        (val) =>
          val.startsWith('data:image/') || val.startsWith('https://') || val.startsWith('http://'),
        'Image must be a valid image upload or URL'
      )
      .optional(),
    reasonType: z.enum(['update', 'delay', 'blocker']).optional().default('update'),
  })
  .refine((data) => Boolean(data.text?.trim() || data.imageUrl), {
    message: 'Please provide a comment message or attach an image.',
    path: ['text'],
  });

const normalizedSkillIdSchema = z.preprocess((val) => {
  if (val && typeof val === 'object') {
    const obj = val as Record<string, any>;
    return obj._id ? String(obj._id) : obj.id ? String(obj.id) : '';
  }
  return val;
}, z.string().min(1, 'Skill ID is required'));

export const smartAssignRecommendSchema = z.object({
  taskId: z.string().optional(),
  taskTitle: z.string().min(1, 'Task title required'),
  departmentId: z.string().nullable().optional().transform((v) => v || undefined),
  teamId: z.string().nullable().optional().transform((v) => v || undefined),
  organizationId: z.string().nullable().optional().transform((v) => v || undefined),
  scope: z.enum(['my_team', 'other_team', 'all']).optional().default('my_team'),
  targetTeamId: z.string().nullable().optional().transform((v) => v || undefined),
  targetManagerId: z.string().nullable().optional().transform((v) => v || undefined),
  requiredSkills: z
    .array(
      z.object({
        skillId: normalizedSkillIdSchema,
        minProficiency: z.coerce.number().min(1).max(5).default(3),
      })
    )
    .default([]),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  estimatedHours: z.coerce.number().min(0.5).default(8),
  startDate: z.string(),
  dueDate: z.string(),
});

export const confirmAssignmentSchema = z.object({
  taskId: z.string(),
  assigneeId: z.string(),
  wasSmartRecommended: z.boolean().default(false),
  recommendationScore: z.number().optional(),
  recommendationExplanation: z.string().optional(),
  reason: z.string().optional(),
});

export const createLeaveSchema = z.object({
  startDate: z.string(),
  endDate: z.string(),
  leaveType: z.enum(['annual', 'casual', 'sick', 'wfh', 'unpaid', 'maternity', 'paternity']),
  reason: z.string().min(3, 'Reason must be at least 3 characters'),
});

export const reviewLeaveSchema = z.object({
  action: z.enum(['approved', 'rejected']).optional(),
  comment: z.string().optional(),
});

export const createTimesheetSchema = z.object({
  taskId: z.string().min(1, 'Task ID required'),
  date: z.string(),
  hoursLogged: z.number().min(0.25).max(24),
  description: z.string().min(3, 'Description required'),
});

export const reviewTimesheetSchema = z.object({
  action: z.enum(['approved', 'rejected']).optional(),
  comment: z.string().optional(),
});

export const contactSchema = z.object({
  name: z.string().min(2, 'Your name is required'),
  email: z.string().email('Please enter a valid email address'),
  message: z.string().min(5, 'Message must be at least 5 characters'),
});

export const createProjectSchema = z.object({
  title: z.string().min(3),
  key: z.string().min(2).max(10),
  description: z.string().optional(),
  departmentId: z.string(),
  teamId: z.string().optional(),
  managerId: z.string(),
  status: z.enum(['planning', 'active', 'on_hold', 'completed', 'at_risk']).default('planning'),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  startDate: z.string(),
  targetEndDate: z.string(),
  estimatedHours: z.number().min(0).default(0),
  budget: z.number().optional(),
  tags: z.array(z.string()).optional(),
});

export const bookDoubtSessionSchema = z.object({
  mentorId: z.string().min(1, 'Mentor is required'),
  skillId: z.string().optional(),
  taskId: z.string().optional(),
  topic: z.string().trim().min(3, 'Doubt topic must be at least 3 characters').max(140),
  doubtDescription: z.string().trim().min(5, 'Please describe your doubt briefly').max(1500),
  scheduledDate: z.string().min(1, 'Scheduled date is required'),
  timeSlot: z.string().trim().min(2, 'Time slot is required'),
  durationMinutes: z.number().min(15).max(120).optional().default(30),
  meetingMode: z.enum(['online', 'in_person']).optional().default('online'),
});

export const updateDoubtSessionStatusSchema = z.object({
  status: z.enum(['confirmed', 'completed', 'cancelled']),
  mentorNotes: z.string().trim().max(1000).optional(),
  meetingLink: z.string().trim().max(500).optional(),
});

export const submitDoubtNpsSchema = z
  .object({
    rating: z.number().min(1).max(5).optional(),
    feedback: z.string().trim().max(1000).optional(),
    npsScore: z.number().min(0).max(10).optional(),
    npsFeedback: z.string().trim().max(1000).optional(),
  })
  .refine((d) => typeof d.rating === 'number' || typeof d.npsScore === 'number', {
    message: 'Please select a star rating between 1 and 5.',
    path: ['rating'],
  });

export const toggleDoubtAvailabilitySchema = z.object({
  isAvailableForDoubts: z.boolean(),
});

