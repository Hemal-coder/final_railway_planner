import client from './client';
import type {
  PlanningRun,
  OptimizedBlock,
  ScheduledTask,
  Conflict,
  PlanningConfig,
} from '../types';

export const planningApi = {
  generate: async (config: PlanningConfig): Promise<PlanningRun> => {
    const response = await client.post<PlanningRun>('/planning/generate', config);
    return response.data;
  },

  list: async (): Promise<PlanningRun[]> => {
    const response = await client.get<PlanningRun[]>('/planning');
    return Array.isArray(response.data) ? response.data : [];
  },

  get: async (runId: string): Promise<PlanningRun> => {
    const response = await client.get<PlanningRun>(`/planning/${runId}`);
    return response.data;
  },

  getBlocks: async (runId: string): Promise<OptimizedBlock[]> => {
    const response = await client.get<OptimizedBlock[]>(`/planning/${runId}/blocks`);
    return Array.isArray(response.data) ? response.data : [];
  },

  getScheduledTasks: async (runId: string): Promise<ScheduledTask[]> => {
    const response = await client.get<ScheduledTask[]>(`/planning/${runId}/scheduled-tasks`);
    return Array.isArray(response.data) ? response.data : [];
  },

  getConflicts: async (runId: string): Promise<Conflict[]> => {
    const response = await client.get<Conflict[]>(`/planning/${runId}/conflicts`);
    return Array.isArray(response.data) ? response.data : [];
  },

  getExplanation: async (runId: string): Promise<Record<string, unknown>> => {
    const response = await client.get(`/planning/${runId}/explanation`);
    return response.data;
  },

  approve: async (runId: string, notes?: string): Promise<PlanningRun> => {
    const response = await client.post<PlanningRun>(`/planning/${runId}/approve`, { notes });
    return response.data;
  },

  reject: async (runId: string, reason: string): Promise<PlanningRun> => {
    const response = await client.post<PlanningRun>(`/planning/${runId}/reject`, { reason });
    return response.data;
  },

  getWeekly: async (dateFrom: string, dateTo: string): Promise<unknown> => {
    const response = await client.get(`/planning/weekly?date_from=${dateFrom}&date_to=${dateTo}`);
    return response.data;
  },

  getMonthly: async (year: number, month: number): Promise<unknown> => {
    const response = await client.get(`/planning/monthly?year=${year}&month=${month}`);
    return response.data;
  },
};
