import mongoose, { Schema, Document } from 'mongoose';

export interface IEmployeeSkill extends Document {
  _id: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  skillId: mongoose.Types.ObjectId;
  proficiency: number; // 1 to 5
  yearsOfExperience: number;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const EmployeeSkillSchema = new Schema<IEmployeeSkill>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    skillId: {
      type: Schema.Types.ObjectId,
      ref: 'Skill',
      required: true,
      index: true,
    },
    proficiency: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      default: 3,
    },
    yearsOfExperience: {
      type: Number,
      default: 1,
      min: 0,
    },
    isPrimary: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

EmployeeSkillSchema.index({ employeeId: 1, skillId: 1 }, { unique: true });

export const EmployeeSkill = mongoose.model<IEmployeeSkill>('EmployeeSkill', EmployeeSkillSchema);

