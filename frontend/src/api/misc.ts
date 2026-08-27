import client from './client';
import type { Conflict, Scenario, WhatIfModification, AuditLogEntry, BlockWindow, TrainMovement, Corridor } from '../types';

export const blocksApi = {
  getWindows: async (params?: { corridor_id?: string; date?: string; is_available?: boolean }): Promise<BlockWindow[]> => {
    const query = params ? new URLSearchParams(Object.entries(params).filter(([,v]) => v !== undefined).map(([k,v]) => [k, String(v)])).toString() : '';
    const response = await client.get<BlockWindow[]>(`/blocks/windows${query ? '?' + query : ''}`);
    return Array.isArray(response.data) ? response.data : [];
  },
  getRequests: async (): Promise<unknown[]> => {
    const response = await client.get('/block-requests');
    return Array.isArray(response.data) ? response.data : [];
  },
};

export const trainsApi = {
  list: async (): Promise<unknown[]> => {
    const response = await client.get('/trains');
    return Array.isArray(response.data) ? response.data : [];
  },
  getMovements: async (params?: { corridor_id?: string; date?: string }): Promise<TrainMovement[]> => {
    const query = params ? new URLSearchParams(Object.entries(params).filter(([,v]) => v !== undefined).map(([k,v]) => [k, String(v)])).toString() : '';
    const response = await client.get<TrainMovement[]>(`/trains/movements${query ? '?' + query : ''}`);
    return Array.isArray(response.data) ? response.data : [];
  },
};

export const corridorsApi = {
  list: async (): Promise<Corridor[]> => {
    const response = await client.get<Corridor[]>('/corridors');
    return Array.isArray(response.data) ? response.data : [];
  },
  create: async (data: Partial<Corridor>): Promise<Corridor> => {
    const response = await client.post<Corridor>('/corridors', data);
    return response.data;
  },
};

export const conflictsApi = {
  list: async (runId?: string): Promise<Conflict[]> => {
    const url = runId ? `/planning/${runId}/conflicts` : '/conflicts';
    const response = await client.get<Conflict[]>(url);
    return Array.isArray(response.data) ? response.data : [];
  },
};

export const scenariosApi = {
  create: async (data: { name: string; base_planning_run_id?: string; modifications: WhatIfModification[] }): Promise<Scenario> => {
    const response = await client.post<Scenario>('/scenarios', data);
    return response.data;
  },
  list: async (): Promise<Scenario[]> => {
    const response = await client.get<Scenario[]>('/scenarios');
    return Array.isArray(response.data) ? response.data : [];
  },
  get: async (id: string): Promise<Scenario> => {
    const response = await client.get<Scenario>(`/scenarios/${id}`);
    return response.data;
  },
  run: async (id: string): Promise<unknown> => {
    const response = await client.post(`/scenarios/${id}/run`);
    return response.data;
  },
};

export const auditApi = {
  list: async (params?: { user_id?: string; action?: string; entity_type?: string; date_from?: string; date_to?: string }): Promise<AuditLogEntry[]> => {
    const query = params ? new URLSearchParams(Object.entries(params).filter(([,v]) => v !== undefined).map(([k,v]) => [k, String(v)])).toString() : '';
    const response = await client.get<AuditLogEntry[]>(`/audit${query ? '?' + query : ''}`);
    return Array.isArray(response.data) ? response.data : [];
  },
};
