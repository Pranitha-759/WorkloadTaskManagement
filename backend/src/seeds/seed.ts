import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ENV } from '../config/env.js';
import {
  User,
  Organization,
  Centre,
  Department,
  Team,
  TeamMembership,
  Project,
  Task,
  Skill,
  EmployeeSkill,
  Leave,
  Holiday,
  Timesheet,
  Notification,
  WorkingSchedule,
} from '../models/index.js';
import { buildDefaultStagesForStatus, DEFAULT_STAGE_TEMPLATES } from '../utils/taskStages.js';
import { pickIndianAvatar } from '../utils/indianAvatar.js';

export const seedDatabase = async () => {
  try {
    console.log('[Seeder] Connecting to MongoDB at', ENV.MONGODB_URI);
    await mongoose.connect(ENV.MONGODB_URI);

    console.log('[Seeder] Clearing existing collections...');
    await Promise.all([
      User.deleteMany({}),
      Organization.deleteMany({}),
      Centre.deleteMany({}),
      Department.deleteMany({}),
      Team.deleteMany({}),
      TeamMembership.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      Skill.deleteMany({}),
      EmployeeSkill.deleteMany({}),
      Leave.deleteMany({}),
      Holiday.deleteMany({}),
      Timesheet.deleteMany({}),
      Notification.deleteMany({}),
      WorkingSchedule.deleteMany({}),
    ]);

    console.log('[Seeder] 1. Creating Organization...');
    const org = await Organization.create({
      name: 'WorkSphere Global Enterprises',
      slug: 'worksphere-global',
      domain: 'worksphere.io',
      workingSchedule: {
        standardDailyHours: 8.5,
        workingDaysPerWeek: 6,
        workDays: [1, 2, 3, 4, 5, 6],
      },
      workloadThresholds: {
        underutilizedMax: 69,
        balancedMax: 89,
        nearCapacityMax: 100,
      },
      timezone: 'UTC',
      logo: '/assets/logo.png',
    });

    console.log('[Seeder] 2. Creating 4 Delivery Centres (Bangalore, Lucknow, Pune, Noida)...');
    const [centreBLR, centreLKO, centrePUN, centreNOI] = await Promise.all([
      Centre.create({
        name: 'Bangalore Technology Centre',
        organizationId: org._id,
        location: 'Bengaluru, Karnataka, India',
        timezone: 'Asia/Kolkata',
        address: '12th Floor, Tower B, Brigade Signature Towers, Sannatammanahalli, Bengaluru, Karnataka – 562129',
      }),
      Centre.create({
        name: 'Lucknow Digital Innovation Centre',
        organizationId: org._id,
        location: 'Lucknow, Uttar Pradesh, India',
        timezone: 'Asia/Kolkata',
        address: 'Vibhuti Khand, Gomti Nagar, Lucknow 226010',
      }),
      Centre.create({
        name: 'Pune Engineering & Cloud Centre',
        organizationId: org._id,
        location: 'Pune, Maharashtra, India',
        timezone: 'Asia/Kolkata',
        address: 'Magarpatta Cybercity, Hadapsar, Pune 411028',
      }),
      Centre.create({
        name: 'Noida Enterprise Solutions Centre',
        organizationId: org._id,
        location: 'Noida, Uttar Pradesh, India',
        timezone: 'Asia/Kolkata',
        address: 'Sector 62, Electronic City, Noida 201309',
      }),
    ]);

    console.log('[Seeder] 3. Creating 8 Background Departments...');
    const [
      deptEng,
      deptFullStack,
      deptData,
      deptAI,
      deptProduct,
      deptQA,
      deptDevOps,
      deptExam,
    ] = await Promise.all([
      Department.create({
        name: 'Core Engineering',
        organizationId: org._id,
        centreId: centreBLR._id,
        description: 'Software architecture, API platforms and core engineering',
      }),
      Department.create({
        name: 'Full Stack Development',
        organizationId: org._id,
        centreId: centreBLR._id,
        description: 'End-to-end web development with React, Next.js, Node.js and databases',
      }),
      Department.create({
        name: 'Data Analytics & BI',
        organizationId: org._id,
        centreId: centreBLR._id,
        description: 'Data analysis, Excel, Power BI, Tableau and business intelligence reporting',
      }),
      Department.create({
        name: 'AI & Machine Learning',
        organizationId: org._id,
        centreId: centreBLR._id,
        description: 'Artificial intelligence, machine learning, NLP, LLMs and MLOps',
      }),
      Department.create({
        name: 'Product & Design',
        organizationId: org._id,
        centreId: centreLKO._id,
        description: 'User experience, product management and design systems',
      }),
      Department.create({
        name: 'Quality Assurance',
        organizationId: org._id,
        centreId: centreNOI._id,
        description: 'Automated testing, load testing and quality standards',
      }),
      Department.create({
        name: 'Cloud & DevOps',
        organizationId: org._id,
        centreId: centrePUN._id,
        description: 'Infrastructure, Kubernetes and CI/CD operations',
      }),
      Department.create({
        name: 'Exam & Academic Operations',
        organizationId: org._id,
        centreId: centreLKO._id,
        description: 'Examination control, scheduling, proctoring and academic operations',
      }),
    ]);

    console.log('[Seeder] 4. Creating 8 Teams...');
    const [
      teamFrontend,
      teamBackend,
      teamPlatform,
      teamUIUX,
      teamProductOps,
      teamAutomation,
      teamPerformance,
      teamSRE,
    ] = await Promise.all([
      Team.create({
        name: 'Frontend Web Team',
        organizationId: org._id,
        centreId: centreBLR._id,
        departmentId: deptEng._id,
        description: 'Next.js, React, UI engineering',
      }),
      Team.create({
        name: 'Backend Platform Team',
        organizationId: org._id,
        centreId: centreBLR._id,
        departmentId: deptEng._id,
        description: 'Node.js, Express, Microservices',
      }),
      Team.create({
        name: 'Core API & Data Team',
        organizationId: org._id,
        centreId: centreBLR._id,
        departmentId: deptEng._id,
        description: 'REST, GraphQL, MongoDB pipelines',
      }),
      Team.create({
        name: 'Product Design Systems',
        organizationId: org._id,
        centreId: centreLKO._id,
        departmentId: deptProduct._id,
        description: 'Figma, Tailwind, accessibility',
      }),
      Team.create({
        name: 'Product Strategy & Roadmap',
        organizationId: org._id,
        centreId: centreLKO._id,
        departmentId: deptProduct._id,
        description: 'Feature discovery and metric optimization',
      }),
      Team.create({
        name: 'QA Automation Team',
        organizationId: org._id,
        centreId: centreNOI._id,
        departmentId: deptQA._id,
        description: 'Playwright, Jest, Vitest, E2E',
      }),
      Team.create({
        name: 'Load & Security Testing',
        organizationId: org._id,
        centreId: centreNOI._id,
        departmentId: deptQA._id,
        description: 'K6, penetration testing, performance',
      }),
      Team.create({
        name: 'Cloud Infrastructure & SRE',
        organizationId: org._id,
        centreId: centrePUN._id,
        departmentId: deptDevOps._id,
        description: 'Docker, Kubernetes, Redis, AWS',
      }),
      Team.create({
        name: 'Data Analytics & BI Team',
        organizationId: org._id,
        centreId: centreBLR._id,
        departmentId: deptData._id,
        description: 'Excel, Power BI, Tableau, SQL & business analytics',
      }),
      Team.create({
        name: 'AI & ML Engineering Team',
        organizationId: org._id,
        centreId: centreBLR._id,
        departmentId: deptAI._id,
        description: 'Machine Learning, NLP, Generative AI & MLOps',
      }),
      Team.create({
        name: 'Full Stack Product Team',
        organizationId: org._id,
        centreId: centreBLR._id,
        departmentId: deptFullStack._id,
        description: 'React, Next.js, Node.js, MongoDB end-to-end delivery',
      }),
      Team.create({
        name: 'Examination Control Team',
        organizationId: org._id,
        centreId: centreLKO._id,
        departmentId: deptExam._id,
        description: 'Exam scheduling, proctoring and academic operations',
      }),
    ]);

    console.log('[Seeder] 5. Creating Skills Repository...');
    const skillDefs = [
      // Frontend & UI
      { name: 'TypeScript', category: 'Frontend & Backend' },
      { name: 'JavaScript', category: 'Frontend' },
      { name: 'HTML & CSS', category: 'Frontend' },
      { name: 'React & Next.js', category: 'Frontend' },
      { name: 'Tailwind CSS & UI', category: 'Frontend' },
      // Backend & APIs
      { name: 'Node.js & Express', category: 'Backend' },
      { name: 'Python', category: 'Backend' },
      { name: 'Java', category: 'Backend' },
      { name: 'Spring Boot', category: 'Backend' },
      { name: 'FastAPI & Django', category: 'Backend' },
      { name: 'REST & GraphQL API Design', category: 'Backend' },
      { name: 'Microservices Architecture', category: 'Backend' },
      { name: 'Redis Caching & Queues', category: 'Backend' },
      { name: 'Socket.IO Real-Time Systems', category: 'Backend' },
      // Data Analytics & BI
      { name: 'Data Analysis & Modeling', category: 'Data & Analytics' },
      { name: 'Microsoft Excel & Pivot Tables', category: 'Data & Analytics' },
      { name: 'Power BI & DAX', category: 'Data & Analytics' },
      { name: 'Tableau Dashboards', category: 'Data & Analytics' },
      { name: 'Data Visualization & Reporting', category: 'Data & Analytics' },
      { name: 'ETL & Data Warehousing', category: 'Data & Analytics' },
      { name: 'Business Intelligence (BI)', category: 'Data & Analytics' },
      { name: 'Statistical Analysis', category: 'Data & Analytics' },
      { name: 'Pandas & NumPy', category: 'Data & Analytics' },
      { name: 'Apache Spark & Big Data', category: 'Data & Analytics' },
      { name: 'Snowflake & BigQuery', category: 'Data & Analytics' },
      { name: 'Google Analytics & Looker', category: 'Data & Analytics' },
      // AI & Machine Learning
      { name: 'Machine Learning (Scikit-Learn)', category: 'AI & Machine Learning' },
      { name: 'Deep Learning (PyTorch / TensorFlow)', category: 'AI & Machine Learning' },
      { name: 'Natural Language Processing (NLP)', category: 'AI & Machine Learning' },
      { name: 'Generative AI & LLMs', category: 'AI & Machine Learning' },
      { name: 'Prompt Engineering & RAG', category: 'AI & Machine Learning' },
      { name: 'Computer Vision', category: 'AI & Machine Learning' },
      { name: 'MLOps & Model Deployment', category: 'AI & Machine Learning' },
      { name: 'Feature Engineering', category: 'AI & Machine Learning' },
      // Databases
      { name: 'SQL & Relational DBs', category: 'Database' },
      { name: 'MongoDB & Aggregations', category: 'Database' },
      { name: 'PostgreSQL & Query Tuning', category: 'Database' },
      // Cloud & DevOps
      { name: 'Docker & Containerization', category: 'Cloud & DevOps' },
      { name: 'Kubernetes & CI/CD', category: 'Cloud & DevOps' },
      { name: 'AWS Cloud Services', category: 'Cloud & DevOps' },
      { name: 'Microsoft Azure', category: 'Cloud & DevOps' },
      { name: 'Google Cloud Platform (GCP)', category: 'Cloud & DevOps' },
      { name: 'Terraform & Infrastructure as Code', category: 'Cloud & DevOps' },
      { name: 'GitHub Actions & Jenkins CI/CD', category: 'Cloud & DevOps' },
      // Quality Assurance & Security
      { name: 'Playwright & E2E Testing', category: 'Quality Assurance' },
      { name: 'Selenium & Cypress Automation', category: 'Quality Assurance' },
      { name: 'API & Performance Testing (Postman/JMeter)', category: 'Quality Assurance' },
      { name: 'Application Security & OWASP', category: 'Security' },
      // Design & Product Operations
      { name: 'Figma & Design Systems', category: 'Design' },
      { name: 'UI/UX Research & Wireframing', category: 'Design' },
      { name: 'Agile & Scrum Delivery', category: 'Product & Operations' },
      { name: 'Technical Documentation & Specs', category: 'Product & Operations' },
      { name: 'Academic & Exam Operations', category: 'Product & Operations' },
      { name: 'Exam Scheduling & Proctoring', category: 'Product & Operations' },
    ];
    const skills = await Skill.insertMany(skillDefs);

    console.log('[Seeder] 6. Creating Users (Admin, Managers, Leads, and 30 Employees)...');
    const hashedPassword = await bcrypt.hash('Password@123', 10);
    const adminPassword = await bcrypt.hash('Admin@123', 10);
    const managerPassword = await bcrypt.hash('Manager@123', 10);
    const leadPassword = await bcrypt.hash('Lead@123', 10);
    const employeePassword = await bcrypt.hash('Employee@123', 10);

    // 4 Key Demo Accounts (pre-save hook hashes password once)
    const demoAdmin = await User.create({
      email: 'pranithasaripudi@gmail.com',
      password: 'Pranitha9',
      firstName: 'Pranitha',
      lastName: 'Saripudi',
      role: 'admin',
      title: 'System Administrator & CTO',
      organizationId: org._id,
      centreId: centreBLR._id,
      departmentId: deptEng._id,
      avatar: '/avatars/indian-f1.jpg',
    });

    const demoManager = await User.create({
      email: 'monalisa.mahanta@worksphere.io',
      password: 'Manager@123',
      firstName: 'Monalisa',
      lastName: 'Mahanta',
      role: 'manager',
      title: 'Engineering Director',
      organizationId: org._id,
      centreId: centreBLR._id,
      departmentId: deptEng._id,
      avatar: '/avatars/indian-f2.jpg',
    });

    const demoLead = await User.create({
      email: 'khushi.bhadana@worksphere.io',
      password: 'Lead@123',
      firstName: 'Khushi',
      lastName: 'Bhadana',
      role: 'lead',
      title: 'Lead Software Architect',
      organizationId: org._id,
      centreId: centreBLR._id,
      departmentId: deptEng._id,
      avatar: '/avatars/indian-f4.jpg',
    });

    const demoEmployee = await User.create({
      email: 'shraddha.bhardwaj@worksphere.io',
      password: 'Employee@123',
      firstName: 'Shraddha',
      lastName: 'Bhardwaj',
      role: 'employee',
      title: 'Senior Full-Stack Engineer',
      organizationId: org._id,
      centreId: centreBLR._id,
      departmentId: deptEng._id,
      avatar: '/avatars/indian-f3.jpg',
    });

    // Hash password for insertMany where pre('save') hook does not run automatically
    const defaultHashedPassword = await bcrypt.hash('Password@123', 10);
    const khushiManagerPassword = await bcrypt.hash('Khushi@3', 10);

    // 4 other managers / leads to fulfill criteria
    const otherManagers = await User.insertMany([
      {
        email: 'khushibhadana404@gmail.com',
        password: khushiManagerPassword,
        firstName: 'Khushi',
        lastName: 'Bhadana',
        role: 'manager',
        title: 'QA Director',
        organizationId: org._id,
        centreId: centreNOI._id,
        departmentId: deptQA._id,
        avatar: '/avatars/indian-f4.jpg',
      },
      {
        email: 'shraddha.girijesh@worksphere.io',
        password: defaultHashedPassword,
        firstName: 'Shraddha',
        lastName: 'Girijesh',
        role: 'manager',
        title: 'DevOps & Cloud Director',
        organizationId: org._id,
        centreId: centrePUN._id,
        departmentId: deptDevOps._id,
        avatar: '/avatars/indian-f5.jpg',
      },
      {
        email: 'amulya.menon@worksphere.io',
        password: defaultHashedPassword,
        firstName: 'Amulya',
        lastName: 'Menon',
        role: 'lead',
        title: 'Product Design Lead',
        organizationId: org._id,
        centreId: centreLKO._id,
        departmentId: deptProduct._id,
        avatar: '/avatars/indian-f5.jpg',
      },
      {
        email: 'nithin.chowdary@worksphere.io',
        password: defaultHashedPassword,
        firstName: 'Nithin',
        lastName: 'Chowdary',
        role: 'lead',
        title: 'QA Automation Lead',
        organizationId: org._id,
        centreId: centreNOI._id,
        departmentId: deptQA._id,
        avatar: '/avatars/indian-m4.jpg',
      },
    ]);

    // 26 additional employees across departments (all distinct South Indian names)
    const employeeNames = [
      { first: 'Neha', last: 'Reddy', dept: deptEng, title: 'Frontend Engineer' },
      { first: 'Diya', last: 'Iyer', dept: deptEng, title: 'Backend Engineer' },
      { first: 'Sai Charan', last: 'Reddy', dept: deptEng, title: 'Full Stack Engineer' },
      { first: 'Shradda', last: 'Iyer', dept: deptEng, title: 'AI Developer' },
      { first: 'Aditya', last: 'Reddy', dept: deptEng, title: 'Data Analyst' },
      { first: 'Khushi', last: 'Krishnan', dept: deptEng, title: 'Full Stack Developer' },
      { first: 'Pavan Kalyan', last: 'Varma', dept: deptProduct, title: 'Exam Controller' },
      { first: 'Meera', last: 'Krishnan', dept: deptProduct, title: 'Exam Controller' },
      { first: 'Karthikeya', last: 'Goud', dept: deptEng, title: 'Data Analyst' },
      { first: 'Varshitha', last: 'Goud', dept: deptEng, title: 'Data Analyst' },
      { first: 'Siddharth', last: 'Rao', dept: deptEng, title: 'AI Developer' },
      { first: 'Sravani', last: 'Reddy', dept: deptEng, title: 'Data Analyst' },
      { first: 'Karthik', last: 'Subramanian', dept: deptDevOps, title: 'Cloud Engineer' },
      { first: 'Sahithi', last: 'Murthy', dept: deptDevOps, title: 'Site Reliability Engineer' },
      { first: 'Naveen', last: 'Chetty', dept: deptDevOps, title: 'Kubernetes Administrator' },
      { first: 'Shravya', last: 'Reddy', dept: deptEng, title: 'Next.js Developer' },
      { first: 'Aravind', last: 'Bhat', dept: deptEng, title: 'Node.js Developer' },
      { first: 'Harshitha', last: 'Menon', dept: deptEng, title: 'Full Stack Engineer' },
      { first: 'Chaitanya', last: 'Chowdary', dept: deptQA, title: 'QA Analyst' },
      { first: 'Keerthana', last: 'Iyer', dept: deptProduct, title: 'Visual Designer' },
      { first: 'Praveen', last: 'Nambiar', dept: deptDevOps, title: 'DevOps Engineer' },
      { first: 'Divya Sri', last: 'Krishnan', dept: deptEng, title: 'Software Engineer' },
      { first: 'Harshavardhan', last: 'Raju', dept: deptEng, title: 'Backend Developer' },
      { first: 'Anjali', last: 'Pillai', dept: deptQA, title: 'Test Specialist' },
      { first: 'Lokesh', last: 'Raju', dept: deptDevOps, title: 'Infrastructure Engineer' },
      { first: 'Sowmya', last: 'Hegde', dept: deptProduct, title: 'Design Researcher' },
    ];

    const additionalEmployees = await User.insertMany(
      employeeNames.map((e, idx) => {
        let assignedCentre = centreBLR._id;
        if (e.dept._id.toString() === deptEng._id.toString()) assignedCentre = centreBLR._id;
        else if (e.dept._id.toString() === deptProduct._id.toString()) assignedCentre = centreLKO._id;
        else if (e.dept._id.toString() === deptDevOps._id.toString()) assignedCentre = centrePUN._id;
        else if (e.dept._id.toString() === deptQA._id.toString()) assignedCentre = centreNOI._id;

        return {
          email: `${e.first.toLowerCase()}.${e.last.toLowerCase()}@worksphere.io`,
          password: defaultHashedPassword,
          firstName: e.first,
          lastName: e.last,
          role: 'employee',
          title: e.title,
          organizationId: org._id,
          centreId: assignedCentre,
          departmentId: e.dept._id,
          avatar: pickIndianAvatar(e.first, e.last),
        };
      })
    );

    const allEmployees = [demoEmployee, ...additionalEmployees];
    console.log(`[Seeder] Total Employees created: ${allEmployees.length + 8}`);

    console.log('[Seeder] 7. Assigning Team Memberships (Supporting Multiple Team Memberships)...');
    const memberships = [];
    // Demo employee belongs to Frontend Web Team (70%) and Core API Team (30%)
    memberships.push({
      userId: demoEmployee._id,
      teamId: teamFrontend._id,
      roleInTeam: 'member',
      allocationPercentage: 70,
    });
    memberships.push({
      userId: demoEmployee._id,
      teamId: teamPlatform._id,
      roleInTeam: 'specialist',
      allocationPercentage: 30,
    });

    // Lead Vikram leads Frontend & Backend
    memberships.push({
      userId: demoLead._id,
      teamId: teamFrontend._id,
      roleInTeam: 'lead',
      allocationPercentage: 50,
    });
    memberships.push({
      userId: demoLead._id,
      teamId: teamBackend._id,
      roleInTeam: 'lead',
      allocationPercentage: 50,
    });

    // Distribute additional employees across teams
    const allTeams = [
      teamFrontend,
      teamBackend,
      teamPlatform,
      teamUIUX,
      teamProductOps,
      teamAutomation,
      teamPerformance,
      teamSRE,
    ];

    for (let i = 0; i < additionalEmployees.length; i++) {
      const targetTeam = allTeams[i % allTeams.length];
      memberships.push({
        userId: additionalEmployees[i]._id,
        teamId: targetTeam._id,
        roleInTeam: 'member',
        allocationPercentage: 100,
      });
    }

    await TeamMembership.insertMany(memberships);

    console.log('[Seeder] 8. Assigning Employee Skills...');
    const empSkills = [];
    const skillList = await Skill.find().lean();

    for (const emp of [demoAdmin, demoManager, demoLead, demoEmployee, ...additionalEmployees]) {
      // Give each employee 3-5 random skills with realistic proficiency (2 to 5)
      const numSkills = 3 + Math.floor(Math.random() * 3);
      const shuffled = [...skillList].sort(() => 0.5 - Math.random()).slice(0, numSkills);

      for (const s of shuffled) {
        empSkills.push({
          employeeId: emp._id,
          skillId: s._id,
          proficiency: 2 + Math.floor(Math.random() * 4), // 2 to 5
          yearsOfExperience: 1 + Math.floor(Math.random() * 8),
          isPrimary: true,
        });
      }
    }
    await EmployeeSkill.insertMany(empSkills);

    console.log('[Seeder] 9. Creating Public Holidays...');
    const now = new Date();
    const curYear = now.getFullYear();
    const holidays = await Holiday.insertMany([
      {
        name: 'New Year Celebration',
        organizationId: org._id,
        date: new Date(curYear, 0, 1),
        description: 'Global organization holiday',
      },
      {
        name: 'Labor Day',
        organizationId: org._id,
        date: new Date(curYear, 4, 1),
        description: 'International Worker Holiday',
      },
      {
        name: 'Annual Enterprise Innovation Day',
        organizationId: org._id,
        date: new Date(curYear, now.getMonth(), now.getDate() + 5), // upcoming in 5 days
        description: 'Company-wide innovation and showcase day',
      },
      {
        name: 'Winter Break',
        organizationId: org._id,
        date: new Date(curYear, 11, 25),
        description: 'End of year company holiday',
      },
    ]);

    console.log('[Seeder] 10. Creating Projects...');
    const [prj1, prj2, prj3, prj4] = await Promise.all([
      Project.create({
        title: 'WorkSphere 2.0 Enterprise Release',
        key: 'WS',
        description: 'Centralized Team Workload & Intelligent Task Management System platform roll-out',
        organizationId: org._id,
        departmentId: deptEng._id,
        teamId: teamFrontend._id,
        managerId: demoManager._id,
        status: 'active',
        priority: 'critical',
        startDate: new Date(now.getFullYear(), now.getMonth(), 1),
        targetEndDate: new Date(now.getFullYear(), now.getMonth() + 2, 0),
        estimatedHours: 360,
        spentHours: 124,
        budget: 75000,
        tags: ['Core', 'Workforce', 'Enterprise'],
      }),
      Project.create({
        title: 'Cloud Infrastructure & Kubernetes Migration',
        key: 'CLOUD',
        description: 'Migrating monolithic backends to containerized microservices and Redis clusters',
        organizationId: org._id,
        departmentId: deptDevOps._id,
        teamId: teamSRE._id,
        managerId: otherManagers[1]._id,
        status: 'active',
        priority: 'high',
        startDate: new Date(now.getFullYear(), now.getMonth() - 1, 15),
        targetEndDate: new Date(now.getFullYear(), now.getMonth() + 1, 15),
        estimatedHours: 280,
        spentHours: 160,
        budget: 50000,
        tags: ['DevOps', 'Docker', 'K8s'],
      }),
      Project.create({
        title: 'Unified Design System & Accessibility',
        key: 'DS',
        description: 'WCAG 2.1 AA compliant UI component architecture in Tailwind & Shadcn',
        organizationId: org._id,
        departmentId: deptProduct._id,
        teamId: teamUIUX._id,
        managerId: demoManager._id,
        status: 'active',
        priority: 'medium',
        startDate: new Date(now.getFullYear(), now.getMonth(), 5),
        targetEndDate: new Date(now.getFullYear(), now.getMonth() + 1, 30),
        estimatedHours: 180,
        spentHours: 72,
        budget: 35000,
        tags: ['Design', 'Accessibility'],
      }),
      Project.create({
        title: 'Enterprise Analytics & Automated Reporting',
        key: 'ANALYTICS',
        description: 'Real-time MongoDB aggregation pipelines, PDF/CSV generation, and executive dashboards',
        organizationId: org._id,
        departmentId: deptEng._id,
        teamId: teamPlatform._id,
        managerId: demoManager._id,
        status: 'planning',
        priority: 'high',
        startDate: new Date(now.getFullYear(), now.getMonth() + 1, 1),
        targetEndDate: new Date(now.getFullYear(), now.getMonth() + 3, 1),
        estimatedHours: 240,
        spentHours: 18,
        budget: 45000,
        tags: ['Analytics', 'Recharts'],
      }),
    ]);

    console.log('[Seeder] 11. Creating 50+ Realistic Tasks with Priorities and Statuses...');
    const taskTitles = [
      'Implement JWT & Refresh Token Authentication',
      'Build Interactive Workload Heatmap Matrix',
      'Create 4-Factor Smart Task Assignment Algorithm',
      'Develop Available Capacity Calculation Formula Engine',
      'Design Responsive Role-Based Navigation Sidebar',
      'Integrate Socket.IO Real-Time Notification Center',
      'Build Daily and Weekly Timesheet Logging Interface',
      'Implement Manager Approval Workflow for Timesheets',
      'Create Leave Request Application & Overlap Validator',
      'Build Department Utilization Recharts Dashboard',
      'Implement Project Effort Estimated vs Actual Variance Table',
      'Construct Drag-and-Drop Task Kanban Board',
      'Develop Calendar View for Sprints and Deadlines',
      'Create Full Text Search & Filter on Tasks View',
      'Build Export Engine for CSV and Printable Reports',
      'Setup Redis Caching for Heatmap Metrics',
      'Configure BullMQ Background Workers for Deadlines',
      'Design Landing Page Hero with Product Visuals',
      'Build Public Features and Architecture Deep-Dive Pages',
      'Implement SEO OpenGraph & Noindex Private Routes',
      'Create MongoDB Aggregation for Department Workload',
      'Build Employee Skill Proficiency Assessment Grid',
      'Implement Organization Hierarchy Multi-level Tree',
      'Create Docker Multi-stage Production Builds',
      'Setup Nginx Reverse Proxy Gzip and SSL Termination',
      'Write End-to-End Vitest/Supertest API Suites',
      'Implement Activity Audit Logging Middleware',
      'Add Task Commenting and Activity Timeline View',
      'Create Zero Capacity Edge-Case Safety Fallbacks',
      'Build Overload Alert Email Dispatch Notification',
      'Implement Dark/Light Mode Tailwind Tokens',
      'Create Role-Based Protected Layout Shells',
      'Build Task Priority Visual Badges and Icons',
      'Setup MongoDB Replica Set Connection Pooling',
      'Implement Task Reassignment History Audit Log',
      'Create Manager Override Justification Modal',
      'Design Clean Modal for Smart Assignment Candidates',
      'Build Team Allocation Percentage Capacity Adjuster',
      'Implement Public Holiday Automatic Calendar Deduction',
      'Create Weekly Timesheet Submission Reminders',
      'Build At-Risk Project Warning Engine',
      'Implement Mobile Responsive Card Drawer Layout',
      'Setup Rate Limiter & Helmet HTTP Security Headers',
      'Build User Profile Settings and Password Update',
      'Create Database Seeder for Realistic Enterprise Demo',
      'Build Notification Mark All as Read Endpoint',
      'Add Unit Tests for Capacity Formula Engine',
      'Add Unit Tests for Smart Assignment Algorithm',
      'Implement Project Key Auto-Incrementation WS-101',
      'Build Quick-Action Task Creator Dialog in Header',
      'Verify 100-200 Concurrent User Aggregation Performance',
      'Finalize Production Deployment Documentation',
    ];

    const tasksToInsert = [];
    const statuses: any[] = ['backlog', 'todo', 'in_progress', 'under_review', 'blocked', 'completed'];
    const priorities: any[] = ['low', 'medium', 'high', 'critical'];

    for (let i = 0; i < taskTitles.length; i++) {
      const assignedEmp = allEmployees[i % allEmployees.length];
      const prj = i % 4 === 0 ? prj1 : i % 4 === 1 ? prj2 : i % 4 === 2 ? prj3 : prj4;
      const st = statuses[i % statuses.length];
      const est = 4 + (i % 5) * 4; // 4, 8, 12, 16, 20 hrs
      const act = st === 'completed' ? est : st === 'in_progress' ? Math.round(est * 0.5) : 0;
      const rem = Math.max(0, est - act);

      const daysOffset = (i % 20) - 5;
      const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysOffset - 3);
      const dueDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysOffset + 4);

      const stageTemplatesWithOwners = DEFAULT_STAGE_TEMPLATES.map((tpl, sIdx) => ({
        title: tpl.title,
        stakeholderRole: tpl.stakeholderRole,
        assignee:
          sIdx === 0
            ? demoLead._id
            : sIdx === 3
            ? demoManager._id
            : allEmployees[(i + sIdx) % allEmployees.length]._id,
      }));

      tasksToInsert.push({
        title: taskTitles[i],
        key: `WS-${101 + i}`,
        description: `Production engineering task for ${taskTitles[i]} adhering to enterprise architecture standards.`,
        project: prj._id,
        department: deptEng._id,
        team: teamFrontend._id,
        assignee: assignedEmp._id,
        creator: demoManager._id,
        priority: priorities[i % priorities.length],
        status: st,
        stages: buildDefaultStagesForStatus(st, stageTemplatesWithOwners),
        estimatedHours: est,
        remainingHours: rem,
        actualHours: act,
        startDate,
        dueDate,
        completedAt: st === 'completed' ? new Date() : undefined,
        requiredSkills: [
          { skillId: skills[0]._id, minProficiency: 3 },
          { skillId: skills[1]._id, minProficiency: 3 },
        ],
        activityHistory: [
          {
            action: 'created',
            performedBy: demoManager._id,
            timestamp: new Date(),
            details: 'Initial sprint task creation',
          },
        ],
      });
    }

    const createdTasks = await Task.insertMany(tasksToInsert);
    console.log(`[Seeder] Created ${createdTasks.length} tasks!`);

    console.log('[Seeder] 12. Creating Approved and Pending Leaves...');
    await Leave.insertMany([
      {
        employeeId: demoEmployee._id,
        organizationId: org._id,
        startDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2),
        endDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3),
        leaveType: 'annual',
        reason: 'Personal family event',
        status: 'approved',
        totalDays: 2,
        totalHours: 16,
        reviewedBy: demoManager._id,
        reviewComment: 'Approved. Enjoy your time off!',
        reviewedAt: new Date(),
      },
      {
        employeeId: additionalEmployees[0]._id,
        organizationId: org._id,
        startDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7),
        endDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 8),
        leaveType: 'casual',
        reason: 'Doctor appointment',
        status: 'pending',
        totalDays: 2,
        totalHours: 16,
      },
    ]);

    console.log('[Seeder] 13. Creating Timesheets...');
    await Timesheet.insertMany([
      {
        employeeId: demoEmployee._id,
        taskId: createdTasks[0]._id,
        projectId: prj1._id,
        date: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
        hoursLogged: 8,
        description: 'Completed JWT authentication and refresh token token rotation middleware',
        status: 'approved',
        approvedBy: demoManager._id,
        approvalComment: 'Great progress and test coverage',
        approvedAt: new Date(),
      },
      {
        employeeId: demoEmployee._id,
        taskId: createdTasks[1]._id,
        projectId: prj1._id,
        date: new Date(),
        hoursLogged: 6.5,
        description: 'Implemented interactive workload heatmap UI component',
        status: 'submitted',
      },
      {
        employeeId: additionalEmployees[1]._id,
        taskId: createdTasks[2]._id,
        projectId: prj1._id,
        date: new Date(),
        hoursLogged: 8,
        description: 'Engineered 4-factor smart task assignment engine with explainability',
        status: 'submitted',
      },
    ]);

    console.log('[Seeder] 14. Creating Notifications...');
    await Notification.insertMany([
      {
        recipientId: demoEmployee._id,
        type: 'task_assigned',
        title: 'New High Priority Task Assigned',
        message: 'You have been assigned to "Implement JWT & Refresh Token Authentication" (WS-101)',
        entityId: createdTasks[0]._id,
        entityType: 'task',
        isRead: false,
      },
      {
        recipientId: demoManager._id,
        type: 'workload_threshold',
        title: 'Team Workload Alert',
        message: '3 team members have reached near-capacity workload this week.',
        entityType: 'workload',
        isRead: false,
      },
      {
        recipientId: demoManager._id,
        type: 'deadline_risk',
        title: 'Task Approaching Deadline',
        message: 'Task WS-105 is due in 48 hours.',
        entityId: createdTasks[4]._id,
        entityType: 'task',
        isRead: true,
      },
    ]);

    console.log('\n======================================================');
    console.log('       WORKSPHERE DATABASE SEEDING COMPLETED          ');
    console.log('======================================================');
    console.log('DEMO ACCOUNTS FOR ENTERPRISE EVALUATION:');
    console.log('1. Admin:     admin@worksphere.io    / Admin@123');
    console.log('2. Manager:   manager@worksphere.io  / Manager@123');
    console.log('3. Team Lead: lead@worksphere.io     / Lead@123');
    console.log('4. Employee:  employee@worksphere.io / Employee@123');
    console.log('======================================================\n');

    process.exit(0);
  } catch (error) {
    console.error('[Seeder] Error during seeding:', error);
    process.exit(1);
  }
};

if (process.argv[1].endsWith('seed.ts') || process.argv[1].endsWith('seed.js')) {
  seedDatabase();
}
