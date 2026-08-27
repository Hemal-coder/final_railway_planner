import client from './client';
import type { MaintenanceTask, PaginatedResponse } from '../types';

export interface TaskFilters {
  status?: string;
  department?: string;
  severity?: string;
  corridor_id?: string;
  overdue_only?: boolean;
  page?: number;
  page_size?: number;
}

export const maintenanceApi = {
  list: async (filters: TaskFilters = {}): Promise<{ items: MaintenanceTask[]; total: number }> => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== '') params.append(k, String(v));
    });
    const response = await client.get(`/maintenance?${params.toString()}`);
    // Backend may return array or paginated response
    if (Array.isArray(response.data)) {
      return { items: response.data, total: response.data.length };
    }
    return response.data;
  },

  get: async (id: string): Promise<MaintenanceTask> => {
    const response = await client.get<MaintenanceTask>(`/maintenance/${id}`);
    return response.data;
  },

  create: async (data: Partial<MaintenanceTask>): Promise<MaintenanceTask> => {
    const response = await client.post<MaintenanceTask>('/maintenance', data);
    return response.data;
  },

  update: async (id: string, data: Partial<MaintenanceTask>): Promise<MaintenanceTask> => {
    const response = await client.put<MaintenanceTask>(`/maintenance/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await client.delete(`/maintenance/${id}`);
  },

  calculatePriorities: async (): Promise<{ updated: number; message: string }> => {
    const response = await client.post('/maintenance/calculate-priorities');
    return response.data;
  },
};
