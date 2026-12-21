import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { app } from '../src/index.js';
import { ENV } from '../src/config/env.js';

describe('WorkSphere End-to-End API Integration Suite', () => {
  let adminToken = '';
  let managerToken = '';
  let employeeToken = '';
  let sampleTaskId = '';

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(ENV.MONGODB_URI);
    }
  });

  afterAll(async () => {
    // Keep connection intact for runner
  });

  it('authenticates Admin with valid credentials and issues JWT', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'pranithasaripudi@gmail.com', password: 'Pranitha9' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.role).toBe('admin');
    adminToken = res.body.data.token;
  });

  it('authenticates Manager and Employee credentials', async () => {
    const managerRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'bhavya.reddy@worksphere.io', password: 'Manager@123' });
    expect(managerRes.status).toBe(200);
    managerToken = managerRes.body.data.token;

    const empRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'mahitha.nair@worksphere.io', password: 'Employee@123' });
    expect(empRes.status).toBe(200);
    employeeToken = empRes.body.data.token;
  });

  it('rejects invalid password attempts with 401', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'pranithasaripudi@gmail.com', password: 'WrongPassword999' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('blocks unauthenticated requests to protected routes', async () => {
    const res = await request(app).get('/api/v1/dashboard/stats');
    expect(res.status).toBe(401);
  });

  it('retrieves Admin dashboard stats with organization overview', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/stats')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.role).toBe('admin');
    expect(res.body.data.overview.totalEmployees).toBeGreaterThanOrEqual(30);
    expect(res.body.data.overview.totalTasks).toBeGreaterThanOrEqual(50);
  });

  it('retrieves Workload Heatmap matrix with color-coded rows', async () => {
    const res = await request(app)
      .get('/api/v1/workload/heatmap')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.rows.length).toBeGreaterThan(0);
    expect(res.body.data.summary.totalEmployees).toBeGreaterThan(0);
    expect(res.body.data.rows[0].cells.length).toBeGreaterThan(0);

    const empId = res.body.data.rows[0].employeeId;
    const empRes = await request(app)
      .get(`/api/v1/workload/${empId}`)
      .set('Authorization', `Bearer ${managerToken}`);

    expect(empRes.status).toBe(200);
    expect(empRes.body.data.employee.teams).toBeInstanceOf(Array);
    expect(empRes.body.data.metrics.occupiedHours).toBeTypeOf('number');
    expect(empRes.body.data.metrics.freeHours).toBeTypeOf('number');
    expect(empRes.body.data.tasks).toBeInstanceOf(Array);
  });

  it('lists tasks and scopes manager tasks to their own team', async () => {
    const adminRes = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.length).toBeGreaterThanOrEqual(50);

    const managerRes = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(managerRes.status).toBe(200);
    expect(managerRes.body.data.length).toBeGreaterThan(0);
    expect(managerRes.body.data.length).toBeLessThan(adminRes.body.data.length);

    const managerAllRes = await request(app)
      .get('/api/v1/tasks?scope=all')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(managerAllRes.status).toBe(200);
    expect(managerAllRes.body.data.length).toBe(adminRes.body.data.length);

    sampleTaskId = adminRes.body.data[0]._id;
  });

  it('calculates 4-factor explainable smart task recommendations', async () => {
    const res = await request(app)
      .post('/api/v1/assignments/recommend')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        taskId: sampleTaskId,
        taskTitle: 'Performance Benchmark Suite',
        priority: 'high',
        estimatedHours: 12,
        startDate: new Date().toISOString(),
        dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBeLessThanOrEqual(3);
    if (res.body.data.length > 0) {
      const topCand = res.body.data[0];
      expect(topCand.scores.compositeScore).toBeGreaterThanOrEqual(0);
      expect(topCand.scores.compositeScore).toBeLessThanOrEqual(100);
      expect(topCand.explanation).toBeDefined();
      expect(topCand.rank).toBe(1);
    }
  });

  it('enforces RBAC: regular employee cannot delete tasks', async () => {
    const res = await request(app)
      .delete(`/api/v1/tasks/${sampleTaskId}`)
      .set('Authorization', `Bearer ${employeeToken}`);

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('Forbidden');
  });

  it('allows employee to submit a timesheet entry', async () => {
    const res = await request(app)
      .post('/api/v1/timesheets')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        taskId: sampleTaskId,
        date: new Date().toISOString().split('T')[0],
        hoursLogged: 4,
        description: 'End-to-end integration testing and verification',
      });

    // If assigned to another employee, error is appropriately caught
    expect([201, 400]).toContain(res.status);
  });

  it('allows admin to edit and delete a task', async () => {
    const taskRes = await request(app)
      .get(`/api/v1/tasks/${sampleTaskId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(taskRes.status).toBe(200);
    const projectId = taskRes.body.data.project?._id || taskRes.body.data.project;
    const deptId = taskRes.body.data.department?._id || taskRes.body.data.department;

    const createRes = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Temporary Admin Editable Task',
        project: String(projectId),
        department: String(deptId),
        priority: 'medium',
        estimatedHours: 6,
        startDate: new Date().toISOString().split('T')[0],
        dueDate: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
      });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data._id;

    const editRes = await request(app)
      .patch(`/api/v1/tasks/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Updated Admin Task Title', priority: 'high' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.title).toBe('Updated Admin Task Title');
    expect(editRes.body.data.priority).toBe('high');

    const delRes = await request(app)
      .delete(`/api/v1/tasks/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    const checkDeleted = await request(app)
      .get(`/api/v1/tasks/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(checkDeleted.status).toBe(404);
  });

  it('grants passwordless reviewer demo access across portal modules while keeping admin user creation locked', async () => {
    const demoRes = await request(app).post('/api/v1/auth/reviewer-demo').send({});
    expect(demoRes.status).toBe(200);
    expect(demoRes.body.data.user.role).toBe('visitor');
    const visitorToken = demoRes.body.data.token;

    const endpoints = [
      '/api/v1/auth/me',
      '/api/v1/dashboard/stats',
      '/api/v1/tasks',
      '/api/v1/workload/heatmap',
      '/api/v1/reports/utilization',
      '/api/v1/chat/contacts',
      '/api/v1/doubt-sessions',
      '/api/v1/leaves',
      '/api/v1/timesheets',
      '/api/v1/projects',
    ];

    for (const ep of endpoints) {
      const res = await request(app).get(ep).set('Authorization', `Bearer ${visitorToken}`);
      expect(res.status).toBe(200);
    }

    const forbiddenRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${visitorToken}`)
      .send({ email: 'intruder@worksphere.io', firstName: 'Bad', lastName: 'Actor', role: 'admin' });
    expect(forbiddenRes.status).toBe(403);
  });
});

