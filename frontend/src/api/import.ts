import client from './client';
import type { ImportResult, ImportStatus } from '../types';

export const importApi = {
  uploadFile: async (
    file: File,
    sourceSystem: string
  ): Promise<{
    file_id: string;
    columns: string[];
    sample_rows: Record<string, unknown>[];
    suggested_mapping: Record<string, string>;
    total_rows: number;
    detected_schema: Record<string, string>;
  }> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('source_system', sourceSystem);
    const response = await client.post('/import/upload-file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    });
    return response.data;
  },

  validate: async (params: {
    file_id: string;
    source_system: string;
    field_mapping: Record<string, string>;
  }): Promise<{
    valid_count: number;
    invalid_count: number;
    errors: Array<{ row: number; errors: string[] }>;
    warnings: string[];
    sample_invalid: Record<string, unknown>[];
  }> => {
    const response = await client.post('/import/validate', params);
    return response.data;
  },

  confirm: async (params: {
    file_id: string;
    source_system: string;
    field_mapping: Record<string, string>;
  }): Promise<ImportResult> => {
    const response = await client.post<ImportResult>('/import/confirm', params);
    return response.data;
  },

  getStatus: async (): Promise<Record<string, ImportStatus>> => {
    const response = await client.get<Record<string, ImportStatus>>('/import/status');
    return response.data;
  },

  getFieldMapping: async (sourceSystem: string): Promise<Record<string, string>> => {
    const response = await client.get<Record<string, string>>(`/import/field-mapping/${sourceSystem}`);
    return response.data;
  },

  saveFieldMapping: async (sourceSystem: string, mapping: Record<string, string>): Promise<void> => {
    await client.post(`/import/field-mapping/${sourceSystem}`, mapping);
  },
};
