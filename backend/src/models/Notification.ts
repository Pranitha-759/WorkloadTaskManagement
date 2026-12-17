import mongoose, { Schema, Document } from 'mongoose';

export type NotificationType =
  | 'workload_threshold'
  | 'over_capacity'
  | 'deadline_risk'
  | 'task_overdue'
  | 'task_assigned'
  | 'task_completed'
  | 'leave_status'
  | 'timesheet_status'
  | 'announcement'
  | 'system';

export interface INotification extends Document {
  _id: mongoose.Types.ObjectId;
  recipientId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  entityId?: mongoose.Types.ObjectId;
  entityType?: 'task' | 'leave' | 'timesheet' | 'project' | 'workload' | 'user' | 'announcement';
  isRead: boolean;
  readAt?: Date;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'workload_threshold',
        'over_capacity',
        'deadline_risk',
        'task_overdue',
        'task_assigned',
        'task_completed',
        'leave_status',
        'timesheet_status',
        'announcement',
        'system',
      ],
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    entityId: {
      type: Schema.Types.ObjectId,
    },
    entityType: {
      type: String,
      enum: ['task', 'leave', 'timesheet', 'project', 'workload', 'user', 'announcement'],
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  { timestamps: true }
);

NotificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);

