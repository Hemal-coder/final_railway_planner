import client from './client';
export const getBlocks = () => client.get('/blocks');
