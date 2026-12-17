import mongoose, { Schema, Document } from 'mongoose';

export interface IWorkingSchedule extends Document {
  _id: mongoose.Types.ObjectId;
  organizationId: mongoose.Types.ObjectId;
  employeeId?: mongoose.Types.ObjectId; // If null, applies to team or org
  teamId?: mongoose.Types.ObjectId;     // If null and employeeId is null, org default
  dailyHours: number;                  // e.g. 8.5 (8h 30m)
  workingDays: number[];               // e.g. [1, 2, 3, 4, 5, 6] (Mon-Sat)
  effectiveFrom: Date;
  effectiveTo?: Date;
  shiftName: string;
  createdAt: Date;
  updatedAt: Date;
}

const WorkingScheduleSchema = new Schema<IWorkingSchedule>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      index: true,
    },
    dailyHours: {
      type: Number,
      required: true,
      default: 8.5,
      min: 1,
      max: 16,
    },
    workingDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5, 6], // Monday to Saturday
    },
    effectiveFrom: {
      type: Date,
      default: Date.now,
    },
    effectiveTo: {
      type: Date,
    },
    shiftName: {
      type: String,
      default: 'Standard Day Shift',
      trim: true,
    },
  },
  { timestamps: true }
);

export const WorkingSchedule = mongoose.model<IWorkingSchedule>('WorkingSchedule', WorkingScheduleSchema);

