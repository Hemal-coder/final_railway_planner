import client from './client';
export const runWhatIf = (data: any) => client.post('/scenarios/what-if', data);
