import client from './client';
import type { AuthToken, User } from '../types';

export const authApi = {
  login: async (username: string, password: string): Promise<AuthToken> => {
    const formData = new FormData();
    formData.append('username', username);
    formData.append('password', password);
    const response = await client.post<AuthToken>('/auth/login', formData, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    return response.data;
  },

  me: async (): Promise<User> => {
    const response = await client.get<User>('/auth/me');
    return response.data;
  },

  register: async (data: {
    username: string;
    email: string;
    password: string;
    full_name: string;
    role: string;
    department?: string;
  }) => {
    const response = await client.post('/auth/register', data);
    return response.data;
  },
};
