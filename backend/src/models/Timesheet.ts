import mongoose, { Schema, Document } from 'mongoose';

export type TimesheetStatus = 'draft' | 'submitted' | 'approved' | 'rejected';

export interface ITimesheet extends Document {
  _id: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  date: Date;
  hoursLogged: number;
  description: string;
  status: TimesheetStatus;
  approvedBy?: mongoose.Types.ObjectId;
  approvalComment?: string;
  submittedAt?: Date;
  approvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const TimesheetSchema = new Schema<ITimesheet>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    projectId: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    hoursLogged: {
      type: Number,
      required: true,
      min: 0.25,
      max: 24,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['draft', 'submitted', 'approved', 'rejected'],
      default: 'submitted',
      index: true,
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    approvalComment: {
      type: String,
      trim: true,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    approvedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

TimesheetSchema.index({ employeeId: 1, date: 1 });
TimesheetSchema.index({ taskId: 1, status: 1 });

export const Timesheet = mongoose.model<ITimesheet>('Timesheet', TimesheetSchema);

