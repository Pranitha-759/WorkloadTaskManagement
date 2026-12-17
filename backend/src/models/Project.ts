import mongoose, { Schema, Document } from 'mongoose';

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'at_risk';
export type ProjectPriority = 'low' | 'medium' | 'high' | 'critical';

export interface IProject extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  key: string;
  description?: string;
  organizationId: mongoose.Types.ObjectId;
  departmentId: mongoose.Types.ObjectId;
  teamId?: mongoose.Types.ObjectId;
  managerId: mongoose.Types.ObjectId;
  status: ProjectStatus;
  priority: ProjectPriority;
  startDate: Date;
  targetEndDate: Date;
  actualEndDate?: Date;
  estimatedHours: number;
  spentHours: number;
  budget?: number;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const ProjectSchema = new Schema<IProject>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    key: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      trim: true,
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      index: true,
    },
    managerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['planning', 'active', 'on_hold', 'completed', 'at_risk'],
      default: 'planning',
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
      index: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    targetEndDate: {
      type: Date,
      required: true,
      index: true,
    },
    actualEndDate: {
      type: Date,
    },
    estimatedHours: {
      type: Number,
      default: 0,
    },
    spentHours: {
      type: Number,
      default: 0,
    },
    budget: {
      type: Number,
    },
    tags: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

ProjectSchema.index({ organizationId: 1, key: 1 }, { unique: true });

export const Project = mongoose.model<IProject>('Project', ProjectSchema);

