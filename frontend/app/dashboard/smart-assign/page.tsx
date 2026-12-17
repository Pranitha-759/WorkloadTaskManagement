'use client';

import React, { useState, useEffect } from 'react';
import { Sliders, CheckCircle2, UserCheck, AlertTriangle, ArrowRight, Award } from 'lucide-react';
import { api } from '../../../services/api';
import { Task, SmartRecommendation } from '../../../types';
import { Button } from '../../../components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { SmartAssignModal } from '../../../components/smart-assign/SmartAssignModal';

export default function SmartAssignPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const fetchTasks = async () => {
    try {
      setIsLoading(true);
      const res: any = await api.get('/tasks');
      if (res.success) {
        setTasks(res.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const unassignedTasks = tasks.filter((t) => !t.assignee);
  const assignedTasks = tasks.filter((t) => t.assignee);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">
            Task Assignment
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            4-factor allocation model evaluating Skill Match (40%), Capacity (35%), Availability (15%), and Priority (10%)
          </p>
        </div>
      </div>

      {/* Formula Explanation Card */}
      <Card className="border-slate-200 bg-slate-50 p-5">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-slate-900 font-medium text-xs">
              <Sliders className="h-4 w-4 text-slate-700" />
              <span>Multi-Factor Scoring Model</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Every candidate is scored based on requirements and real-time workload:
              <span className="font-mono text-[11px] text-slate-800 block mt-1">
                Score = (Skill Match × 0.40) + (Capacity Score × 0.35) + (Availability Score × 0.15) + (Priority Suitability × 0.10)
              </span>
            </p>
          </div>
          <div className="shrink-0 p-3 bg-white rounded-md border border-slate-200 text-center min-w-[120px]">
            <span className="text-[11px] font-medium text-slate-500 block">Unassigned</span>
            <span className="text-xl font-semibold text-slate-900 mt-0.5 block tabular-nums">{unassignedTasks.length}</span>
          </div>
        </div>
      </Card>

      {/* Unassigned Tasks Ready for Smart Assignment */}
      <Card className="border-slate-200 overflow-hidden">
        <CardHeader className="border-b border-slate-100 pb-3">
          <CardTitle className="text-sm font-semibold text-slate-900">
            Tasks Awaiting Assignment ({unassignedTasks.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Task Title</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Estimated Hours</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {unassignedTasks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-500 mb-2" />
                    All tasks are currently assigned! You can re-evaluate assigned tasks below.
                  </td>
                </tr>
              ) : (
                unassignedTasks.map((task) => (
                  <tr key={task._id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-4 py-3 font-extrabold text-secondary">{task.key}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 max-w-sm truncate">{task.title}</td>
                    <td className="px-4 py-3">
                      <Badge variant={task.priority === 'critical' ? 'danger' : 'warning'} className="capitalize">
                        {task.priority}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">{task.estimatedHours} hrs</td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(task.dueDate).toISOString().split('T')[0]}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="teal"
                        onClick={() => {
                          setSelectedTask(task);
                          setModalOpen(true);
                        }}
                        className="gap-1.5 shadow-xs font-semibold"
                      >
                        <Sliders className="h-3.5 w-3.5" />
                        Recommend Assignee
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Smart Assign Modal */}
      <SmartAssignModal
        task={selectedTask}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onAssignmentSuccess={() => {
          fetchTasks();
          setSelectedTask(null);
        }}
      />
    </div>
  );
}

