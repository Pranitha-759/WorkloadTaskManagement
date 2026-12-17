import mongoose, { Schema, Document } from 'mongoose';

export interface IOrganization extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  domain: string;
  workingSchedule: {
    standardDailyHours: number;
    workingDaysPerWeek: number;
    workDays: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  };
  workloadThresholds: {
    underutilizedMax: number; // e.g. 69
    balancedMax: number;      // e.g. 89
    nearCapacityMax: number;  // e.g. 100
  };
  timezone: string;
  logo?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationSchema = new Schema<IOrganization>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    domain: {
      type: String,
      trim: true,
    },
    workingSchedule: {
      standardDailyHours: { type: Number, default: 8.5 },
      workingDaysPerWeek: { type: Number, default: 6 },
      workDays: { type: [Number], default: [1, 2, 3, 4, 5, 6] }, // Mon-Sat
    },
    workloadThresholds: {
      underutilizedMax: { type: Number, default: 69 },
      balancedMax: { type: Number, default: 89 },
      nearCapacityMax: { type: Number, default: 100 },
    },
    timezone: {
      type: String,
      default: 'UTC',
    },
    logo: {
      type: String,
    },
  },
  { timestamps: true }
);

export const Organization = mongoose.model<IOrganization>('Organization', OrganizationSchema);

