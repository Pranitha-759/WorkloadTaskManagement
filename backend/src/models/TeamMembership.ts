import mongoose, { Schema, Document } from 'mongoose';

export type TeamRole = 'lead' | 'member' | 'specialist';

export interface ITeamMembership extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  teamId: mongoose.Types.ObjectId;
  roleInTeam: TeamRole;
  allocationPercentage: number; // e.g. 100%, or 50% across two teams
  isActive: boolean;
  joinedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const TeamMembershipSchema = new Schema<ITeamMembership>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
      index: true,
    },
    roleInTeam: {
      type: String,
      enum: ['lead', 'member', 'specialist'],
      default: 'member',
    },
    allocationPercentage: {
      type: Number,
      default: 100,
      min: 1,
      max: 100,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Prevent duplicate membership for same user in same team
TeamMembershipSchema.index({ userId: 1, teamId: 1 }, { unique: true });

export const TeamMembership = mongoose.model<ITeamMembership>('TeamMembership', TeamMembershipSchema);

