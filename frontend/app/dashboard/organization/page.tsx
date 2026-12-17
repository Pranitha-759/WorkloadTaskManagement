'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  MapPin,
  Users,
  ChevronRight,
  Shield,
  Briefcase,
  Layers,
  Search,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Globe,
  UserPlus,
} from 'lucide-react';
import { api } from '../../../services/api';
import { useAuthStore } from '../../../store/useAuthStore';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { UserAvatar } from '../../../components/ui/UserAvatar';
import { CreateUserModal } from '../../../components/admin/CreateUserModal';
import { TeamHierarchyTree } from '../../../components/organization/TeamHierarchyTree';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../../components/ui/dialog';

export default function OrganizationPage() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'admin';
  const [centresSummary, setCentresSummary] = useState<any[]>([]);
  const [hierarchy, setHierarchy] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal states
  const [selectedBranch, setSelectedBranch] = useState<any | null>(null);
  const [branchSearch, setBranchSearch] = useState('');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState('all');
  const [isAddBranchOpen, setIsAddBranchOpen] = useState(false);
  const [isAddDeptOpen, setIsAddDeptOpen] = useState(false);
  const [isAddTeamOpen, setIsAddTeamOpen] = useState(false);
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<string | null>(null);
  const [newDeptData, setNewDeptData] = useState({ name: '', centreId: '', description: '' });
  const [isSubmittingDept, setIsSubmittingDept] = useState(false);
  const [newTeamData, setNewTeamData] = useState({ name: '', centreId: '', departmentId: '', leadId: '', description: '' });
  const [isSubmittingTeam, setIsSubmittingTeam] = useState(false);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [newBranchData, setNewBranchData] = useState({
    name: '',
    code: '',
    city: '',
    country: '',
    address: '',
    timezone: 'UTC',
  });
  const [isSubmittingBranch, setIsSubmittingBranch] = useState(false);

  const [mounted, setMounted] = useState(false);

  const fetchAllData = () => {
    setIsLoading(true);
    Promise.all([
      api.get('/centres/summary').then((res: any) => res.success && setCentresSummary(res.data || [])),
      api.get('/hierarchy').then((res: any) => res.success && setHierarchy(res.data)),
      api.get('/departments').then((res: any) => res.success && setDepartmentsList(res.data || [])),
      api.get('/users').then((res: any) => res.success && setEmployees(res.data || [])),
    ])
      .catch((err) => console.error(err))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    setMounted(true);
    fetchAllData();
  }, []);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchData.name || !newBranchData.city || !newBranchData.country) return;
    setIsSubmittingBranch(true);
    try {
      const res: any = await api.post('/centres', {
        ...newBranchData,
        code: newBranchData.code || newBranchData.name.substring(0, 3).toUpperCase(),
        location: `${newBranchData.city}, ${newBranchData.country}`,
      });
      if (res.success) {
        setIsAddBranchOpen(false);
        setNewBranchData({ name: '', code: '', city: '', country: '', address: '', timezone: 'UTC' });
        fetchAllData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to create branch');
    } finally {
      setIsSubmittingBranch(false);
    }
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptData.name || !newDeptData.centreId) return;
    setIsSubmittingDept(true);
    try {
      const res: any = await api.post('/departments', newDeptData);
      if (res.success) {
        setIsAddDeptOpen(false);
        setNewDeptData({ name: '', centreId: '', description: '' });
        setCreatedBanner(`Created department "${res.data?.name}".`);
        setTimeout(() => setCreatedBanner(null), 5000);
        fetchAllData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to create department');
    } finally {
      setIsSubmittingDept(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamData.name || !newTeamData.departmentId) return;
    const deptObj = departmentsList.find((d) => d._id === newTeamData.departmentId);
    const resolvedCentreId =
      newTeamData.centreId || deptObj?.centreId?._id || deptObj?.centreId || centresSummary[0]?._id;
    setIsSubmittingTeam(true);
    try {
      const res: any = await api.post('/teams', {
        name: newTeamData.name,
        departmentId: newTeamData.departmentId,
        centreId: resolvedCentreId,
        leadId: newTeamData.leadId || undefined,
        description: newTeamData.description || undefined,
      });
      if (res.success) {
        setIsAddTeamOpen(false);
        setNewTeamData({ name: '', centreId: '', departmentId: '', leadId: '', description: '' });
        setCreatedBanner(`Created operational team "${res.data?.name}".`);
        setTimeout(() => setCreatedBanner(null), 5000);
        fetchAllData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to create team');
    } finally {
      setIsSubmittingTeam(false);
    }
  };

  if (!mounted || isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
      </div>
    );
  }

  // Filter employees within the selected branch modal
  const branchEmployees = selectedBranch?.employees || [];
  const filteredBranchEmployees = branchEmployees.filter((emp: any) => {
    const matchesSearch =
      emp.fullName?.toLowerCase().includes(branchSearch.toLowerCase()) ||
      emp.email?.toLowerCase().includes(branchSearch.toLowerCase()) ||
      emp.title?.toLowerCase().includes(branchSearch.toLowerCase());
    const matchesDept =
      selectedDeptFilter === 'all' ||
      emp.departmentName?.toLowerCase() === selectedDeptFilter.toLowerCase();
    return matchesSearch && matchesDept;
  });

  const uniqueDeptsInBranch = Array.from(
    new Set(branchEmployees.map((e: any) => e.departmentName).filter(Boolean))
  );

  const centresTree = hierarchy?.centres || [];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">
            Branches &amp; Organization
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Regional delivery centres, departmental capacity, and employee directory
          </p>
        </div>
        {(isAdmin || user?.role === 'manager' || user?.role === 'visitor') && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="teal"
              onClick={() => setIsAddBranchOpen(true)}
              className="gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Branch</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setNewDeptData((prev) => ({
                  ...prev,
                  centreId: prev.centreId || centresSummary[0]?._id || '',
                }));
                setIsAddDeptOpen(true);
              }}
              className="gap-1.5 text-xs"
            >
              <Layers className="h-3.5 w-3.5 text-blue-600" />
              <span>Add Department</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setNewTeamData((prev) => ({
                  ...prev,
                  departmentId: prev.departmentId || departmentsList[0]?._id || '',
                }));
                setIsAddTeamOpen(true);
              }}
              className="gap-1.5 text-xs"
            >
              <Users className="h-3.5 w-3.5 text-teal-600" />
              <span>Add Team</span>
            </Button>
            {isAdmin ? (
              <Button
                size="sm"
                variant="success"
                onClick={() => setIsCreateUserOpen(true)}
                className="gap-1.5 text-xs"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Create Profile</span>
              </Button>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-amber-50 border border-amber-200 text-amber-800 rounded-md"
                title="Only Admins can create user profiles"
              >
                <Shield className="h-3.5 w-3.5" />
                Create Profile (Admin Only)
              </span>
            )}
          </div>
        )}
      </div>

      {createdBanner && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md text-xs font-medium ws-fade-rise">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{createdBanner}</span>
        </div>
      )}

      {/* FEATURE 4: Interactive Branch Locations Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-slate-700" />
            <h2 className="text-sm font-semibold text-slate-900">Delivery Centres</h2>
          </div>
          <span className="text-xs text-slate-500">
            Select a branch to view workforce and utilization
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {centresSummary.map((centre, idx) => (
            <div
              key={centre._id}
              onClick={() => {
                setSelectedBranch(centre);
                setBranchSearch('');
                setSelectedDeptFilter('all');
              }}
              style={{ animationDelay: `${Math.min(idx * 45, 240)}ms` }}
              className="group cursor-pointer rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300 ws-interactive-card ws-fade-rise"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center border border-slate-200">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900 group-hover:text-secondary transition-colors text-sm">
                        {centre.name}
                      </h3>
                      {centre.code && (
                        <span className="text-[10px] uppercase font-bold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                          {centre.code}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                      <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                      <span>{centre.city ? `${centre.city}, ${centre.country}` : centre.location || 'Global'}</span>
                      {centre.timezone && (
                        <span className="text-[11px] text-slate-400">({centre.timezone})</span>
                      )}
                    </div>
                    {centre.headId?.firstName && (
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#2563EB] mt-1">
                        <span>
                          Branch Manager: {centre.headId.firstName} {centre.headId.lastName}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <Badge variant="secondary" className="px-2.5 py-1 text-[11px] font-bold">
                  {centre.totalEmployees} Employees
                </Badge>
              </div>

              {/* Branch Quick Stats */}
              <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-[#E2E8F0] text-center">
                <div className="bg-[#F5F7FA] p-2.5 rounded-md">
                  <span className="text-[11px] font-medium text-[#64748B] block">Assigned Staff</span>
                  <span className="text-base font-semibold tabular-nums text-[#172033] block mt-0.5">
                    {centre.totalEmployees}
                  </span>
                </div>
                <div className="bg-[#F5F7FA] p-2.5 rounded-md">
                  <span className="text-[11px] font-medium text-[#64748B] block">Active Tasks</span>
                  <span className="text-base font-semibold tabular-nums text-[#2563EB] block mt-0.5">
                    {centre.totalActiveTasks}
                  </span>
                </div>
                <div className="bg-slate-50/70 p-2 rounded-lg">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Avg Utilization</span>
                  <span className="text-base font-extrabold text-blue-700 block mt-0.5">
                    {centre.avgUtilization}%
                  </span>
                </div>
              </div>

              {/* Progress utilization bar */}
              <div className="mt-3.5">
                <div className="flex justify-between items-center text-[11px] text-slate-500 mb-1">
                  <span>Branch Capacity Utilization</span>
                  <span className="font-semibold">{centre.avgUtilization}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full ws-bar-fill ${
                      centre.avgUtilization > 85
                        ? 'bg-danger'
                        : centre.avgUtilization > 65
                        ? 'bg-secondary'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(centre.avgUtilization, 100)}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs text-secondary font-semibold pt-2 border-t border-slate-100/60">
                <span>Click to view assigned workforce ({centre.totalEmployees})</span>
                <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* MODAL: Branch Assigned Employees Drawer */}
      <Dialog
        open={!!selectedBranch}
        onOpenChange={(open) => !open && setSelectedBranch(null)}
        maxWidthClassName="max-w-5xl"
      >
        <DialogHeader>
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-secondary" />
            <DialogTitle>
              {selectedBranch?.name} &mdash; Assigned Workforce ({selectedBranch?.totalEmployees || 0})
            </DialogTitle>
          </div>
          <DialogDescription>
            {selectedBranch?.city ? `${selectedBranch?.city}, ${selectedBranch?.country}` : selectedBranch?.location} &bull; {selectedBranch?.timezone} &bull; {selectedBranch?.totalActiveTasks} Active Tasks in Flight
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-3">
          {/* Search & Dept Filters */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <Input
                placeholder="Search assigned employees by name, title, or email..."
                value={branchSearch}
                onChange={(e) => setBranchSearch(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
            <div className="flex gap-1 overflow-x-auto pb-1">
              <button
                onClick={() => setSelectedDeptFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedDeptFilter === 'all'
                    ? 'bg-secondary text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({branchEmployees.length})
              </button>
              {uniqueDeptsInBranch.map((deptName: any) => {
                const count = branchEmployees.filter((e: any) => e.departmentName === deptName).length;
                return (
                  <button
                    key={deptName}
                    onClick={() => setSelectedDeptFilter(deptName)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      selectedDeptFilter === deptName
                        ? 'bg-secondary text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {deptName} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Employees List */}
          <div className="border border-slate-200 rounded-xl overflow-x-auto overflow-y-auto max-h-[52vh]">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
                  <th className="px-3 py-2.5">Employee</th>
                  <th className="px-3 py-2.5">Role &amp; Title</th>
                  <th className="px-3 py-2.5">Department</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Active Tasks</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Utilization</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBranchEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center p-8 text-slate-400">
                      No employees matched your filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredBranchEmployees.map((emp: any) => (
                    <tr key={emp._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar src={emp.avatar} name={emp.fullName} size="sm" />
                          <div>
                            <span className="font-bold text-slate-900 block">{emp.fullName}</span>
                            <span className="text-[10px] text-slate-400 block">{emp.email}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-800 block">{emp.title || 'Engineer'}</span>
                        <span className="capitalize text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded font-semibold inline-block">
                          {emp.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 font-medium">
                        {emp.departmentName}
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <Badge
                          variant={emp.activeTasksCount > 0 ? 'secondary' : 'outline'}
                          className="font-bold text-[11px] whitespace-nowrap"
                        >
                          {emp.activeTasksCount === 1 ? '1 task' : `${emp.activeTasksCount} tasks`}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center">
                          <span className="font-bold text-slate-900 text-xs">{emp.utilization}%</span>
                          <span className="text-[10px] text-slate-400">
                            {emp.plannedHours}h / {emp.weeklyCapacity}h
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                            emp.status === 'Overloaded'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : emp.status === 'Near Capacity'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {emp.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter className="flex items-center justify-between border-t border-slate-100 pt-3">
          <span className="text-xs text-slate-500 font-medium">
            Showing {filteredBranchEmployees.length} of {branchEmployees.length} assigned employees
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              href={`/dashboard/tasks?branch=${selectedBranch?._id}`}
            >
              Inspect Tasks on Board
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setSelectedBranch(null)}>
              Done
            </Button>
          </div>
        </DialogFooter>
      </Dialog>

      {/* MODAL: Register New Branch Location */}
      <Dialog open={isAddBranchOpen} onOpenChange={setIsAddBranchOpen}>
        <DialogHeader>
          <DialogTitle>Register New Regional Branch Location</DialogTitle>
          <DialogDescription>
            Add a new delivery centre or branch office to organize enterprise resources and workloads.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreateBranch} className="space-y-3 py-3 text-xs">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Branch Name *</label>
            <Input
              value={newBranchData.name}
              onChange={(e) => setNewBranchData({ ...newBranchData, name: e.target.value })}
              placeholder="e.g. European Technology Centre"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Branch Code</label>
              <Input
                value={newBranchData.code}
                onChange={(e) => setNewBranchData({ ...newBranchData, code: e.target.value })}
                placeholder="e.g. EU-LON"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Timezone</label>
              <Input
                value={newBranchData.timezone}
                onChange={(e) => setNewBranchData({ ...newBranchData, timezone: e.target.value })}
                placeholder="e.g. Europe/London"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">City *</label>
              <Input
                value={newBranchData.city}
                onChange={(e) => setNewBranchData({ ...newBranchData, city: e.target.value })}
                placeholder="e.g. London"
                required
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Country *</label>
              <Input
                value={newBranchData.country}
                onChange={(e) => setNewBranchData({ ...newBranchData, country: e.target.value })}
                placeholder="e.g. United Kingdom"
                required
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Address</label>
            <Input
              value={newBranchData.address}
              onChange={(e) => setNewBranchData({ ...newBranchData, address: e.target.value })}
              placeholder="e.g. 100 Liverpool St, London EC2M 2AT"
            />
          </div>

          <DialogFooter className="pt-4">
            <Button type="button" variant="ghost" onClick={() => setIsAddBranchOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="default" disabled={isSubmittingBranch}>
              {isSubmittingBranch ? 'Registering...' : 'Register Branch'}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      <TeamHierarchyTree />

      {/* Interactive Organizational Tree */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-slate-700" />
          <h2 className="text-base font-bold text-slate-900">Functional Departments & Operational Teams Hierarchy</h2>
        </div>

        {centresTree.map((centre: any) => (
          <Card key={centre._id} className="shadow-subtle border-slate-200 overflow-hidden">
            <CardHeader className="bg-slate-50 border-b border-slate-200 py-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-blue-100 text-secondary">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">{centre.name}</h3>
                    <span className="text-[11px] text-slate-500">{centre.location}</span>
                  </div>
                </div>
                <Badge variant="outline">{centre.departments?.length || 0} Departments</Badge>
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {centre.departments?.map((dept: any) => (
                  <div
                    key={dept._id}
                    className="p-4 rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-teal-600" />
                        <h4 className="font-bold text-xs text-slate-900">{dept.name}</h4>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-400">
                        {dept.directMembers?.length || 0} Members
                      </span>
                    </div>

                    {/* Teams in department */}
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Operational Teams
                      </p>
                      <div className="space-y-1">
                        {dept.teams?.map((team: any) => (
                          <div
                            key={team._id}
                            className="flex items-center justify-between p-2 rounded-lg bg-slate-50 text-xs"
                          >
                            <span className="font-semibold text-slate-800">{team.name}</span>
                            <span className="text-[11px] font-medium text-slate-500">
                              {team.members?.length || 0} alloc
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Complete Employee Directory */}
      <Card className="shadow-subtle border-slate-200 overflow-hidden">
        <CardHeader className="border-b border-slate-100 pb-3">
          <CardTitle className="text-base font-bold text-slate-900">
            Enterprise Workforce Directory ({employees.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Branch Location</th>
                <th className="px-4 py-3">Standard Shift</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((emp) => (
                <tr key={emp._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        src={emp.avatar}
                        name={`${emp.firstName || ''} ${emp.lastName || ''}`.trim()}
                        size="sm"
                      />
                      <div>
                        <span>{`${emp.firstName || ''} ${emp.lastName || ''}`.trim()}</span>
                        <span className="text-[10px] text-slate-400 block">{emp.email}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{emp.title}</td>
                  <td className="px-4 py-3">
                    <span className="capitalize font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[10px]">
                      {emp.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{emp.departmentId?.name || 'General'}</td>
                  <td className="px-4 py-3 text-slate-600 font-medium">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-rose-500" />
                      {emp.centreId?.name || 'Global'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{emp.workingHoursPerDay || 8.5} hrs / day</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <CreateUserModal
        open={isCreateUserOpen}
        onOpenChange={setIsCreateUserOpen}
        onUserCreated={(created) => {
          setCreatedBanner(
            `Created ${created.role} profile for ${created.firstName} ${created.lastName}. Credentials emailed to ${created.credentialsEmailTo || created.email}; strong password setup required on first sign-in.`
          );
          setTimeout(() => setCreatedBanner(null), 7000);
          fetchAllData();
        }}
      />

      {/* MODAL: Create Department */}
      <Dialog open={isAddDeptOpen} onOpenChange={setIsAddDeptOpen}>
        <DialogHeader>
          <DialogTitle>Create Functional Department</DialogTitle>
          <DialogDescription>
            Add a department under a regional delivery centre to organize teams and capacity metrics.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreateDepartment} className="space-y-3 py-3 text-xs">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Department Name *</label>
            <Input
              value={newDeptData.name}
              onChange={(e) => setNewDeptData({ ...newDeptData, name: e.target.value })}
              placeholder="e.g. Data Platform & AI"
              required
            />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Delivery Centre *</label>
            <select
              value={newDeptData.centreId}
              onChange={(e) => setNewDeptData({ ...newDeptData, centreId: e.target.value })}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs bg-white text-slate-900"
              required
            >
              <option value="" disabled>Select branch centre...</option>
              {centresSummary.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Description (Optional)</label>
            <Input
              value={newDeptData.description}
              onChange={(e) => setNewDeptData({ ...newDeptData, description: e.target.value })}
              placeholder="Department mandate or engineering focus"
            />
          </div>
          <DialogFooter className="pt-3">
            <Button type="button" variant="ghost" onClick={() => setIsAddDeptOpen(false)}>Cancel</Button>
            <Button type="submit" variant="default" isLoading={isSubmittingDept}>Create Department</Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* MODAL: Create Operational Team */}
      <Dialog open={isAddTeamOpen} onOpenChange={setIsAddTeamOpen}>
        <DialogHeader>
          <DialogTitle>Create Operational Team</DialogTitle>
          <DialogDescription>
            Create a cross-functional team inside a department with an optional Team Lead.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreateTeam} className="space-y-3 py-3 text-xs">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Team Name *</label>
            <Input
              value={newTeamData.name}
              onChange={(e) => setNewTeamData({ ...newTeamData, name: e.target.value })}
              placeholder="e.g. Core Infrastructure Pod"
              required
            />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Parent Department *</label>
            <select
              value={newTeamData.departmentId}
              onChange={(e) => setNewTeamData({ ...newTeamData, departmentId: e.target.value })}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs bg-white text-slate-900"
              required
            >
              <option value="" disabled>Select department...</option>
              {departmentsList.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Team Lead (Optional)</label>
            <select
              value={newTeamData.leadId}
              onChange={(e) => setNewTeamData({ ...newTeamData, leadId: e.target.value })}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs bg-white text-slate-900"
            >
              <option value="">Assign later</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.firstName} {emp.lastName} ({emp.role})
                </option>
              ))}
            </select>
          </div>
          <DialogFooter className="pt-3">
            <Button type="button" variant="ghost" onClick={() => setIsAddTeamOpen(false)}>Cancel</Button>
            <Button type="submit" variant="teal" isLoading={isSubmittingTeam}>Create Team</Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
