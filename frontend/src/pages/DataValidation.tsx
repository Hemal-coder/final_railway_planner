import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { importApi } from '../api/import';
import { RefreshCw, Database } from 'lucide-react';

export default function DataValidation() {
  const { data: status, isLoading, refetch } = useQuery({
    queryKey: ['import-history'],
    queryFn: importApi.getStatus // In a real app this might be a getHistory call
  });

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Data Validation & History</h1>
          <p className="page-subtitle">Review import logs and validation errors</p>
        </div>
        <button onClick={() => refetch()} className="btn-secondary flex items-center gap-2">
          <RefreshCw size={16} />Refresh
        </button>
      </div>

      <div className="card">
        {!status ? (
          <div className="text-center py-8 text-slate-500">
            <Database size={32} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">No import history found.</p>
          </div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="text-slate-500 text-xs border-b border-slate-800">
                <th className="pb-3 font-medium">Source</th>
                <th className="pb-3 font-medium">Last Import Date</th>
                <th className="pb-3 font-medium">Total Records</th>
                <th className="pb-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {Object.entries(status).map(([key, val]: [string, any]) => (
                <tr key={key} className="hover:bg-slate-800/30 transition-colors group cursor-pointer">
                  <td className="py-3 text-slate-200 uppercase">{key}</td>
                  <td className="py-3 text-slate-400">{val.last_import || 'N/A'}</td>
                  <td className="py-3 text-slate-300">{val.record_count || 0}</td>
                  <td className="py-3">
                    {val.connected ? (
                      <span className="badge-low">Success</span>
                    ) : (
                      <span className="badge-medium">Pending</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
