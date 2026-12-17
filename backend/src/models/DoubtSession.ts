import mongoose, { Schema, Document } from 'mongoose';

export type DoubtSessionStatus = 'requested' | 'confirmed' | 'completed' | 'cancelled';
export type NpsCategory = 'promoter' | 'passive' | 'detractor';

export interface IDoubtSession extends Document {
  _id: mongoose.Types.ObjectId;
  organizationId: mongoose.Types.ObjectId;
  requesterId: mongoose.Types.ObjectId;
  mentorId: mongoose.Types.ObjectId;
  skillId?: mongoose.Types.ObjectId;
  taskId?: mongoose.Types.ObjectId;
  topic: string;
  doubtDescription: string;
  scheduledDate: Date;
  timeSlot: string;
  durationMinutes: number;
  meetingMode: 'online' | 'in_person';
  meetingLink?: string;
  status: DoubtSessionStatus;
  mentorNotes?: string;
  completedAt?: Date;
  rating?: number;
  feedback?: string;
  npsScore?: number;
  npsCategory?: NpsCategory;
  npsFeedback?: string;
  ratedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DoubtSessionSchema = new Schema<IDoubtSession>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    requesterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    mentorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    skillId: {
      type: Schema.Types.ObjectId,
      ref: 'Skill',
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
    },
    topic: {
      type: String,
      required: true,
      trim: true,
    },
    doubtDescription: {
      type: String,
      required: true,
      trim: true,
    },
    scheduledDate: {
      type: Date,
      required: true,
      index: true,
    },
    timeSlot: {
      type: String,
      required: true,
      trim: true,
    },
    durationMinutes: {
      type: Number,
      default: 30,
      min: 15,
      max: 120,
    },
    meetingMode: {
      type: String,
      enum: ['online', 'in_person'],
      default: 'online',
    },
    meetingLink: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['requested', 'confirmed', 'completed', 'cancelled'],
      default: 'requested',
      index: true,
    },
    mentorNotes: {
      type: String,
      trim: true,
    },
    completedAt: {
      type: Date,
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
    },
    feedback: {
      type: String,
      trim: true,
    },
    npsScore: {
      type: Number,
      min: 0,
      max: 10,
    },
    npsCategory: {
      type: String,
      enum: ['promoter', 'passive', 'detractor'],
    },
    npsFeedback: {
      type: String,
      trim: true,
    },
    ratedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

DoubtSessionSchema.index({ mentorId: 1, scheduledDate: 1, status: 1 });
DoubtSessionSchema.index({ requesterId: 1, status: 1 });

export const DoubtSession = mongoose.model<IDoubtSession>('DoubtSession', DoubtSessionSchema);
