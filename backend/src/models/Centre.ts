import mongoose, { Schema, Document } from 'mongoose';

export interface ICentre extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  organizationId: mongoose.Types.ObjectId;
  location: string;
  timezone: string;
  address?: string;
  headId?: mongoose.Types.ObjectId;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CentreSchema = new Schema<ICentre>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    timezone: {
      type: String,
      default: 'UTC',
    },
    address: {
      type: String,
      trim: true,
    },
    headId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

CentreSchema.index({ organizationId: 1, name: 1 }, { unique: true });

export const Centre = mongoose.model<ICentre>('Centre', CentreSchema);

