# WorkSphere – Centralized Team Workload & Intelligent Task Management System

[![WorkSphere CI/CD](https://github.com/worksphere-enterprise/worksphere/actions/workflows/ci.yml/badge.svg)](https://github.com/worksphere-enterprise/worksphere)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14.2-black.svg)](https://nextjs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-4.21-green.svg)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7.0-brightgreen.svg)](https://www.mongodb.com/)
[![Docker](https://img.shields.io/badge/Docker-Enabled-2496ED.svg)](https://www.docker.com/)

**WorkSphere** is a production-ready enterprise workforce management and resource planning web application engineered for high-concurrency enterprise environments.

It completely replaces spreadsheets, emails, and disconnected tools with real-time mathematical capacity calculation, an interactive workload heatmap, and an explainable 4-factor deterministic smart task assignment recommendation engine.

---

## 🚀 Key Features

1. **Role-Based Workspaces & Dashboards**:
   - **Admin**: Full organizational management, centres, departments, teams, employees, holiday calendars, audit trail.
   - **Manager**: Department capacity overview, overload detection, timesheet & leave approvals, project effort tracking.
   - **Team Lead**: Sprint execution, task distribution, blocked task resolution, member availability.
   - **Employee**: My tasks, 7-day capacity forecast, daily/weekly logged hours, timesheet submission, leave applications.

2. **Available Capacity Mathematical Engine**:
   $$\text{Available Capacity} = \text{Scheduled Working Hours} - \text{Approved Leave Hours} - \text{Public Holiday Hours}$$
   - Deduplicates holidays and leaves on identical calendar days.
   - Accommodates custom working schedules (e.g. 8h/day, 5 days/week).
   - Handles zero-capacity days safely without division-by-zero errors.

3. **Interactive Workload Heatmap Matrix**:
   - Employees vertically $\times$ Days horizontally.
   - Categorized by configurable thresholds:
     - **0% – 69%**: Underutilized (Emerald Green)
     - **70% – 89%**: Balanced (Royal Blue)
     - **90% – 100%**: Near Capacity (Amber)
     - **> 100%**: Overloaded (Crimson Red)
   - Clickable cell drill-down showing exact tasks, leaves, and holidays on any given day.

4. **Explainable Smart Task Assignment Engine**:
   - Evaluates candidates using a weighted 4-factor formula:
     $$\text{Score} = (S_{\text{skill}} \times 0.40) + (C_{\text{cap}} \times 0.35) + (A_{\text{avail}} \times 0.15) + (P_{\text{suit}} \times 0.10)$$
   - Returns Top 3 candidate recommendations with matched skills, capacity headroom, and plain-English reasoning.
   - Supports Manager Acceptance or Manual Override with audit trail logging.
   - **Never auto-assigns without manager approval**.

5. **Timesheets & Effort Variance Accounting**:
   - Employees record daily actual hours against assigned tasks.
   - Only approved timesheets update project spent hours and actual effort reporting.

6. **Enterprise Analytics & CSV / PDF Reporting**:
   - Department utilization comparison and workforce distribution charts.
   - Project estimated vs. actual hours variance table.
   - One-click CSV and printable PDF export.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons, Recharts, Zustand, Date-fns |
| **Backend** | Node.js 22, Express.js, TypeScript, REST Architecture, JWT Auth, bcryptjs, Mongoose ODM, Zod, Socket.IO |
| **Databases** | MongoDB 7.0 (ReplicaSet / Primary), Redis 7.2 (Cache, Queues, Alerts) |
| **Background Worker** | BullMQ + Redis Background Job Processing |
| **DevOps & Ingress** | Docker, Multi-Stage Dockerfiles, Docker Compose, Nginx Reverse Proxy, GitHub Actions CI/CD |
| **Testing** | Vitest, Supertest |

---

## 👥 Enterprise Role Perspectives & Demo Accounts

For client evaluation and system walkthroughs, the database includes pre-seeded demo accounts for all four roles:

| Role | Email | Password | Primary Responsibilities |
|---|---|---|---|
| **Admin** | `pranithasaripudi@gmail.com` | `Pranitha9` | Complete org setup, centres, departments, teams, audit logs |
| **Manager** | `manager@worksphere.io` | `Manager@123` | Approvals (leaves/timesheets), department capacity, smart task assignment |
| **Team Lead** | `lead@worksphere.io` | `Lead@123` | Sprint task board, blocker resolution, availability tracking |
| **Employee** | `employee@worksphere.io` | `Employee@123` | Personal workload, task execution, timesheet logging, leave requests |

> **Evaluator Tip**: You can also use the **Demo Role Switcher** dropdown in the top navigation bar of the application to switch between any perspective in 1 click!

---

## ⚡ Quick Start (Local Development)

### Prerequisites
- Node.js 20+ (v22 recommended)
- MongoDB instance running locally on `localhost:27017` (or via Docker)
- Redis running on `localhost:6379` (optional in development; auto-degrades gracefully if unavailable)

### 1. Clone & Configure Environment
```bash
git clone https://github.com/worksphere-enterprise/worksphere.git
cd worksphere
cp .env.example .env
```

### 2. Seed Realistic Demo Data
Populates 1 Organization, 2 Centres, 4 Departments, 8 Teams, 30 Employees, Projects, 50+ Tasks, Skills, Leaves, Holidays, and Timesheets:
```bash
npm --prefix backend run seed
```

### 3. Start Backend & Frontend
In separate terminal windows:

```bash
# Terminal 1: Backend Express API & WebSockets (Port 5000)
npm --prefix backend run dev

# Terminal 2: Next.js Frontend (Port 3000)
npm --prefix frontend run dev

# Terminal 3: BullMQ Background Worker (Optional)
npm --prefix worker run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🐳 Docker Production Deployment

The entire WorkSphere stack is containerized with multi-stage production Dockerfiles, non-root users, persistent data volumes, and an Nginx reverse proxy.

```bash
# Build and start all 6 micro-services
docker compose up --build -d
```

### Services Started:
1. `worksphere-nginx` (Port 80 / 443)
2. `worksphere-frontend` (Port 3000)
3. `worksphere-backend` (Port 5000)
4. `worksphere-worker` (Background BullMQ consumer)
5. `worksphere-mongodb` (Port 27017, persistent volume `mongo-data`)
6. `worksphere-redis` (Port 6379, persistent volume `redis-data`)

Once running, navigate to:
- **Application**: [http://localhost](http://localhost) (or [http://localhost:3000](http://localhost:3000))
- **REST API Docs (Swagger)**: [http://localhost:5000/api/docs](http://localhost:5000/api/docs)
- **API Health Check**: [http://localhost:5000/health](http://localhost:5000/health)

To stop services:
```bash
docker compose down
```

---

## 🧪 Automated Testing

WorkSphere includes automated unit tests covering mathematical calculations, capacity formulas, zero-headroom edge cases, workload categorization thresholds, and deterministic smart assignment ranking:

```bash
npm --prefix backend test
```

---

## 📚 REST API Reference Summary

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/auth/login` | Authenticate user & issue JWT + refresh token |
| `GET` | `/api/v1/dashboard/stats` | Role-specific aggregated KPI metrics |
| `GET` | `/api/v1/workload/heatmap` | Interactive workforce utilization heatmap matrix |
| `GET` | `/api/v1/capacity/:employeeId` | Detailed capacity breakdown and schedule forecast |
| `POST` | `/api/v1/assignments/recommend` | 4-factor smart task recommendation engine |
| `POST` | `/api/v1/assignments/confirm` | Confirm assignment / manager override with audit log |
| `GET` | `/api/v1/tasks` | Filterable sprint tasks (Kanban / List) |
| `POST` | `/api/v1/tasks` | Create new task with required skills |
| `GET` | `/api/v1/timesheets` | List timesheet entries |
| `POST` | `/api/v1/timesheets` | Submit daily/weekly timesheet |
| `PATCH` | `/api/v1/timesheets/:id/approve` | Manager timesheet approval |
| `GET` | `/api/v1/leaves` | List leave requests |
| `POST` | `/api/v1/leaves` | Apply for leave (with date overlap check) |
| `GET` | `/api/v1/reports/utilization` | Department-level capacity aggregation |
| `GET` | `/api/v1/reports/projects` | Estimated vs. actual project effort variance |
| `GET` | `/api/v1/reports/export` | Download real-time report as CSV |

Full OpenAPI specification is available at `/api/docs`.

---

## 🏛️ System Architecture

### Capacity Ledger & Workload Data Flow

![WorkSphere Capacity Ledger Data Flow](docs/capacity-ledger-architecture.jpg)

The platform functions as a centralized **Capacity Ledger** tracking hours per person per day:
1. **Four Continuous Inputs**:
   - **Work Calendar**: Standard working hours and weekly shift rules.
   - **Approved Leave**: Planned vacations, sick leaves, and public holidays with automatic date deduplication.
   - **Task Estimates**: Planned hours distributed across active sprint tasks.
   - **Logged Time**: Timesheets capturing verified employee effort.
2. **Central Processing**:
   - Real-time aggregation of available headroom vs planned workload per person per day.
3. **Three Core Operational Actions**:
   - **Smart Assignment**: Identifies eligible employees with room and matching skill proficiencies.
   - **Overload Alerts**: Proactively flags capacity violations before delivery delays or burnout.
   - **Multi-Level Dashboards**: Role-specific analytics rollup by Person, Team, Department, and Centre.

---

```mermaid
flowchart TD
    Users["End Users (Admin, Manager, Team Lead, Employee)"] --> Nginx["Nginx Reverse Proxy (Port 80/443)"]
    Nginx -->|/ & UI routes| Frontend["Next.js App Router Frontend (Port 3000)"]
    Nginx -->|/api & /socket.io| Backend["Express.js + TypeScript Backend (Port 5000)"]

    Backend <--> MongoDB[("MongoDB 7.0 Persistence")]
    Backend <--> Redis[("Redis 7.2 Caching & Queues")]
    Backend --> BullMQ["BullMQ Job Queue"]
    BullMQ --> Worker["Background Alert Worker"]

    Backend <--> SocketIO["Socket.IO Real-Time Engine"]
    SocketIO -.->|Push Notifications| Frontend
```

---

## 🏆 Enterprise Production Requirements Checklist

- [x] All 4 roles implemented with backend RBAC security middleware
- [x] Responsive layout with collapsible sidebar and top navigation
- [x] Available capacity formula with holiday & leave deduplication
- [x] Interactive workload heatmap with cell drill-downs
- [x] 4-factor deterministic smart task assignment recommendation
- [x] Multi-team employee memberships without duplicate user records
- [x] Timesheets with manager approval and estimated vs actual tracking
- [x] Recharts analytics with CSV and printable PDF exports
- [x] Socket.IO real-time notification engine
- [x] Complete Docker Compose orchestration with health checks
- [x] Seeder script with 1 Org, 2 Centres, 4 Depts, 8 Teams, 35 Employees, 50+ Tasks
- [x] Zero compilation errors across both backend and frontend

---

**WorkSphere** – Centralized Team Workload & Intelligent Task Management System.
Enterprise Workforce Intelligence & Planning Edition.
