import React from 'react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { auditApi } from '../api/misc';
import { Download, Search, ChevronDown, ChevronUp } from 'lucide-react';

export default function AuditLog() {
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data: logs, isLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => auditApi.list()
  });

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">System Audit Log</h1>
          <p className="page-subtitle">Track system modifications and approvals</p>
        </div>
        <button className="btn-secondary flex items-center gap-2"><Download size={16}/> Export CSV</button>
      </div>

      <div className="card space-y-4 p-0">
        <div className="p-4 border-b border-slate-800 flex gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input type="text" placeholder="Search logs..." className="input-field pl-9 bg-slate-950" />
          </div>
          <select className="input-field w-auto bg-slate-950">
            <option value="">All Actions</option>
            <option value="approve_plan">Approve Plan</option>
            <option value="upload_data">Upload Data</option>
          </select>
        </div>

        <div className="overflow-x-auto p-4 pt-0">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="text-slate-500 text-xs border-b border-slate-800">
                <th className="pb-3 font-medium">Timestamp</th>
                <th className="pb-3 font-medium">User</th>
                <th className="pb-3 font-medium">Action</th>
                <th className="pb-3 font-medium">Entity Type</th>
                <th className="pb-3 font-medium">Entity ID</th>
                <th className="pb-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {isLoading ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-500">Loading...</td></tr>
              ) : (
                logs?.map((log: any) => (
                  <React.Fragment key={log.id}>
                    <tr className="hover:bg-slate-900/50 cursor-pointer group" onClick={() => setExpanded(expanded === log.id ? null : log.id)}>
                      <td className="py-3 text-slate-400 font-mono text-xs">{new Date(log.timestamp).toLocaleString()}</td>
                      <td className="py-3 text-slate-300">{log.user_id}</td>
                      <td className="py-3"><span className="badge-low">{log.action}</span></td>
                      <td className="py-3 text-slate-400 uppercase text-xs">{log.entity_type}</td>
                      <td className="py-3 text-blue-400 font-mono text-xs">{log.entity_id}</td>
                      <td className="py-3 text-right text-slate-500">
                        {expanded === log.id ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
                      </td>
                    </tr>
                    {expanded === log.id && (
                      <tr>
                        <td colSpan={6} className="p-4 bg-slate-950 border-b border-slate-800">
                          <pre className="text-xs text-emerald-400/80 font-mono overflow-x-auto">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
