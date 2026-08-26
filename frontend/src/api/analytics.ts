import client from './client';
import type { DashboardMetrics, BeforeAfterMetrics } from '../types';

export const analyticsApi = {
  getDashboard: async (): Promise<DashboardMetrics> => {
    const response = await client.get<DashboardMetrics>('/analytics/dashboard');
    return response.data;
  },

  getBeforeAfter: async (runId: string): Promise<BeforeAfterMetrics> => {
    const response = await client.get<BeforeAfterMetrics>(`/analytics/before-after/${runId}`);
    return response.data;
  },

  getAssetAvailability: async (): Promise<unknown> => {
    const response = await client.get('/analytics/asset-availability');
    return response.data;
  },

  getDepartmentWorkload: async (): Promise<unknown> => {
    const response = await client.get('/analytics/department-workload');
    return response.data;
  },

  getBacklogTrend: async (): Promise<unknown> => {
    const response = await client.get('/analytics/backlog-trend');
    return response.data;
  },
};
