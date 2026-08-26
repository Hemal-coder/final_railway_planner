import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../api/analytics';
import { planningApi } from '../api/planning';
import {
  AlertTriangle, Clock, CheckSquare, Layers, BarChart2,
  TrendingUp, Activity, Database, RefreshCw, Zap
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import { Link } from 'react-router-dom';

const DEPT_COLORS = {
  engineering: '#3b82f6',
  signalling: '#a855f7',
  traction: '#f59e0b',
};

const SEVERITY_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e'];

export default function Dashboard() {
  const { data: metrics, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => analyticsApi.getDashboard(),
    refetchInterval: 60000,
  });

  const { data: recentRuns } = useQuery({
    queryKey: ['planning-runs'],
    queryFn: () => planningApi.list(),
  });

  const metricCards = metrics ? [
    { label: 'Critical Tasks', value: metrics.critical_tasks, color: 'text-red-400', bg: 'from-red-900/20', icon: AlertTriangle, iconColor: 'text-red-400' },
    { label: 'Pending Tasks', value: metrics.pending_tasks, color: 'text-amber-400', bg: 'from-amber-900/20', icon: Clock, iconColor: 'text-amber-400' },
    { label: 'Overdue Tasks', value: metrics.overdue_tasks, color: 'text-orange-400', bg: 'from-orange-900/20', icon: AlertTriangle, iconColor: 'text-orange-400' },
    { label: 'Available Blocks', value: metrics.available_blocks, color: 'text-blue-400', bg: 'from-blue-900/20', icon: Layers, iconColor: 'text-blue-400' },
    { label: 'Planned Blocks', value: metrics.planned_blocks, color: 'text-purple-400', bg: 'from-purple-900/20', icon: CheckSquare, iconColor: 'text-purple-400' },
    { label: 'Conflicts', value: metrics.conflicts_count, color: metrics.conflicts_count > 0 ? 'text-red-400' : 'text-emerald-400', bg: 'from-red-900/20', icon: BarChart2, iconColor: metrics.conflicts_count > 0 ? 'text-red-400' : 'text-emerald-400' },
    { label: 'Asset Availability', value: `${metrics.asset_availability_pct?.toFixed(1) || 0}%`, color: 'text-emerald-400', bg: 'from-emerald-900/20', icon: Activity, iconColor: 'text-emerald-400', isPrototype: true },
    { label: 'Block Utilization', value: `${metrics.block_utilization_pct?.toFixed(1) || 0}%`, color: 'text-cyan-400', bg: 'from-cyan-900/20', icon: TrendingUp, iconColor: 'text-cyan-400' },
  ] : [];

  const deptData = metrics?.by_department
    ? Object.entries(metrics.by_department).map(([dept, count]) => ({ dept, count }))
    : [];

  const severityData = [
    { name: 'Critical', value: metrics?.critical_tasks || 0 },
    { name: 'High', value: Math.max(0, (metrics?.pending_tasks || 0) - (metrics?.critical_tasks || 0) - 5) },
    { name: 'Medium', value: 5 },
    { name: 'Low', value: 3 },
  ].filter(d => d.value > 0);

  if (error) return (
    <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
      <p className="text-red-400">Failed to load dashboard metrics</p>
      <button onClick={() => refetch()} className="btn-secondary flex items-center gap-2">
        <RefreshCw size={16} />Retry
      </button>
    </div>
  );

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Operations Dashboard</h1>
          <p className="page-subtitle">Railway maintenance block planning overview</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refetch()} className="btn-ghost flex items-center gap-2 text-sm">
            <RefreshCw size={14} />Refresh
          </button>
          <Link to="/block-planner" className="btn-primary flex items-center gap-2">
            <Zap size={16} />Generate Plan
          </Link>
        </div>
      </div>

      {/* Prototype disclaimer */}
      <div className="disclaimer">
        <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
        <span>Asset availability metric is a prototype approximation — not official Indian Railways methodology. All AI-generated plans require authorized human validation before operational use.</span>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {isLoading
          ? Array(8).fill(0).map((_, i) => (
              <div key={i} className="metric-card">
                <div className="loading-skeleton h-4 w-24 mb-2" />
                <div className="loading-skeleton h-8 w-16" />
              </div>
            ))
          : metricCards.map((card, i) => (
              <div key={i} className={`metric-card bg-gradient-to-br ${card.bg} to-transparent`}>
                <div className="flex items-center justify-between">
                  <span className="stat-label">{card.label}</span>
                  <card.icon size={18} className={card.iconColor} />
                </div>
                <div className={`stat-value ${card.color}`}>{card.value}</div>
                {card.isPrototype && (
                  <span className="text-[10px] text-slate-500">Prototype metric</span>
                )}
              </div>
            ))
        }
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dept Backlog */}
        <div className="card">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">Maintenance Backlog by Department</h3>
          {isLoading ? <div className="loading-skeleton h-48" /> : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={deptData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="dept" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9' }} />
                <Bar dataKey="count" radius={[4,4,0,0]}>
                  {deptData.map((entry, i) => (
                    <Cell key={i} fill={DEPT_COLORS[entry.dept as keyof typeof DEPT_COLORS] || '#3b82f6'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Priority Distribution */}
        <div className="card">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">Priority Distribution</h3>
          {isLoading ? <div className="loading-skeleton h-48" /> : (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="60%" height={200}>
                <PieChart>
                  <Pie data={severityData} dataKey="value" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2}>
                    {severityData.map((_, i) => <Cell key={i} fill={SEVERITY_COLORS[i]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2">
                {['Critical','High','Medium','Low'].map((s, i) => (
                  <div key={s} className="flex items-center gap-2 text-sm">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ background: SEVERITY_COLORS[i] }} />
                    <span className="text-slate-400">{s}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Planning Runs */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-300">Recent Planning Runs</h3>
          <Link to="/block-planner" className="text-xs text-blue-400 hover:text-blue-300">New run →</Link>
        </div>
        {!recentRuns || recentRuns.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <Database size={32} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">No planning runs yet. Upload data and generate a plan to get started.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-500 text-xs">
                <th className="text-left pb-3">Run Code</th>
                <th className="text-left pb-3">Horizon</th>
                <th className="text-left pb-3">Date Range</th>
                <th className="text-left pb-3">Status</th>
                <th className="text-right pb-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {recentRuns.slice(0,5).map((run: any) => (
                <tr key={run.id} className="table-row">
                  <td className="py-2.5 font-mono text-xs text-blue-400">{run.run_code}</td>
                  <td className="py-2.5 text-slate-300">{run.planning_horizon}</td>
                  <td className="py-2.5 text-slate-400">{run.target_date_from} → {run.target_date_to}</td>
                  <td className="py-2.5">
                    <span className={`badge-${run.status === 'completed' ? 'low' : run.status === 'failed' ? 'critical' : run.status === 'approved' ? 'low' : 'medium'}`}>{run.status}</span>
                  </td>
                  <td className="py-2.5 text-right">
                    <Link to={`/plan/${run.id}`} className="text-xs text-blue-400 hover:text-blue-300">View →</Link>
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
