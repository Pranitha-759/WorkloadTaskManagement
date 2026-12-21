export type UserRole = 'admin' | 'manager' | 'lead' | 'employee' | 'visitor';

export interface User {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName?: string;
  role: UserRole;
  title: string;
  avatar?: string;
  departmentId?: any;
  centreId?: any;
  organizationId?: any;
  workingHoursPerDay?: number;
  phone?: string;
  isActive: boolean;
  isVisitor?: boolean;
  isDemoEvaluator?: boolean;
  mustChangePassword?: boolean;
  passwordChangedAt?: string;
}

export type TaskStatus =
  | 'backlog'
  | 'todo'
  | 'in_progress'
  | 'under_review'
  | 'blocked'
  | 'completed'
  | 'cancelled';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface StageComment {
  _id?: string;
  userId: any;
  text: string;
  imageUrl?: string;
  reasonType?: 'update' | 'delay' | 'blocker';
  createdAt: string;
}

export interface TaskStage {
  _id?: string;
  title: string;
  order: number;
  status: 'pending' | 'submitted' | 'completed';
  assignee?: any;
  stakeholderRole?: string;
  submittedAt?: string;
  submittedBy?: any;
  submittedRole?: string;
  submissionNote?: string;
  submittedAttachment?: {
    name: string;
    url: string;
    mimeType?: string;
    fileType?: 'pdf' | 'excel' | 'image' | 'other';
    size?: number;
  };
  completedAt?: string;
  completedBy?: any;
  comments?: StageComment[];
}

export interface TaskStageSummary {
  totalStages: number;
  completedStages: number;
  submittedStages?: number;
  pendingStages: number;
  lastCompletedStage: string | null;
  nextPendingStage: string | null;
  pendingStageTitles: string[];
  percentage: number;
}

export interface Task {
  _id: string;
  title: string;
  key: string;
  description?: string;
  project: any;
  department: any;
  team?: any;
  assignee?: User;
  creator: User;
  requiredSkills: { skillId: any; minProficiency: number }[];
  priority: TaskPriority;
  status: TaskStatus;
  estimatedHours: number;
  remainingHours: number;
  actualHours: number;
  stages?: TaskStage[];
  stageSummary?: TaskStageSummary;
  progress?: number;
  startDate: string;
  dueDate: string;
  completedAt?: string;
  comments?: { _id: string; userId: any; text: string; createdAt: string }[];
  activityHistory?: { action: string; performedBy: any; timestamp: string; details?: string }[];
  createdAt: string;
  updatedAt: string;
}

export type WorkloadLevel = 'underutilized' | 'balanced' | 'near_capacity' | 'overloaded';

export interface WorkloadCell {
  date: string;
  dayOfWeek: number;
  scheduledHours: number;
  availableCapacityHours: number;
  plannedHours: number;
  utilizationPercentage: number;
  workloadLevel: WorkloadLevel;
  holiday?: string;
  leave?: string;
  tasksCount: number;
  tasks: {
    _id: string;
    title: string;
    key: string;
    priority: string;
    status: string;
    dueDate: string;
  }[];
}

export interface HeatmapRow {
  employeeId: string;
  employeeName: string;
  avatar?: string;
  title: string;
  departmentName?: string;
  weeklyAverageUtilization: number;
  workloadLevel: WorkloadLevel;
  cells: WorkloadCell[];
}

export interface SmartRecommendation {
  employeeId: string;
  employeeName: string;
  email: string;
  title: string;
  teamId?: string;
  teamName?: string;
  managerId?: string;
  managerName?: string;
  specialization?: string;
  avatar?: string;
  matchedSkills: {
    skillName: string;
    requiredProficiency: number;
    employeeProficiency: number;
  }[];
  skillMatchPercentage: number;
  currentUtilization: number;
  availableHours: number;
  postAssignmentUtilization: number;
  scores: {
    skillMatchScore: number;
    capacityScore: number;
    availabilityScore: number;
    prioritySuitability: number;
    compositeScore: number;
  };
  rank: number;
  explanation: string;
  isOverCapacityRisk: boolean;
}

export interface TimesheetEntry {
  _id: string;
  employeeId: any;
  taskId: any;
  projectId: any;
  date: string;
  hoursLogged: number;
  description: string;
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  approvedBy?: any;
  approvalComment?: string;
  submittedAt?: string;
  approvedAt?: string;
}

export interface LeaveRequest {
  _id: string;
  employeeId: any;
  organizationId: string;
  startDate: string;
  endDate: string;
  leaveType: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  totalDays: number;
  totalHours: number;
  reviewedBy?: any;
  reviewComment?: string;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  recipientId: string;
  type:
    | 'task_assigned'
    | 'task_completed'
    | 'announcement'
    | 'over_capacity'
    | 'workload_threshold'
    | 'deadline_risk'
    | 'leave_status'
    | 'timesheet_status'
    | 'system'
    | string;
  title: string;
  message: string;
  entityId?: string;
  entityType?: 'task' | 'leave' | 'timesheet' | 'user' | 'announcement' | string;
  metadata?: {
    category?: string;
    postedByName?: string;
    postedByRole?: string;
    [key: string]: any;
  };
  isRead: boolean;
  createdAt: string;
}

