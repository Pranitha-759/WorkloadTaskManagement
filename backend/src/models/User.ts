import mongoose, { Schema, Document } from 'mongoose';
import bcrypt from 'bcryptjs';

export type UserRole = 'admin' | 'manager' | 'lead' | 'employee' | 'visitor';

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  email: string;
  password?: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  title: string;
  organizationId: mongoose.Types.ObjectId;
  centreId?: mongoose.Types.ObjectId;
  departmentId?: mongoose.Types.ObjectId;
  managerId?: mongoose.Types.ObjectId;
  phone?: string;
  avatar?: string;
  isActive: boolean;
  mustChangePassword: boolean;
  passwordChangedAt?: Date;
  workingHoursPerDay: number;
  isAvailableForDoubts?: boolean;
  mentorRecognitionPoints?: number;
  mentorNpsScore?: number;
  mentorAvgRating?: number;
  doubtSessionsCompleted?: number;
  doubtPromoterCount?: number;
  doubtPassiveCount?: number;
  doubtDetractorCount?: number;
  refreshTokens: string[];
  loginOtpHash?: string;
  loginOtpExpiresAt?: Date;
  loginOtpAttempts?: number;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
  fullName(): string;
}

const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    firstName: {
      type: String,
      required: true,
      trim: true,
    },
    lastName: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ['admin', 'manager', 'lead', 'employee'],
      default: 'employee',
      index: true,
    },
    title: {
      type: String,
      default: 'Team Member',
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
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Department',
      index: true,
    },
    managerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    avatar: {
      type: String,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    passwordChangedAt: {
      type: Date,
    },
    workingHoursPerDay: {
      type: Number,
      default: 8.5,
      min: 1,
      max: 16,
    },
    isAvailableForDoubts: {
      type: Boolean,
      default: true,
    },
    mentorRecognitionPoints: {
      type: Number,
      default: 0,
    },
    mentorNpsScore: {
      type: Number,
      default: 0,
    },
    mentorAvgRating: {
      type: Number,
      default: 0,
    },
    doubtSessionsCompleted: {
      type: Number,
      default: 0,
    },
    doubtPromoterCount: {
      type: Number,
      default: 0,
    },
    doubtPassiveCount: {
      type: Number,
      default: 0,
    },
    doubtDetractorCount: {
      type: Number,
      default: 0,
    },
    refreshTokens: {
      type: [String],
      default: [],
      select: false,
    },
    loginOtpHash: {
      type: String,
      select: false,
    },
    loginOtpExpiresAt: {
      type: Date,
      select: false,
    },
    loginOtpAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_, ret: any) => {
        delete ret.password;
        delete ret.refreshTokens;
        delete ret.loginOtpHash;
        delete ret.loginOtpExpiresAt;
        delete ret.loginOtpAttempts;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        return ret;
      },
    },
  }
);

// Virtual full name
UserSchema.virtual('fullName').get(function (this: IUser) {
  return `${this.firstName} ${this.lastName}`.trim();
});

// Pre-save password hash
UserSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) return next();
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err: any) {
    next(err);
  }
});

// Instance method to compare password
UserSchema.methods.comparePassword = async function (candidate: string): Promise<boolean> {
  if (!this.password) return false;
  return bcrypt.compare(candidate, this.password);
};

export const User = mongoose.model<IUser>('User', UserSchema);
