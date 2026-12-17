import mongoose, { Schema, Document } from 'mongoose';

export interface ITaskAssignmentHistory extends Document {
  _id: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  previousAssigneeId?: mongoose.Types.ObjectId;
  newAssigneeId: mongoose.Types.ObjectId;
  assignedById: mongoose.Types.ObjectId;
  reason?: string;
  wasSmartRecommended: boolean;
  recommendationScore?: number;
  recommendationExplanation?: string;
  assignedAt: Date;
}

const TaskAssignmentHistorySchema = new Schema<ITaskAssignmentHistory>(
  {
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    previousAssigneeId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    newAssigneeId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reason: {
      type: String,
      trim: true,
    },
    wasSmartRecommended: {
      type: Boolean,
      default: false,
    },
    recommendationScore: {
      type: Number,
      min: 0,
      max: 100,
    },
    recommendationExplanation: {
      type: String,
      trim: true,
    },
    assignedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: { createdAt: 'assignedAt', updatedAt: false } }
);

export const TaskAssignmentHistory = mongoose.model<ITaskAssignmentHistory>(
  'TaskAssignmentHistory',
  TaskAssignmentHistorySchema
);

