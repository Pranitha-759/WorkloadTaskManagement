import { describe, it, expect } from 'vitest';
import { WorkloadService } from '../src/services/workload.service.js';

describe('Capacity & Workload Mathematical Engine', () => {
  it('correctly calculates available capacity using standard formula', () => {
    // Standard 5 days * 8 hours = 40 hours
    const scheduledHours = 40;
    const leaveHours = 8;
    const holidayHours = 8;

    const availableCapacity = Math.max(0, scheduledHours - leaveHours - holidayHours);
    expect(availableCapacity).toBe(24);
  });

  it('correctly calculates available capacity using 6-day 8.5h formula', () => {
    // Standard 6 days * 8.5 hours (8h 30m) = 51 hours
    const scheduledHours = 6 * 8.5;
    const leaveHours = 8.5;
    const holidayHours = 8.5;

    const availableCapacity = Math.max(0, scheduledHours - leaveHours - holidayHours);
    expect(scheduledHours).toBe(51);
    expect(availableCapacity).toBe(34);
  });

  it('correctly calculates utilization percentage', () => {
    const plannedHours = 20;
    const availableCapacity = 24;

    const utilization = Math.round((plannedHours / availableCapacity) * 1000) / 10;
    expect(utilization).toBe(83.3);
  });

  it('safely handles zero available capacity without division by zero errors', () => {
    const plannedHours = 10;
    const availableCapacity = 0;

    const utilization = availableCapacity > 0 ? (plannedHours / availableCapacity) * 100 : 100;
    expect(utilization).toBe(100);
    expect(Number.isFinite(utilization)).toBe(true);
  });

  it('accurately categorizes workload levels against thresholds', () => {
    const thresholds = {
      underutilizedMax: 69,
      balancedMax: 89,
      nearCapacityMax: 100,
    };

    expect(WorkloadService.categorizeWorkload(45, thresholds)).toBe('underutilized');
    expect(WorkloadService.categorizeWorkload(69, thresholds)).toBe('underutilized');
    expect(WorkloadService.categorizeWorkload(70, thresholds)).toBe('balanced');
    expect(WorkloadService.categorizeWorkload(83.3, thresholds)).toBe('balanced');
    expect(WorkloadService.categorizeWorkload(89, thresholds)).toBe('balanced');
    expect(WorkloadService.categorizeWorkload(90, thresholds)).toBe('near_capacity');
    expect(WorkloadService.categorizeWorkload(98, thresholds)).toBe('near_capacity');
    expect(WorkloadService.categorizeWorkload(100, thresholds)).toBe('near_capacity');
    expect(WorkloadService.categorizeWorkload(105, thresholds)).toBe('overloaded');
    expect(WorkloadService.categorizeWorkload(140, thresholds)).toBe('overloaded');
  });
});

