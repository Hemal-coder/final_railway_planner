import React from 'react';
import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { maintenanceApi } from '../api/maintenance';
import { Search, Filter, Download, Zap, ChevronDown, ChevronUp } from 'lucide-react';
import toast from 'react-hot-toast';

export default function MaintenanceTasks() {
  const [filters, setFilters] = useState({ dept: '', severity: '', status: '', search: '' });
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const { data: tasks, isLoading, refetch } = useQuery({
    queryKey: ['tasks', filters],
    queryFn: () => maintenanceApi.list(filters),
  });

  const calcMutation = useMutation({
    mutationFn: maintenanceApi.calculatePriorities,
    onSuccess: () => {
      toast.success('Priorities recalculated successfully');
      refetch();
    },
    onError: () => toast.error('Failed to calculate priorities')
  });

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Maintenance Tasks</h1>
          <p className="page-subtitle">Manage and prioritize pending tasks</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => calcMutation.mutate()} className="btn-secondary flex items-center gap-2" disabled={calcMutation.isPending}>
            <Zap size={16} />{calcMutation.isPending ? 'Calculating...' : 'Calculate Priorities'}
          </button>
          <button className="btn-secondary flex items-center gap-2"><Download size={16} />Export</button>
        </div>
      </div>

      <div className="card space-y-4">
        {/* Filters */}
        <div className="flex flex-wrap gap-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input 
              type="text" 
              placeholder="Search tasks..." 
              className="input-field pl-9"
              value={filters.search}
              onChange={e => setFilters({...filters, search: e.target.value})}
            />
          </div>
          <select className="input-field w-auto" value={filters.dept} onChange={e => setFilters({...filters, dept: e.target.value})}>
            <option value="">All Departments</option>
            <option value="engineering">Engineering</option>
            <option value="signalling">Signalling</option>
            <option value="traction">Traction</option>
          </select>
          <select className="input-field w-auto" value={filters.severity} onChange={e => setFilters({...filters, severity: e.target.value})}>
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="text-slate-500 text-xs border-b border-slate-800">
                <th className="pb-3 font-medium">Task Code</th>
                <th className="pb-3 font-medium">Department</th>
                <th className="pb-3 font-medium">Task Type</th>
                <th className="pb-3 font-medium">Priority Score</th>
                <th className="pb-3 font-medium">Severity</th>
                <th className="pb-3 font-medium">Overdue</th>
                <th className="pb-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {isLoading ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-500">Loading...</td></tr>
              ) : !tasks || ((Array.isArray(tasks) ? tasks : (tasks as any).items || []).length) === 0 ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-500">No tasks found</td></tr>
              ) : (
                (Array.isArray(tasks) ? tasks : (tasks as any).items || []).map((task: any) => (
                  <React.Fragment key={task.id}>
                    <tr className="hover:bg-slate-800/30 transition-colors group">
                      <td className="py-3 font-mono text-xs text-blue-400">{task.task_code}</td>
                      <td className="py-3">
                        <span className={`engineering-chip ${task.department === 'engineering' ? 'bg-blue-900/30 text-blue-400 border border-blue-800' : task.department === 'signalling' ? 'bg-purple-900/30 text-purple-400 border border-purple-800' : 'bg-amber-900/30 text-amber-400 border border-amber-800'} px-2 py-0.5 rounded text-xs`}>
                          {task.department}
                        </span>
                      </td>
                      <td className="py-3 text-slate-300">{task.task_type}</td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500" style={{ width: `${task.priority_score || 0}%` }}></div>
                          </div>
                          <span className="text-xs text-slate-400">{task.priority_score || 0}</span>
                        </div>
                      </td>
                      <td className="py-3">
                        <span className={`badge-${task.severity === 'critical' ? 'critical' : task.severity === 'high' ? 'high' : task.severity === 'medium' ? 'medium' : 'low'}`}>{task.severity}</span>
                      </td>
                      <td className="py-3 text-slate-400">{task.overdue_days > 0 ? `${task.overdue_days} days` : '-'}</td>
                      <td className="py-3 text-right">
                        <button onClick={() => setExpandedRow(expandedRow === task.id ? null : task.id)} className="text-slate-400 hover:text-slate-200">
                          {expandedRow === task.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </button>
                      </td>
                    </tr>
                    {expandedRow === task.id && (
                      <tr>
                        <td colSpan={7} className="p-4 bg-slate-900/50 border-b border-slate-800 text-sm">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <p className="text-slate-400 text-xs mb-1">Description</p>
                              <p className="text-slate-200">{task.description || 'No description provided.'}</p>
                            </div>
                            <div>
                              <p className="text-slate-400 text-xs mb-1">AI Explanation</p>
                              <p className="text-slate-200">{task.ai_explanation || 'No AI explanation available.'}</p>
                            </div>
                          </div>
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
