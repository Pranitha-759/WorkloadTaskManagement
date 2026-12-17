import mongoose, { Schema, Document } from 'mongoose';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';
export type TaskStatus =
  | 'backlog'
  | 'todo'
  | 'in_progress'
  | 'under_review'
  | 'blocked'
  | 'completed'
  | 'cancelled';

export interface ITaskSkillRequirement {
  skillId: mongoose.Types.ObjectId;
  minProficiency: number; // 1 to 5
}

export interface ITaskComment {
  _id?: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  text: string;
  createdAt: Date;
}

export interface ITaskAttachment {
  _id?: mongoose.Types.ObjectId;
  name: string;
  url: string;
  mimeType?: string;
  fileType?: 'pdf' | 'excel' | 'image' | 'other';
  size: number;
  uploadedBy?: mongoose.Types.ObjectId;
  uploadedAt: Date;
}

export type StageCommentReason = 'update' | 'delay' | 'blocker';

export interface IStageComment {
  _id?: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  text: string;
  imageUrl?: string;
  reasonType: StageCommentReason;
  createdAt: Date;
}

export interface ITaskStage {
  _id?: mongoose.Types.ObjectId;
  title: string;
  order: number;
  status: 'pending' | 'submitted' | 'completed';
  assignee?: mongoose.Types.ObjectId;
  stakeholderRole?: string;
  submittedAt?: Date;
  submittedBy?: mongoose.Types.ObjectId;
  submittedRole?: string;
  submissionNote?: string;
  submittedAttachment?: {
    name: string;
    url: string;
    mimeType?: string;
    fileType?: 'pdf' | 'excel' | 'image' | 'other';
    size?: number;
  };
  completedAt?: Date;
  completedBy?: mongoose.Types.ObjectId;
  comments?: IStageComment[];
}

export interface ITaskActivity {
  action: string;
  performedBy: mongoose.Types.ObjectId;
  timestamp: Date;
  details?: string;
}

export interface ITask extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  key: string;
  description?: string;
  project: mongoose.Types.ObjectId;
  department: mongoose.Types.ObjectId;
  team?: mongoose.Types.ObjectId;
  assignee?: mongoose.Types.ObjectId;
  creator: mongoose.Types.ObjectId;
  requiredSkills: ITaskSkillRequirement[];
  priority: TaskPriority;
  status: TaskStatus;
  estimatedHours: number;
  remainingHours: number;
  actualHours: number;
  stages: ITaskStage[];
  startDate: Date;
  dueDate: Date;
  completedAt?: Date;
  attachments: ITaskAttachment[];
  comments: ITaskComment[];
  activityHistory: ITaskActivity[];
  createdAt: Date;
  updatedAt: Date;
}

const TaskSchema = new Schema<ITask>(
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
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    department: {
      type: Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    team: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      index: true,
    },
    assignee: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    creator: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    requiredSkills: [
      {
        skillId: { type: Schema.Types.ObjectId, ref: 'Skill', required: true },
        minProficiency: { type: Number, default: 3, min: 1, max: 5 },
      },
    ],
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['backlog', 'todo', 'in_progress', 'under_review', 'blocked', 'completed', 'cancelled'],
      default: 'todo',
      index: true,
    },
    estimatedHours: {
      type: Number,
      required: true,
      min: 0.5,
      default: 8,
    },
    remainingHours: {
      type: Number,
      default: function (this: ITask) {
        return this.estimatedHours || 8;
      },
    },
    actualHours: {
      type: Number,
      default: 0,
    },
    stages: [
      {
        title: { type: String, required: true, trim: true },
        order: { type: Number, required: true, default: 1 },
        status: { type: String, enum: ['pending', 'submitted', 'completed'], default: 'pending' },
        assignee: { type: Schema.Types.ObjectId, ref: 'User' },
        stakeholderRole: { type: String, trim: true, default: 'Contributor' },
        submittedAt: { type: Date },
        submittedBy: { type: Schema.Types.ObjectId, ref: 'User' },
        submittedRole: { type: String, trim: true },
        submissionNote: { type: String, trim: true },
        submittedAttachment: {
          name: { type: String, trim: true },
          url: { type: String },
          mimeType: { type: String, trim: true },
          fileType: {
            type: String,
            enum: ['pdf', 'excel', 'image', 'other'],
          },
          size: { type: Number },
        },
        completedAt: { type: Date },
        completedBy: { type: Schema.Types.ObjectId, ref: 'User' },
        comments: [
          {
            userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
            text: { type: String, required: true, trim: true },
            imageUrl: { type: String },
            reasonType: {
              type: String,
              enum: ['update', 'delay', 'blocker'],
              default: 'update',
            },
            createdAt: { type: Date, default: Date.now },
          },
        ],
      },
    ],
    startDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    dueDate: {
      type: Date,
      required: true,
      index: true,
    },
    completedAt: {
      type: Date,
    },
    attachments: [
      {
        name: { type: String, required: true, trim: true },
        url: { type: String, required: true },
        mimeType: { type: String, trim: true },
        fileType: {
          type: String,
          enum: ['pdf', 'excel', 'image', 'other'],
          default: 'other',
        },
        size: { type: Number, default: 0 },
        uploadedBy: { type: Schema.Types.ObjectId, ref: 'User' },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    comments: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    activityHistory: [
      {
        action: { type: String, required: true },
        performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        timestamp: { type: Date, default: Date.now },
        details: { type: String },
      },
    ],
  },
  { timestamps: true }
);

TaskSchema.index({ assignee: 1, status: 1 });
TaskSchema.index({ project: 1, status: 1 });
TaskSchema.index({ dueDate: 1, status: 1 });

export const Task = mongoose.model<ITask>('Task', TaskSchema);

