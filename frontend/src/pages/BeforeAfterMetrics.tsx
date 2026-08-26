import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../api/analytics';
import { AlertTriangle, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

export default function BeforeAfterMetrics() {
  const { data: metrics, isLoading } = useQuery({
    queryKey: ['before-after', 'latest'],
    queryFn: () => analyticsApi.getBeforeAfter('latest')
  });

  const chartData = metrics ? [
    { name: 'Block Utilization (%)', manual: metrics.before.utilization_pct, ai: metrics.after.utilization_pct },
    { name: 'Critical Completed', manual: metrics.before.critical_resolved, ai: metrics.after.critical_resolved },
    { name: 'Conflicts', manual: metrics.before.conflicts_count, ai: metrics.after.conflicts_count },
  ] : [];

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Performance Comparison</h1>
          <p className="page-subtitle">Manual planning vs AI-Optimized planning</p>
        </div>
      </div>

      <div className="disclaimer">
        <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
        <span>PROTOTYPE METRICS: The "Before" metrics are simulated baselines to demonstrate AI capability. In a live environment, these would be pulled from historical manually-planned schedules.</span>
      </div>

      <div className="card p-0 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-slate-400">
            <tr>
              <th className="p-4 font-medium">Metric</th>
              <th className="p-4 font-medium">Before (Manual)</th>
              <th className="p-4 font-medium">After (AI)</th>
              <th className="p-4 font-medium">Change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {isLoading ? (
              <tr><td colSpan={4} className="p-8 text-center text-slate-500">Loading metrics...</td></tr>
            ) : metrics ? (
              [
                { label: 'Block Utilization', k: 'utilization_pct', suffix: '%', higherIsBetter: true },
                { label: 'Tasks Scheduled', k: 'tasks_scheduled', suffix: '', higherIsBetter: true },
                { label: 'Critical Tasks Resolved', k: 'critical_resolved', suffix: '', higherIsBetter: true },
                { label: 'Schedule Conflicts', k: 'conflicts_count', suffix: '', higherIsBetter: false },
                { label: 'Planning Time (Hours)', k: 'planning_time_hrs', suffix: 'h', higherIsBetter: false },
              ].map(row => {
                const b = metrics.before[row.k];
                const a = metrics.after[row.k];
                const diff = a - b;
                const isImproved = row.higherIsBetter ? diff > 0 : diff < 0;
                const Icon = diff === 0 ? Minus : isImproved ? TrendingUp : TrendingDown;
                const colorClass = diff === 0 ? 'text-slate-400' : isImproved ? 'text-emerald-400' : 'text-red-400';
                
                return (
                  <tr key={row.k} className="hover:bg-slate-900/30">
                    <td className="p-4 font-medium text-slate-300">{row.label}</td>
                    <td className="p-4 text-slate-400">{b}{row.suffix}</td>
                    <td className="p-4 text-slate-200 font-bold">{a}{row.suffix}</td>
                    <td className="p-4">
                      <div className={`flex items-center gap-1 ${colorClass}`}>
                        <Icon size={16} />
                        <span>{diff > 0 ? '+' : ''}{diff}{row.suffix}</span>
                        {isImproved && <span className="ml-2 text-[10px] bg-emerald-900/30 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-800">Improved</span>}
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3 className="text-sm font-semibold text-slate-300 mb-6">Visual Comparison</h3>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px' }} />
              <Legend wrapperStyle={{ paddingTop: '20px' }} />
              <Bar dataKey="manual" name="Manual Planning" fill="#64748b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="ai" name="AI Optimized" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
