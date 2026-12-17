import mongoose, { Schema, Document } from 'mongoose';

export interface IHoliday extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  organizationId: mongoose.Types.ObjectId;
  centreId?: mongoose.Types.ObjectId; // null/undefined means organization-wide
  date: Date;
  isRecurringYearly: boolean;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const HolidaySchema = new Schema<IHoliday>(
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
    centreId: {
      type: Schema.Types.ObjectId,
      ref: 'Centre',
      index: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    isRecurringYearly: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

HolidaySchema.index({ organizationId: 1, date: 1 });

export const Holiday = mongoose.model<IHoliday>('Holiday', HolidaySchema);

