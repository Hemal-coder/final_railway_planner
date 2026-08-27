import React from 'react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { conflictsApi } from '../api/misc';
import { AlertTriangle, Filter, CheckCircle2, ShieldAlert } from 'lucide-react';

export default function ConflictAnalysis() {
  const [filter, setFilter] = useState('all');

  const { data: conflicts, isLoading } = useQuery({
    queryKey: ['conflicts'],
    queryFn: () => conflictsApi.list()
  });

  const summary = {
    train: conflicts?.filter((c:any) => c.type === 'train_conflict').length || 0,
    resource: conflicts?.filter((c:any) => c.type === 'resource_shortage').length || 0,
    deadline: conflicts?.filter((c:any) => c.type === 'deadline_miss').length || 0,
  };

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Conflict Analysis</h1>
          <p className="page-subtitle">Detect and resolve schedule incompatibilities</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="card bg-red-900/10 border-red-900/30">
          <div className="text-slate-400 text-sm mb-1">Train Movement Conflicts</div>
          <div className="text-2xl text-red-400 font-bold">{summary.train}</div>
        </div>
        <div className="card bg-amber-900/10 border-amber-900/30">
          <div className="text-slate-400 text-sm mb-1">Resource Overlap</div>
          <div className="text-2xl text-amber-400 font-bold">{summary.resource}</div>
        </div>
        <div className="card bg-orange-900/10 border-orange-900/30">
          <div className="text-slate-400 text-sm mb-1">Deadline Violations</div>
          <div className="text-2xl text-orange-400 font-bold">{summary.deadline}</div>
        </div>
      </div>

      <div className="card">
        <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-800">
          <h3 className="font-semibold text-slate-200">Active Conflicts</h3>
          <select value={filter} onChange={e => setFilter(e.target.value)} className="input-field py-1 w-auto">
            <option value="all">All Types</option>
            <option value="train">Train Conflicts</option>
            <option value="resource">Resource Issues</option>
          </select>
        </div>

        {isLoading ? (
          <div className="text-center py-8 text-slate-500">Scanning for conflicts...</div>
        ) : !conflicts || ((Array.isArray(conflicts) ? conflicts : (conflicts as any).items || []).length) === 0 ? (
          <div className="text-center py-12">
            <CheckCircle2 size={48} className="mx-auto mb-4 text-emerald-500 opacity-50" />
            <h3 className="text-lg text-slate-300 font-medium">No conflicts detected</h3>
            <p className="text-slate-500 text-sm mt-1">Current block plan is perfectly feasible</p>
          </div>
        ) : (
          <div className="space-y-4">
            {(Array.isArray(conflicts) ? conflicts : (conflicts as any).items || []).map((c: any) => (
              <div key={c.id} className="bg-slate-950 border border-slate-800 rounded-lg p-4 flex gap-4">
                <div className="mt-1">
                  <ShieldAlert size={20} className={c.severity === 'critical' ? 'text-red-500' : 'text-amber-500'} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-slate-200">{c.title || 'Schedule Conflict'}</span>
                    <span className={`badge-${c.severity === 'critical' ? 'critical' : 'medium'}`}>{c.severity}</span>
                  </div>
                  <p className="text-sm text-slate-400 mb-3">{c.description}</p>
                  <div className="bg-slate-900 p-3 rounded text-sm text-slate-300 border border-slate-800/50">
                    <span className="text-blue-400 font-medium">AI Suggestion:</span> {c.suggested_resolution}
                  </div>
                </div>
                <div className="flex flex-col gap-2 justify-center">
                  <button className="btn-primary text-sm py-1.5 px-4">Resolve</button>
                  <button className="btn-secondary text-sm py-1.5 px-4">Ignore</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
