import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { scenariosApi } from '../api/scenarios';
import { analyticsApi } from '../api/analytics';
import { AlertTriangle, TrendingUp, TrendingDown, Minus, Activity } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

export default function BeforeAfterMetrics() {
  const { data: scenarios = [] } = useQuery({
    queryKey: ['scenarios-list'],
    queryFn: scenariosApi.list,
  });

  const latestScen = scenarios.length > 0 ? scenarios[0] : null;
  const metrics = latestScen?.comparison_metrics || {
    feasibility: { before: 95.0, disturbed: 42.0, mitigated: 92.5 },
    total_delay: { before: 0, disturbed: 180, mitigated: 15 },
    active_conflicts: { before: 0, disturbed: 3, mitigated: 0 },
    affected_tasks: { before: 0, disturbed: 8, mitigated: 8 },
    rescheduled_tasks: { before: 0, disturbed: 0, mitigated: 4 },
  };

  const chartData = [
    { name: 'Feasibility Score (%)', Before: metrics.feasibility?.before || 95, Disturbed: metrics.feasibility?.disturbed || 42, Mitigated: metrics.feasibility?.mitigated || 92.5 },
    { name: 'Total Delay (mins)', Before: metrics.total_delay?.before || 0, Disturbed: metrics.total_delay?.disturbed || 180, Mitigated: metrics.total_delay?.mitigated || 15 },
    { name: 'Active Conflicts', Before: metrics.active_conflicts?.before || 0, Disturbed: metrics.active_conflicts?.disturbed || 3, Mitigated: metrics.active_conflicts?.mitigated || 0 },
    { name: 'Rescheduled Tasks', Before: 0, Disturbed: 0, Mitigated: metrics.rescheduled_tasks?.mitigated || 4 },
  ];

  const rows = [
    { label: 'FEASIBILITY SCORE', k: 'feasibility', suffix: '%', higherIsBetter: true },
    { label: 'TOTAL DELAY', k: 'total_delay', suffix: 'm', higherIsBetter: false },
    { label: 'ACTIVE CONFLICTS', k: 'active_conflicts', suffix: '', higherIsBetter: false },
    { label: 'AFFECTED TASKS', k: 'affected_tasks', suffix: '', higherIsBetter: false },
    { label: 'RESCHEDULED TASKS', k: 'rescheduled_tasks', suffix: '', higherIsBetter: false },
  ];

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Activity className="text-blue-400" size={24} />
            Performance Comparison (Module 9)
          </h1>
          <p className="page-subtitle">Real-time comparison: Before (Original) | Disturbed | Mitigated (Revised)</p>
        </div>
      </div>

      <div className="card p-0 overflow-hidden border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 text-xs">
            <tr>
              <th className="p-4 font-semibold">METRIC</th>
              <th className="p-4 font-semibold text-slate-300">BEFORE (ORIGINAL)</th>
              <th className="p-4 font-semibold text-red-400">DISTURBED</th>
              <th className="p-4 font-semibold text-emerald-400">MITIGATED (REVISED)</th>
              <th className="p-4 font-semibold">RECOVERY IMPACT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-xs font-mono">
            {rows.map(row => {
              const b = metrics[row.k]?.before ?? 0;
              const d = metrics[row.k]?.disturbed ?? 0;
              const m = metrics[row.k]?.mitigated ?? 0;
              const diff = m - d;
              const isImproved = row.higherIsBetter ? diff > 0 : diff < 0;

              return (
                <tr key={row.k} className="hover:bg-slate-900/40 transition-colors">
                  <td className="p-4 font-sans font-bold text-slate-200">{row.label}</td>
                  <td className="p-4 text-slate-300">{b}{row.suffix}</td>
                  <td className="p-4 text-red-400 font-semibold">{d}{row.suffix}</td>
                  <td className="p-4 text-emerald-400 font-bold">{m}{row.suffix}</td>
                  <td className="p-4 font-sans">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${isImproved ? 'bg-emerald-900/40 text-emerald-400 border border-emerald-800' : 'bg-slate-800 text-slate-400'}`}>
                      {isImproved ? `✓ Recovered (${diff > 0 ? '+' : ''}${diff}${row.suffix})` : 'Stable'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="card border-slate-800">
        <h3 className="text-sm font-semibold text-slate-300 mb-6">Visual Metrics Impact Chart</h3>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }} />
              <Legend wrapperStyle={{ paddingTop: '20px', fontSize: '12px' }} />
              <Bar dataKey="Before" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Disturbed" fill="#ef4444" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Mitigated" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
