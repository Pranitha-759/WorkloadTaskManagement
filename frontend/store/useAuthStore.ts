import { create } from 'zustand';
import { User, UserRole } from '../types';
import { api } from '../services/api';

export interface SampleEmployee {
  name: string;
  email: string;
  title: string;
  department: string;
  branch?: string;
  password?: string;
}

export const SAMPLE_EMPLOYEES: SampleEmployee[] = [
  {
    name: 'Pranitha Saripudi',
    email: 'pranithasaripudii@gmail.com',
    title: 'Fullstack Developer',
    department: 'Core Engineering',
    branch: 'Bangalore',
    password: 'Pranitha9',
  },
  {
    name: 'Shraddha Bhardwaj',
    email: 'shraddha.bhardwaj@worksphere.io',
    title: 'Full Stack Developer',
    department: 'Core Engineering',
    branch: 'Bangalore',
    password: 'Employee@123',
  },
  {
    name: 'Keerthana Iyer',
    email: 'keerthana.iyer@worksphere.io',
    title: 'UI/UX Designer',
    department: 'Product & Design',
    branch: 'Noida',
    password: 'Employee@123',
  },
  {
    name: 'Karthik Subramanian',
    email: 'karthik.subramanian@worksphere.io',
    title: 'Data Analyst',
    department: 'Data Analytics & BI',
    branch: 'Pune',
    password: 'Employee@123',
  },
  {
    name: 'Pavan Kalyan Varma',
    email: 'pavan.varma@worksphere.io',
    title: 'Exam Controller',
    department: 'Exam & Academic Operations',
    branch: 'Bangalore',
    password: 'Employee@123',
  },
  {
    name: 'Praveen Nambiar',
    email: 'praveen.nambiar@worksphere.io',
    title: 'QA Automation Engineer',
    department: 'Quality Assurance',
    branch: 'Pune',
    password: 'Employee@123',
  },
  {
    name: 'Diya Iyer',
    email: 'diya.iyer@worksphere.io',
    title: 'QA Automation Engineer',
    department: 'Quality Assurance',
    branch: 'Noida',
    password: 'Employee@123',
  },
];

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (token: string, user: User, refreshToken?: string, rememberMe?: boolean) => void;
  logout: () => void;
  setUser: (user: User) => void;
  fetchCurrentUser: () => Promise<void>;
  switchDemoRole: (role: UserRole) => Promise<void>;
  switchDemoUser: (email: string, password?: string) => Promise<void>;
}

// Demo account emails for one-click role switching
const DEMO_EMAILS: Partial<Record<UserRole, string>> = {
  admin: 'pranithasaripudi@gmail.com',
  manager: 'monalisa.mahanta@worksphere.io',
  lead: 'khushi.bhadana@worksphere.io',
  employee: 'shraddha.bhardwaj@worksphere.io',
};

const DEMO_PASSWORDS: Partial<Record<UserRole, string>> = {
  admin: 'Pranitha9',
  manager: 'Manager@123',
  lead: 'Lead@123',
  employee: 'Employee@123',
};

export const getStoredToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('worksphere_token') || sessionStorage.getItem('worksphere_token');
};

export const getStoredUser = (): User | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('worksphere_user') || sessionStorage.getItem('worksphere_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const getInitialUser = (): User | null => getStoredUser();

const getInitialToken = (): string | null => getStoredToken();

const initialToken = getInitialToken();
const initialUser = getInitialUser();

export const useAuthStore = create<AuthState>((set, get) => ({
  user: initialUser,
  token: initialToken,
  isLoading: false,
  isAuthenticated: !!initialToken,

  login: (token: string, user: User, refreshToken?: string, rememberMe = true) => {
    if (typeof window !== 'undefined') {
      const targetStorage = rememberMe ? localStorage : sessionStorage;
      const otherStorage = rememberMe ? sessionStorage : localStorage;

      otherStorage.removeItem('worksphere_token');
      otherStorage.removeItem('worksphere_refresh');
      otherStorage.removeItem('worksphere_user');

      targetStorage.setItem('worksphere_token', token);
      if (refreshToken) {
        targetStorage.setItem('worksphere_refresh', refreshToken);
      } else {
        targetStorage.removeItem('worksphere_refresh');
      }
      targetStorage.setItem('worksphere_user', JSON.stringify(user));
    }
    set({ token, user, isAuthenticated: true, isLoading: false });
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('worksphere_token');
      localStorage.removeItem('worksphere_refresh');
      localStorage.removeItem('worksphere_user');
      sessionStorage.removeItem('worksphere_token');
      sessionStorage.removeItem('worksphere_refresh');
      sessionStorage.removeItem('worksphere_user');
    }
    set({ token: null, user: null, isAuthenticated: false, isLoading: false });
  },

  setUser: (user: User) => {
    if (typeof window !== 'undefined') {
      const useSession =
        !localStorage.getItem('worksphere_token') && !!sessionStorage.getItem('worksphere_token');
      const storage = useSession ? sessionStorage : localStorage;
      storage.setItem('worksphere_user', JSON.stringify(user));
    }
    set({ user });
  },

  fetchCurrentUser: async () => {
    const token = getStoredToken();
    if (!token) {
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
      return;
    }

    try {
      const res: any = await api.get('/auth/me', { ttlMs: 60000 });
      if (res.success && res.data) {
        set({ user: res.data, isAuthenticated: true, isLoading: false });
      } else {
        get().logout();
      }
    } catch (err) {
      // Fallback to cached user if offline
      const cachedUser = getStoredUser();
      if (cachedUser) {
        set({ user: cachedUser, isAuthenticated: true, isLoading: false });
      } else {
        get().logout();
      }
    }
  },

  switchDemoRole: async (role: UserRole) => {
    set({ isLoading: true });
    try {
      const currentUser = get().user;
      if (currentUser?.isDemoEvaluator || currentUser?.role === 'visitor' || role === 'visitor') {
        const res: any = await api.post('/auth/reviewer-demo', { role });
        if (res.success && res.data?.token && res.data?.user) {
          get().login(res.data.token, res.data.user, '', false);
          if (typeof window !== 'undefined') {
            window.location.href = `/dashboard/${res.data.user.role || role}`;
          }
        }
        return;
      }

      const email = DEMO_EMAILS[role];
      const password = DEMO_PASSWORDS[role];
      if (!email || !password) {
        set({ isLoading: false });
        return;
      }
      const res: any = await api.post('/auth/login', { email, password });
      if (res.success && res.data) {
        get().login(res.data.token, res.data.user, res.data.refreshToken);
        if (typeof window !== 'undefined') {
          window.location.href = `/dashboard/${role}`;
        }
      }
    } catch (err) {
      console.error('Failed to switch demo role:', err);
      set({ isLoading: false });
    }
  },

  switchDemoUser: async (email: string, password?: string) => {
    if (get().user?.role === 'visitor') return;
    set({ isLoading: true });
    try {
      let pass = password;
      if (!pass) {
        if (email === 'pranithasaripudi@gmail.com' || email === 'pranithasaripudii@gmail.com') {
          pass = 'Pranitha9';
        } else if (
          email.startsWith('manager') ||
          email === 'monalisa.mahanta@worksphere.io' ||
          email === 'monalisa.deshmukh@worksphere.io' ||
          email === 'bhavya.reddy@worksphere.io'
        ) {
          pass = 'Manager@123';
        } else if (
          email.startsWith('lead') ||
          email === 'khushi.bhadana@worksphere.io' ||
          email === 'khushi.menon@worksphere.io' ||
          email === 'mohith.varma@worksphere.io'
        ) {
          pass = 'Lead@123';
        } else {
          pass = 'Employee@123';
        }
      }

      const res: any = await api.post('/auth/login', { email, password: pass });
      if (res.success && res.data) {
        get().login(res.data.token, res.data.user, res.data.refreshToken);
        if (typeof window !== 'undefined') {
          window.location.href = `/dashboard/${res.data.user.role || 'employee'}`;
        }
      }
    } catch (err) {
      console.error('Failed to switch demo user:', err);
      set({ isLoading: false });
    }
  },
}));

