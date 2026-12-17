import mongoose, { Schema, Document } from 'mongoose';

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type LeaveType = 'annual' | 'casual' | 'sick' | 'wfh' | 'unpaid' | 'maternity' | 'paternity';

export interface ILeave extends Document {
  _id: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  organizationId: mongoose.Types.ObjectId;
  startDate: Date;
  endDate: Date;
  leaveType: LeaveType;
  reason: string;
  status: LeaveStatus;
  totalDays: number;
  totalHours: number;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewComment?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const LeaveSchema = new Schema<ILeave>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    startDate: {
      type: Date,
      required: true,
      index: true,
    },
    endDate: {
      type: Date,
      required: true,
      index: true,
    },
    leaveType: {
      type: String,
      enum: ['annual', 'casual', 'sick', 'wfh', 'unpaid', 'maternity', 'paternity'],
      default: 'casual',
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
      index: true,
    },
    totalDays: {
      type: Number,
      required: true,
      min: 0.5,
    },
    totalHours: {
      type: Number,
      required: true,
      min: 4,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewComment: {
      type: String,
      trim: true,
    },
    reviewedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

LeaveSchema.index({ employeeId: 1, startDate: 1, endDate: 1 });

export const Leave = mongoose.model<ILeave>('Leave', LeaveSchema);

