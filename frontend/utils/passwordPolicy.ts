export interface PasswordRuleCheck {
  id: string;
  label: string;
  passed: boolean;
}

export interface PasswordStrengthEvaluation {
  checks: PasswordRuleCheck[];
  passedCount: number;
  isStrong: boolean;
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  barPercent: number;
  barColor: string;
}

export function evaluateStrongPassword(password: string): PasswordStrengthEvaluation {
  const checks: PasswordRuleCheck[] = [
    { id: 'length', label: 'At least 8 characters', passed: password.length >= 8 },
    { id: 'upper', label: 'Uppercase letter (A-Z)', passed: /[A-Z]/.test(password) },
    { id: 'lower', label: 'Lowercase letter (a-z)', passed: /[a-z]/.test(password) },
    { id: 'digit', label: 'Number (0-9)', passed: /[0-9]/.test(password) },
    { id: 'special', label: 'Special character (!@#$%&*)', passed: /[^A-Za-z0-9]/.test(password) },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const isStrong = passedCount === checks.length;

  let label: PasswordStrengthEvaluation['label'] = 'Weak';
  let barColor = 'bg-[#DC2626]';
  if (passedCount >= 5) {
    label = 'Strong';
    barColor = 'bg-[#16A34A]';
  } else if (passedCount >= 4) {
    label = 'Good';
    barColor = 'bg-[#2563EB]';
  } else if (passedCount >= 2) {
    label = 'Fair';
    barColor = 'bg-[#D97706]';
  }

  return {
    checks,
    passedCount,
    isStrong,
    label,
    barPercent: Math.round((passedCount / checks.length) * 100),
    barColor,
  };
}

export function generateStrongTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const specials = '@#$%&*!';
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
  return `Ws${pick(upper)}${pick(lower)}${pick(upper)}${pick(digits)}${pick(specials)}${pick(lower)}${pick(digits)}${pick(upper)}`;
}
