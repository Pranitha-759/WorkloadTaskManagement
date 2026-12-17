import mongoose, { Schema, Document } from 'mongoose';

export interface IAiMessage {
  role: 'user' | 'model' | 'system';
  content: string;
  timestamp: Date;
  toolCalls?: Array<{
    name: string;
    args?: Record<string, any>;
    result?: Record<string, any>;
  }>;
  actionCards?: Array<{
    type: 'rebalance' | 'task_estimation' | 'deadline_risk' | 'smart_assign' | 'task_detail';
    title: string;
    description: string;
    data: Record<string, any>;
  }>;
}

export interface IAiConversation extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  organizationId: mongoose.Types.ObjectId;
  title: string;
  messages: IAiMessage[];
  createdAt: Date;
  updatedAt: Date;
}

const AiMessageSchema = new Schema<IAiMessage>(
  {
    role: {
      type: String,
      enum: ['user', 'model', 'system'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    toolCalls: [
      {
        name: { type: String, required: true },
        args: { type: Schema.Types.Mixed },
        result: { type: Schema.Types.Mixed },
      },
    ],
    actionCards: [
      {
        type: { type: String, required: true },
        title: { type: String, required: true },
        description: { type: String, required: true },
        data: { type: Schema.Types.Mixed },
      },
    ],
  },
  { _id: false }
);

const AiConversationSchema = new Schema<IAiConversation>(
  {
    userId: {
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
    title: {
      type: String,
      required: true,
      trim: true,
      default: 'Workforce Intelligence Session',
    },
    messages: [AiMessageSchema],
  },
  { timestamps: true }
);

AiConversationSchema.index({ userId: 1, updatedAt: -1 });

export const AiConversation = mongoose.model<IAiConversation>('AiConversation', AiConversationSchema);
