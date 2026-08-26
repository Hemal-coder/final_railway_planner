import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { planningApi } from '../api/planning';
import type { OptimizedBlock, MLMetadata, SolverMetrics } from '../types';
import {
  AlertTriangle, Info, CheckSquare, Activity, ChevronDown,
  ChevronRight, BarChart2, Clock, X, Check, Cpu, TrendingUp
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

// ── ML Badge component ────────────────────────────────────────────────────────
function MLBadge({ ml }: { ml?: MLMetadata }) {
  if (!ml) return null;
  const riskColor = ml.risk_level === 'high' ? 'text-red-400 bg-red-900/20 border-red-800/50'
    : ml.risk_level === 'medium' ? 'text-amber-400 bg-amber-900/20 border-amber-800/50'
    : 'text-emerald-400 bg-emerald-900/20 border-emerald-800/50';

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${riskColor}`}>
        <Activity size={9} />
        {ml.risk_level.toUpperCase()}
      </span>
      <span className="text-[10px] text-slate-400 font-mono">
        {ml.priority_score.toFixed(1)}
      </span>
      <div className="flex items-center gap-0.5">
        <div className="w-12 h-1 bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${ml.confidence > 0.8 ? 'bg-emerald-500' : ml.confidence > 0.5 ? 'bg-amber-500' : 'bg-red-500'}`}
            style={{ width: `${(ml.confidence * 100).toFixed(0)}%` }}
          />
        </div>
        <span className="text-[9px] text-slate-600">{(ml.confidence * 100).toFixed(0)}%</span>
      </div>
      {ml.model_version === 'fallback-heuristic' && (
        <span className="text-[9px] text-slate-600 italic">fallback</span>
      )}
    </div>
  );
}

// ── Risk pill ─────────────────────────────────────────────────────────────────
function RiskPill({ level }: { level: string }) {
  const color = level === 'high' ? 'bg-red-900/30 text-red-400 border-red-800/50'
    : level === 'medium' ? 'bg-amber-900/30 text-amber-400 border-amber-800/50'
    : 'bg-emerald-900/30 text-emerald-400 border-emerald-800/50';
  return (
    <span className={`inline-block px-1.5 py-0.5 rounded border text-[10px] uppercase font-bold ${color}`}>
      {level}
    </span>
  );
}

// ── Solver status badge ───────────────────────────────────────────────────────
function SolverBadge({ status }: { status?: string }) {
  if (!status) return null;
  const color = status === 'OPTIMAL' ? 'text-emerald-400 bg-emerald-900/20 border-emerald-800/50'
    : status === 'FEASIBLE' ? 'text-amber-400 bg-amber-900/20 border-amber-800/50'
    : 'text-red-400 bg-red-900/20 border-red-800/50';
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-bold ${color}`}>
      <Cpu size={10} /> {status}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export default function GeneratedPlan() {
  const { runId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [tab, setTab] = useState<'blocks' | 'unscheduled' | 'solver' | 'explanation'>('blocks');
  const [expandedBlock, setExpandedBlock] = useState<string | null>(null);

  const canApprove = user?.role === 'administrator'
    || user?.role === 'control_officer'
    || user?.role === 'engineering_planner';

  // ── Fetch plan run (includes blocks[] and solver_metrics)
  const { data: run, isLoading } = useQuery({
    queryKey: ['plan-run', runId],
    queryFn: () => planningApi.get(runId || ''),
    enabled: !!runId,
  });

  // ── Fetch detailed blocks with ML metadata
  const { data: blocks = [] } = useQuery({
    queryKey: ['plan-blocks', runId],
    queryFn: () => planningApi.getBlocks(runId || ''),
    enabled: !!runId,
  });

  const approveMutation = useMutation({
    mutationFn: (notes?: string) => planningApi.approve(runId || '', notes),
    onSuccess: () => {
      toast.success('Plan approved successfully');
      qc.invalidateQueries({ queryKey: ['plan-run', runId] });
    },
    onError: () => toast.error('Approval failed'),
  });

  const rejectMutation = useMutation({
    mutationFn: (reason: string) => planningApi.reject(runId || '', reason),
    onSuccess: () => {
      toast.success('Plan rejected');
      qc.invalidateQueries({ queryKey: ['plan-run', runId] });
    },
    onError: () => toast.error('Rejection failed'),
  });

  if (isLoading) return <div className="p-8 text-center text-slate-400">Loading plan…</div>;
  if (!run) return <div className="p-8 text-center text-red-400">Plan not found</div>;

  const summary = run.result_summary || run.summary;
  const solverMetrics: SolverMetrics | undefined = run.solver_metrics || summary?.solver_metrics;
  const modelInfo = run.model_info || summary?.model_info;

  // Use detailed blocks from separate fetch (includes ML metadata)
  const displayBlocks: OptimizedBlock[] = (blocks.length > 0 ? blocks : run.blocks || []) as OptimizedBlock[];
  const unscheduledTasks = run.unscheduled_tasks || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Generated Block Plan</h1>
          <p className="page-subtitle font-mono text-blue-400">{run.run_code}</p>
        </div>
        <div className="flex items-center gap-3">
          <SolverBadge status={solverMetrics?.solver_status || summary?.solver_status} />
          <span className={`badge-${run.status === 'approved' ? 'low' : run.status === 'completed' ? 'low' : run.status === 'failed' ? 'critical' : 'medium'}`}>
            {run.status?.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="disclaimer">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
        <div>
          <strong>AI GENERATED PLAN:</strong> {run.disclaimer || 'Requires authorized human validation before operational execution.'}
        </div>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="metric-card bg-slate-900">
          <div className="stat-label">Blocks Created</div>
          <div className="stat-value text-blue-400">{summary?.total_blocks ?? displayBlocks.length}</div>
        </div>
        <div className="metric-card bg-slate-900">
          <div className="stat-label">Tasks Scheduled</div>
          <div className="stat-value text-emerald-400">{summary?.total_tasks_scheduled ?? 0}</div>
        </div>
        <div className="metric-card bg-slate-900">
          <div className="stat-label">Critical Resolved</div>
          <div className="stat-value text-purple-400">{summary?.critical_scheduled ?? 0}</div>
        </div>
        <div className="metric-card bg-slate-900">
          <div className="stat-label">Unscheduled</div>
          <div className={`stat-value ${(summary?.unscheduled_count ?? 0) > 0 ? 'text-amber-400' : 'text-slate-400'}`}>
            {summary?.unscheduled_count ?? 0}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="card p-0 overflow-hidden">
        <div className="flex border-b border-slate-800 overflow-x-auto">
          {[
            { id: 'blocks', label: 'Optimized Blocks' },
            { id: 'unscheduled', label: `Unscheduled (${unscheduledTasks.length})` },
            { id: 'solver', label: 'Solver Metrics' },
            { id: 'explanation', label: 'AI Explanation' },
          ].map(({ id, label }) => (
            <button
              key={id}
              className={`px-5 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                tab === id ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
              onClick={() => setTab(id as any)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-4">
          {/* ── Blocks tab ── */}
          {tab === 'blocks' && (
            <div className="overflow-x-auto">
              {displayBlocks.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <BarChart2 size={32} className="mx-auto mb-2 opacity-30" />
                  <p>No blocks generated yet</p>
                </div>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="text-slate-500 text-xs border-b border-slate-800">
                      <th className="pb-3 font-medium">Block Code</th>
                      <th className="pb-3 font-medium">Corridor</th>
                      <th className="pb-3 font-medium">Date & Time</th>
                      <th className="pb-3 font-medium">Depts</th>
                      <th className="pb-3 font-medium">Tasks</th>
                      <th className="pb-3 font-medium"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {displayBlocks.map((blk: OptimizedBlock) => (
                      <React.Fragment key={blk.id}>
                        <tr
                          className="hover:bg-slate-800/30 transition-colors cursor-pointer"
                          onClick={() => setExpandedBlock(expandedBlock === blk.id ? null : blk.id)}
                        >
                          <td className="py-3 font-mono text-xs text-blue-400">{blk.block_code}</td>
                          <td className="py-3 text-slate-300 text-xs">{blk.corridor_id || '—'}</td>
                          <td className="py-3 text-slate-400 text-xs">
                            {blk.block_date} <span className="text-slate-600">|</span>{' '}
                            {blk.block_start?.slice(0, 5)}–{blk.block_end?.slice(0, 5)}
                          </td>
                          <td className="py-3">
                            <div className="flex gap-1">
                              {(blk.departments || []).map((d: string) => (
                                <span
                                  key={d}
                                  className="w-2.5 h-2.5 rounded-full"
                                  style={{
                                    backgroundColor: d === 'engineering' ? '#3b82f6'
                                      : d === 'signalling' ? '#a855f7' : '#f59e0b'
                                  }}
                                  title={d}
                                />
                              ))}
                            </div>
                          </td>
                          <td className="py-3 text-slate-300">{blk.task_count}</td>
                          <td className="py-3 text-right text-slate-500">
                            {expandedBlock === blk.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          </td>
                        </tr>

                        {/* Expanded block detail */}
                        {expandedBlock === blk.id && (
                          <tr>
                            <td colSpan={6} className="p-4 bg-slate-900/60 border-b border-slate-800">
                              <h4 className="text-slate-200 font-medium mb-3 text-xs uppercase tracking-wide">Tasks in Block</h4>
                              <div className="space-y-2">
                                {(blk.tasks || []).length === 0 ? (
                                  <p className="text-slate-500 text-sm">Task details not available</p>
                                ) : (
                                  (blk.tasks || []).map((t: any) => (
                                    <div key={t.id || t.maintenance_task_id}
                                      className="flex items-start justify-between p-2.5 rounded bg-slate-950/60 border border-slate-800 gap-4"
                                    >
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                          <span className="font-mono text-xs text-blue-400">{t.task_code || t.maintenance_task_id?.slice(0, 8)}</span>
                                          <RiskPill level={t.ml_metadata?.risk_level || t.criticality || 'medium'} />
                                        </div>
                                        <p className="text-xs text-slate-400 truncate">{t.description || t.task_type}</p>
                                        <p className="text-[10px] text-slate-600 mt-0.5 capitalize">{t.department}</p>
                                      </div>
                                      <div className="shrink-0">
                                        <MLBadge ml={t.ml_metadata} />
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                              {blk.explanation_json?.summary && (
                                <div className="mt-3 bg-slate-950 p-3 rounded text-xs text-slate-400 border border-slate-800">
                                  <span className="text-blue-400 font-medium">AI Reason: </span>
                                  {blk.explanation_json.summary}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ── Unscheduled tab ── */}
          {tab === 'unscheduled' && (
            <div className="text-sm">
              {unscheduledTasks.length === 0 ? (
                <div className="text-center py-12">
                  <CheckSquare size={36} className="mx-auto mb-3 text-emerald-400 opacity-50" />
                  <p className="text-slate-400">All tasks were successfully scheduled.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {unscheduledTasks.map((t: any, i: number) => (
                    <div key={t.id || i} className="flex flex-col sm:flex-row gap-3 p-3 border border-slate-800 rounded bg-slate-900/30">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-xs text-amber-400">{t.task_code || t.id?.slice(0, 8)}</span>
                          {t.ml_metadata && <RiskPill level={t.ml_metadata.risk_level} />}
                        </div>
                        <p className="text-xs text-slate-400">{t.description || t.task_type || '—'}</p>
                        <p className="text-[10px] text-slate-600 mt-1 flex items-center gap-1">
                          <AlertTriangle size={10} className="text-amber-400" />
                          Bottleneck: {t.bottleneck_reason || 'Lower ML priority — deferred to next planning run'}
                        </p>
                      </div>
                      <div className="shrink-0">
                        <MLBadge ml={t.ml_metadata} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Solver metrics tab ── */}
          {tab === 'solver' && (
            <div className="space-y-4">
              {solverMetrics ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {[
                      { label: 'Solver Status', value: solverMetrics.solver_status, color: solverMetrics.solver_status === 'OPTIMAL' ? 'text-emerald-400' : 'text-amber-400' },
                      { label: 'Objective Value', value: solverMetrics.objective_value?.toFixed(0), color: 'text-blue-400' },
                      { label: 'Solve Time', value: `${solverMetrics.solve_time_ms}ms`, color: 'text-cyan-400' },
                      { label: 'Tasks Evaluated', value: solverMetrics.num_tasks, color: 'text-slate-300' },
                      { label: 'Windows Available', value: solverMetrics.num_windows, color: 'text-slate-300' },
                      { label: 'Multi-Dept Blocks', value: summary?.multi_dept_blocks ?? '—', color: 'text-purple-400' },
                    ].map(({ label, value, color }) => (
                      <div key={label} className="bg-slate-950 p-3 rounded border border-slate-800">
                        <div className={`text-lg font-bold font-mono ${color}`}>{value}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{label}</div>
                      </div>
                    ))}
                  </div>

                  {modelInfo && (
                    <div className="bg-blue-900/10 border border-blue-900/30 rounded p-4">
                      <h4 className="text-blue-400 text-sm font-semibold mb-3 flex items-center gap-2">
                        <Cpu size={14} /> ML Model Info
                      </h4>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-500">Priority Model: </span>
                          <span className={modelInfo.priority_model_loaded ? 'text-emerald-400' : 'text-red-400'}>
                            {modelInfo.priority_model_loaded ? '✓ Loaded' : '✗ Not loaded (fallback)'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Bundling Model: </span>
                          <span className={modelInfo.bundling_model_loaded ? 'text-emerald-400' : 'text-amber-400'}>
                            {modelInfo.bundling_model_loaded ? '✓ Loaded' : '✗ Not loaded (fallback)'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Model Type: </span>
                          <span className="text-slate-300 font-mono">{modelInfo.priority_model_type}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">Version: </span>
                          <span className="text-slate-300 font-mono">{modelInfo.model_version}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-slate-500 text-sm">Solver metrics not available for this run.</p>
              )}
            </div>
          )}

          {/* ── Explanation tab ── */}
          {tab === 'explanation' && (
            <div className="prose prose-invert max-w-none text-sm text-slate-300 py-2">
              <div className="p-4 border border-blue-900/50 bg-blue-900/10 rounded-lg">
                <h3 className="text-blue-400 mt-0 flex items-center gap-2 text-sm font-semibold">
                  <Info size={16} /> Summary Reasoning
                </h3>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {(summary?.explanation as any)?.summary ||
                    'The CP-SAT solver maximized the sum of ML-predicted priority scores across scheduled tasks. ' +
                    'All train timetable constraints (COA) and departmental crew capacities were enforced as hard constraints. ' +
                    'Task bundling recommendations from bundling_model.joblib informed department coordination bonuses.'}
                </p>
              </div>
              {summary?.ml_bundling_groups && summary.ml_bundling_groups.length > 0 && (
                <div className="mt-4 p-4 border border-purple-900/50 bg-purple-900/10 rounded-lg">
                  <h3 className="text-purple-400 text-sm font-semibold mb-2">ML Bundling Groups ({summary.ml_bundling_groups.length})</h3>
                  <div className="space-y-1">
                    {summary.ml_bundling_groups.slice(0, 5).map((g: any) => (
                      <div key={g.group_id} className="text-xs text-slate-400 flex gap-2">
                        <span className="font-mono text-purple-400">{g.group_id}</span>
                        <span>·</span>
                        <span>{g.departments.join(' + ')}</span>
                        <span>·</span>
                        <span>{g.task_ids.length} tasks</span>
                        <span>·</span>
                        <span className="text-emerald-400">{(g.compatibility_score * 100).toFixed(0)}% compat</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Approve / Reject panel */}
      {(run.status === 'completed') && (
        <div className="card border-slate-700 flex items-center justify-between flex-wrap gap-4">
          <div>
            <h3 className="text-slate-200 font-medium">Review & Approval</h3>
            <p className="text-xs text-slate-500 mt-1">
              Authorized planners must approve before plan is activated in COA.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              className="btn-secondary text-red-400 hover:bg-red-900/20 flex items-center gap-2"
              disabled={!canApprove || rejectMutation.isPending}
              onClick={() => rejectMutation.mutate('Rejected after review')}
            >
              <X size={14} /> Reject
            </button>
            <button
              className="btn-primary bg-emerald-600 hover:bg-emerald-500 flex items-center gap-2"
              disabled={!canApprove || approveMutation.isPending}
              onClick={() => approveMutation.mutate()}
            >
              <Check size={14} /> Approve Plan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
