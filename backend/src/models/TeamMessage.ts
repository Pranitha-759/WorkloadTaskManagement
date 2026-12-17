import mongoose, { Schema, Document } from 'mongoose';

export interface IChatAttachment {
  name: string;
  url: string;
  mimeType: string;
  fileType: 'pdf' | 'excel' | 'image';
  size?: number;
}

export interface ITeamMessage extends Document {
  _id: mongoose.Types.ObjectId;
  organizationId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  recipientId: mongoose.Types.ObjectId;
  text: string;
  taskRef?: {
    taskId?: mongoose.Types.ObjectId;
    key?: string;
    title?: string;
  };
  attachments: IChatAttachment[];
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ChatAttachmentSchema = new Schema<IChatAttachment>(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileType: {
      type: String,
      enum: ['pdf', 'excel', 'image'],
      required: true,
    },
    size: { type: Number },
  },
  { _id: false }
);

const TeamMessageSchema = new Schema<ITeamMessage>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    text: {
      type: String,
      default: '',
      trim: true,
      maxlength: 4000,
    },
    taskRef: {
      taskId: { type: Schema.Types.ObjectId, ref: 'Task' },
      key: { type: String, trim: true },
      title: { type: String, trim: true },
    },
    attachments: {
      type: [ChatAttachmentSchema],
      default: [],
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

TeamMessageSchema.index({ organizationId: 1, senderId: 1, recipientId: 1, createdAt: 1 });
TeamMessageSchema.index({ recipientId: 1, isRead: 1 });

export const TeamMessage = mongoose.model<ITeamMessage>('TeamMessage', TeamMessageSchema);
