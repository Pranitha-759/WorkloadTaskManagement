export type RoleSpecialization =
  | 'data_analytics'
  | 'ai_ml'
  | 'exam_operations'
  | 'qa'
  | 'devops_cloud'
  | 'product_design'
  | 'engineering';

const SPECIALIZATION_LABELS: Record<RoleSpecialization, string> = {
  data_analytics: 'Data Analyst Team',
  ai_ml: 'AI & ML Engineering Team',
  exam_operations: 'Exam & Operations Team',
  qa: 'Quality Assurance Team',
  devops_cloud: 'Cloud & DevOps Team',
  product_design: 'Product & Design Team',
  engineering: 'Engineering Team',
};

export function classifySpecialization(
  title?: string,
  departmentName?: string
): RoleSpecialization {
  const t = String(title || '').toLowerCase();
  const d = String(departmentName || '').toLowerCase();

  // Check explicit role/title specialization first (most specific wins)
  if (
    /\b(data\s*analyst|data\s*engineer|data\s*scientist|business\s*analyst|bi\s*analyst|bi\s*developer|power\s*bi|tableau|analytics)\b/.test(
      t
    )
  ) {
    return 'data_analytics';
  }
  if (
    /\b(ai\s*developer|ai\s*engineer|ml\s*engineer|machine\s*learning|deep\s*learning|llm|nlp|gen\s*ai)\b/.test(
      t
    )
  ) {
    return 'ai_ml';
  }
  if (/\b(exam\s*controller|exam\s*coordinator|examination|academic\s*operations)\b/.test(t)) {
    return 'exam_operations';
  }
  if (/\b(qa|quality\s*assurance|test|tester|sdet)\b/.test(t)) {
    return 'qa';
  }
  if (/\b(devops|cloud|sre|site\s*reliability|kubernetes|infrastructure)\b/.test(t)) {
    return 'devops_cloud';
  }
  if (/\b(ux|ui\s*designer|visual\s*designer|design\s*researcher|product\s*design|product\s*strategist)\b/.test(t)) {
    return 'product_design';
  }
  if (/\b(developer|engineer|architect|programmer|database\s*specialist)\b/.test(t)) {
    return 'engineering';
  }

  // Fallback to department when title is generic
  if (d.includes('ai') || d.includes('machine learning') || /\bml\b/.test(d)) return 'ai_ml';
  if (d.includes('exam') || d.includes('academic')) return 'exam_operations';
  if (d.includes('quality') || d.includes('qa')) return 'qa';
  if (d.includes('cloud') || d.includes('devops')) return 'devops_cloud';
  if (d.includes('product') || d.includes('design')) return 'product_design';
  if (d.includes('data') || d.includes('analytics')) return 'data_analytics';

  return 'engineering';
}

export function getSpecializationLabel(spec: RoleSpecialization): string {
  return SPECIALIZATION_LABELS[spec] || 'Engineering Team';
}

export function resolveBestManagerForEmployee(
  employee: { title?: string; departmentId?: any },
  managers: any[]
): any | null {
  if (!Array.isArray(managers) || managers.length === 0) return null;

  const empDeptId =
    employee.departmentId?._id?.toString() || employee.departmentId?.toString() || '';
  const empDeptName = employee.departmentId?.name || '';
  const empSpec = classifySpecialization(employee.title, empDeptName);

  // Strict specialization matches first
  const specMatches = managers.filter((m) => {
    const mDeptName = m.departmentId?.name || '';
    return classifySpecialization(m.title, mDeptName) === empSpec;
  });

  if (specMatches.length > 0) {
    const sameDept = specMatches.find((m) => {
      const mDeptId = m.departmentId?._id?.toString() || m.departmentId?.toString() || '';
      return empDeptId && mDeptId === empDeptId;
    });
    return sameDept || specMatches[0];
  }

  // AI Developers fall back to an Engineering Manager if no dedicated AI Manager exists
  if (empSpec === 'ai_ml') {
    const engManager = managers.find((m) => {
      const mSpec = classifySpecialization(m.title, m.departmentId?.name);
      return mSpec === 'engineering';
    });
    if (engManager) return engManager;
  }

  // Never route unrelated roles into specialized Data Analyst / QA / DevOps managers
  const deptMatches = managers.filter((m) => {
    const mDeptId = m.departmentId?._id?.toString() || m.departmentId?.toString() || '';
    const mSpec = classifySpecialization(m.title, m.departmentId?.name);
    return empDeptId && mDeptId === empDeptId && mSpec === 'engineering';
  });

  return deptMatches[0] || null;
}

export function doesEmployeeBelongToManager(
  employee: { _id?: any; title?: string; departmentId?: any; managerId?: any },
  manager: { _id?: any; title?: string; departmentId?: any },
  allManagers: any[]
): boolean {
  const mgrId = manager._id?.toString();
  if (!mgrId) return false;

  if (employee.managerId) {
    return employee.managerId.toString() === mgrId;
  }

  const resolved = resolveBestManagerForEmployee(employee, allManagers);
  return resolved ? resolved._id.toString() === mgrId : false;
}
