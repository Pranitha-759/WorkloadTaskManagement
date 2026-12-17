'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  UserPlus,
  User as UserIcon,
  Mail,
  Lock,
  Briefcase,
  Building2,
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../services/api';
import { UserRole } from '../../types';
import { generateStrongTempPassword } from '../../utils/passwordPolicy';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../ui/dialog';
import { SkillTagPicker } from '../skills/SkillTagPicker';

const ROLE_OPTIONS: {
  id: UserRole;
  label: string;
  desc: string;
  defaultTitle: string;
}[] = [
  { id: 'employee', label: 'Employee', desc: 'Tasks & timesheets', defaultTitle: 'Software Engineer' },
  { id: 'lead', label: 'Team Lead', desc: 'Sprint & blockers', defaultTitle: 'Team Lead' },
  { id: 'manager', label: 'Manager', desc: 'Capacity & reviews', defaultTitle: 'Engineering Manager' },
  { id: 'admin', label: 'Admin', desc: 'Org & user control', defaultTitle: 'System Administrator' },
];

interface CreateUserModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUserCreated?: (createdUser: any) => void;
}

export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  open,
  onOpenChange,
  onUserCreated,
}) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('employee');
  const [title, setTitle] = useState('');
  const [centreId, setCentreId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [workingHoursPerDay, setWorkingHoursPerDay] = useState(8.5);
  const [showInitialPass, setShowInitialPass] = useState(false);

  const [centres, setCentres] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    Promise.all([
      api.get('/centres').then((res: any) => res.success && setCentres(res.data || [])),
      api.get('/departments').then((res: any) => res.success && setDepartments(res.data || [])),
      api.get('/skills').then((res: any) => res.success && setSkills(res.data || [])),
    ]).catch(() => null);
  }, [open]);

  const filteredDepartments = useMemo(() => {
    if (!centreId) return departments;
    const matched = departments.filter(
      (d) => (d.centreId?._id || d.centreId) === centreId
    );
    return matched.length > 0 ? matched : departments;
  }, [departments, centreId]);

  const resetForm = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setPassword('');
    setRole('employee');
    setTitle('');
    setCentreId('');
    setDepartmentId('');
    setWorkingHoursPerDay(8.5);
    setSelectedSkillIds([]);
    setError(null);
  };

  const toggleSkill = (skillId: string) => {
    setSelectedSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const res: any = await api.post('/users', {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        role,
        title: title.trim() || ROLE_OPTIONS.find((r) => r.id === role)?.defaultTitle,
        centreId: centreId || undefined,
        departmentId: departmentId || undefined,
        workingHoursPerDay: Number(workingHoursPerDay) || 8.5,
        skillIds: selectedSkillIds.length > 0 ? selectedSkillIds : undefined,
      });

      if (res.success && res.data) {
        onUserCreated?.(res.data);
        resetForm();
        onOpenChange(false);
      } else {
        setError(res.message || 'Unable to create profile');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to provision user profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-md bg-blue-50 border border-blue-200 text-blue-700">
            <UserPlus className="h-4 w-4" />
          </div>
          <div>
            <DialogTitle>Create Workforce Profile</DialogTitle>
            <DialogDescription>
              Provision an Employee, Team Lead, Manager, or Admin account with OTP sign-in access.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4 py-4 text-xs">
        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-md">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="font-medium text-slate-700 block mb-1.5">Assign Role *</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ROLE_OPTIONS.map((r) => {
              const selected = role === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRole(r.id)}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-slate-800'
                  }`}
                >
                  <div className="font-semibold text-xs">{r.label}</div>
                  <div className={`text-[10px] mt-0.5 leading-tight ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                    {r.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-medium text-slate-700 block mb-1">First Name *</label>
            <div className="relative">
              <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                type="text"
                placeholder="Aarav"
                className="pl-8"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <label className="font-medium text-slate-700 block mb-1">Last Name *</label>
            <Input
              type="text"
              placeholder="Patel"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="font-medium text-slate-700 block mb-1">Job Title</label>
            <div className="relative">
              <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                type="text"
                placeholder={ROLE_OPTIONS.find((r) => r.id === role)?.defaultTitle}
                className="pl-8"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="font-medium text-slate-700 block mb-1">Daily Shift (hrs)</label>
            <Input
              type="number"
              min={1}
              max={16}
              step={0.5}
              value={workingHoursPerDay}
              onChange={(e) => setWorkingHoursPerDay(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-medium text-slate-700 block mb-1">Branch Location</label>
            <div className="relative">
              <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
              <select
                value={centreId}
                onChange={(e) => {
                  setCentreId(e.target.value);
                  setDepartmentId('');
                }}
                className="w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-400"
              >
                <option value="">Default Branch</option>
                {centres.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="font-medium text-slate-700 block mb-1">Department</label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-400"
            >
              <option value="">Default Department</option>
              {filteredDepartments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-medium text-slate-700 block mb-1">Corporate Email *</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                type="email"
                placeholder="name@worksphere.io"
                className="pl-8"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-medium text-slate-700">Temporary Password *</label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateStrongTempPassword());
                  setShowInitialPass(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                Generate
              </button>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                type={showInitialPass ? 'text' : 'password'}
                placeholder="Set temporary password"
                className="pl-8 pr-8"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowInitialPass((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Toggle password visibility"
              >
                {showInitialPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {(role === 'employee' || role === 'lead') && skills.length > 0 && (
          <SkillTagPicker
            skills={skills}
            selectedIds={selectedSkillIds}
            onToggle={toggleSkill}
            onSkillCreated={(newSkill) =>
              setSkills((prev) => (prev.some((x) => x._id === newSkill._id) ? prev : [...prev, newSkill]))
            }
            label="Employee Skills (Optional — Used for Smart Task Matching)"
            allowCustomCreate={true}
            maxHeightClass="max-h-28"
          />
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="default" isLoading={isSubmitting}>
            Create {ROLE_OPTIONS.find((r) => r.id === role)?.label} Profile
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
};
