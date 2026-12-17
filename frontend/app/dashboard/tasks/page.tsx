'use client';

import React from 'react';
import { KanbanBoard } from '../../../components/kanban/KanbanBoard';

export default function TasksPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">Task Board</h1>
        <p className="text-[13px] text-[#64748B] mt-0.5">
          Track task stages, team member workload, kanban lanes, and execution lists
        </p>
      </div>

      <KanbanBoard />
    </div>
  );
}

