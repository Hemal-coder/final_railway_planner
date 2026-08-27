import client from './client';

export const scenariosApi = {
  getEntities: async (): Promise<any> => {
    const response = await client.get('/scenarios/entities');
    return response.data;
  },

  create: async (data: {
    name?: string;
    base_planning_run_id?: string;
    modifications?: any[];
    natural_language_query?: string;
  }): Promise<any> => {
    const response = await client.post('/scenarios', data);
    return response.data;
  },

  list: async (): Promise<any[]> => {
    const response = await client.get('/scenarios');
    return Array.isArray(response.data) ? response.data : [];
  },

  get: async (id: string): Promise<any> => {
    const response = await client.get(`/scenarios/${id}`);
    return response.data;
  },

  run: async (id: string): Promise<any> => {
    const response = await client.post(`/scenarios/${id}/run`);
    return response.data;
  },

  accept: async (id: string): Promise<any> => {
    const response = await client.post(`/scenarios/${id}/accept`);
    return response.data;
  },

  discard: async (id: string): Promise<any> => {
    const response = await client.post(`/scenarios/${id}/discard`);
    return response.data;
  },
};

export const calendarApi = {
  getWeekly: async (startDate?: string, endDate?: string): Promise<any> => {
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    const query = params.toString();
    const response = await client.get(`/calendar/weekly${query ? '?' + query : ''}`);
    return response.data;
  },

  getMonthly: async (year?: number, month?: number): Promise<any> => {
    const params = new URLSearchParams();
    if (year) params.append('year', String(year));
    if (month) params.append('month', String(month));
    const query = params.toString();
    const response = await client.get(`/calendar/monthly${query ? '?' + query : ''}`);
    return response.data;
  },
};
