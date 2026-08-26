import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { planningApi } from '../api/planning';
import { importApi } from '../api/import';
import type { PlanningConfig, SolverMetrics } from '../types';
import {
  Zap, AlertTriangle, CheckCircle2, Loader2, Activity,
  Cpu, TrendingUp, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';

const STEPS = [
  'Validate Data',
  'Run ML Priority Scoring',
  'Find Feasible Windows',
  'Check Train Conflicts',
  'Run Bundling Model',
  'Run CP-SAT Optimization',
  'Persist Results',
  'Build Response',
];

const REQUIRED_SOURCES = ['TMS', 'SMMS', 'TDMS', 'COA_Trains'];

export default function BlockPlanner() {
  const navigate = useNavigate();

  const [config, setConfig] = useState({
    horizon: 'weekly' as 'weekly' | 'monthly',
    from: '',
    to: '',
    weights: {
      priority_score: 1,
      critical_task_bonus: 20,
      grouping_bonus: 5,
      block_efficiency: 3,
      coordination_bonus: 8,
      deadline_penalty: 15,
    },
    enforce_train_conflicts: true,
    enforce_corridor_match: false,
    enforce_team_capacity: true,
    enforce_hard_deadlines: true,
  });

  const [animStep, setAnimStep] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<any>(null);

  const { data: status } = useQuery({
    queryKey: ['import-status'],
    queryFn: importApi.getStatus,
  });

  const readySources = REQUIRED_SOURCES.filter(s => status?.[s]?.connected);
  const dataReady = readySources.length === REQUIRED_SOURCES.length;

  const generateMutation = useMutation({
    mutationFn: (payload: PlanningConfig) => planningApi.generate(payload),
    onSuccess: (data) => {
      setResult(data);
      setGenerating(false);
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail;
      toast.error(
        typeof detail === 'object'
          ? detail?.message || 'Optimization failed'
          : detail || 'Optimization failed'
      );
      setGenerating(false);
    },
  });

  const handleGenerate = async () => {
    if (!config.from || !config.to) {
      toast.error('Please select a planning date range');
      return;
    }

    setGenerating(true);
    setResult(null);
    setAnimStep(0);

    // Animate steps while backend processes
    const totalSteps = STEPS.length;
    for (let i = 0; i < totalSteps; i++) {
      setAnimStep(i);
      // Last step animation waits for actual response
      if (i < totalSteps - 1) {
        await new Promise(r => setTimeout(r, 800));
      }
    }

    // Build proper PlanningConfig shape
    const payload: PlanningConfig = {
      planning_horizon: config.horizon,
      target_date_from: config.from,
      target_date_to: config.to,
      optimizer_params: {
        soft_weights: {
          priority_score: config.weights.priority_score,
          critical_task_bonus: config.weights.critical_task_bonus,
          grouping_bonus: config.weights.grouping_bonus,
          block_efficiency: config.weights.block_efficiency,
          coordination_bonus: config.weights.coordination_bonus,
          deadline_penalty: config.weights.deadline_penalty,
        },
        time_limit_seconds: 60,
      },
      hard_constraints: {
        enforce_train_conflicts: config.enforce_train_conflicts,
        enforce_corridor_match: config.enforce_corridor_match,
        enforce_team_capacity: config.enforce_team_capacity,
        enforce_hard_deadlines: config.enforce_hard_deadlines,
      },
    };

    generateMutation.mutate(payload);
  };

  const handleViewPlan = () => {
    const runId = result?.run_id || result?.id;
    if (runId) {
      navigate(`/plan/${runId}`);
    } else {
      toast.error('Run ID not returned from server');
    }
  };

  const solverMetrics: SolverMetrics | undefined = result?.solver_metrics;

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Block Planner Optimization</h1>
          <p className="page-subtitle">ML + CP-SAT powered maintenance block scheduling</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ── Config Panel ── */}
        <div className="lg:col-span-1 space-y-6">
          {/* Planning parameters */}
          <div className="card space-y-4">
            <h3 className="text-sm font-semibold text-slate-200 border-b border-slate-800 pb-2">
              Planning Parameters
            </h3>

            <div>
              <label className="label">Planning Horizon</label>
              <div className="flex gap-2">
                {(['weekly', 'monthly'] as const).map(h => (
                  <button
                    key={h}
                    className={`flex-1 py-1.5 text-sm rounded capitalize ${config.horizon === h ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'}`}
                    onClick={() => setConfig(c => ({ ...c, horizon: h }))}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">From Date</label>
                <input type="date" className="input-field" value={config.from}
                  onChange={e => setConfig(c => ({ ...c, from: e.target.value }))} />
              </div>
              <div>
                <label className="label">To Date</label>
                <input type="date" className="input-field" value={config.to}
                  onChange={e => setConfig(c => ({ ...c, to: e.target.value }))} />
              </div>
            </div>
          </div>

          {/* Soft weights */}
          <div className="card space-y-4">
            <h3 className="text-sm font-semibold text-slate-200 border-b border-slate-800 pb-2">
              CP-SAT Objective Weights
            </h3>
            {Object.entries(config.weights).map(([key, val]) => (
              <div key={key}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400 capitalize">{key.replace(/_/g, ' ')}</span>
                  <span className="text-blue-400 font-mono">{val}</span>
                </div>
                <input
                  type="range" min="0" max="30" value={val}
                  onChange={e => setConfig(c => ({
                    ...c, weights: { ...c.weights, [key]: parseInt(e.target.value) }
                  }))}
                  className="w-full accent-blue-500"
                />
              </div>
            ))}
          </div>

          {/* Hard constraints */}
          <div className="card space-y-3">
            <h3 className="text-sm font-semibold text-slate-200 border-b border-slate-800 pb-2">
              Hard Constraints
            </h3>
            {[
              { key: 'enforce_train_conflicts', label: 'Train Timetable Conflicts' },
              { key: 'enforce_corridor_match', label: 'Corridor Match' },
              { key: 'enforce_team_capacity', label: 'Team Capacity' },
              { key: 'enforce_hard_deadlines', label: 'Hard Deadlines' },
            ].map(({ key, label }) => (
              <label key={key} className="flex items-center justify-between text-sm cursor-pointer">
                <span className="text-slate-400">{label}</span>
                <input
                  type="checkbox"
                  checked={(config as any)[key]}
                  onChange={e => setConfig(c => ({ ...c, [key]: e.target.checked }))}
                  className="accent-blue-500 w-4 h-4"
                />
              </label>
            ))}
          </div>

          {/* Data readiness */}
          <div className="card">
            <h3 className="text-sm font-semibold text-slate-200 border-b border-slate-800 pb-2 mb-3">
              Data Readiness
            </h3>
            <div className="space-y-2">
              {REQUIRED_SOURCES.map(s => {
                const src = status?.[s];
                return (
                  <div key={s} className="flex justify-between text-sm items-center">
                    <div>
                      <span className="text-slate-400 uppercase text-xs font-mono">{s}</span>
                      {src?.record_count ? (
                        <span className="ml-2 text-xs text-slate-600">({src.record_count} records)</span>
                      ) : null}
                    </div>
                    {src?.connected
                      ? <CheckCircle2 size={14} className="text-emerald-400" />
                      : <AlertTriangle size={14} className="text-amber-400" />}
                  </div>
                );
              })}
            </div>
            {!dataReady && (
              <p className="text-xs text-amber-400 mt-3 flex items-center gap-1">
                <AlertTriangle size={12} /> Upload missing data sources before generating
              </p>
            )}
          </div>
        </div>

        {/* ── Main Panel ── */}
        <div className="lg:col-span-2 space-y-6">
          {/* Idle state */}
          {!generating && !result && (
            <div className="card flex flex-col items-center justify-center text-center p-12 min-h-[450px] border-dashed border-2 border-slate-700 bg-slate-900/30">
              <div className="w-20 h-20 rounded-full bg-blue-900/30 flex items-center justify-center mb-6 shadow-lg shadow-blue-900/20">
                <Cpu size={36} className="text-blue-400" />
              </div>
              <h2 className="text-xl font-bold text-slate-200 mb-2">Ready to Optimize</h2>
              <p className="text-slate-400 text-sm mb-2 max-w-md">
                The AI engine will run live ML inference on every task using{' '}
                <span className="text-blue-400 font-mono">priority_model.joblib</span>, then feed
                ML-predicted scores into the <span className="text-purple-400 font-mono">CP-SAT</span> solver.
              </p>
              <p className="text-xs text-slate-500 mb-8">
                All scheduling decisions are driven by model predictions — no hardcoded heuristics.
              </p>
              <button
                onClick={handleGenerate}
                disabled={!dataReady}
                className="btn-primary py-3 px-8 text-base flex items-center gap-2 shadow-lg shadow-blue-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Zap size={20} /> GENERATE OPTIMIZED BLOCK PLAN
              </button>
              {!dataReady && (
                <p className="text-xs text-amber-400 mt-4">
                  Upload {REQUIRED_SOURCES.filter(s => !status?.[s]?.connected).join(', ')} first
                </p>
              )}
            </div>
          )}

          {/* Generating state */}
          {generating && !result && (
            <div className="card min-h-[450px] flex flex-col">
              <div className="flex items-center gap-3 mb-6">
                <Cpu size={20} className="text-blue-400 animate-pulse" />
                <h2 className="text-lg font-semibold text-slate-200">AI Engine Running…</h2>
              </div>
              <div className="flex-1 space-y-3 max-w-lg mx-auto w-full">
                {STEPS.map((step, idx) => (
                  <div
                    key={step}
                    className={`flex items-center gap-3 p-3 rounded-lg border transition-all ${
                      animStep === idx ? 'bg-blue-900/20 border-blue-800 text-blue-400 shadow-sm shadow-blue-900/20'
                      : animStep > idx ? 'bg-emerald-900/10 border-emerald-900/40 text-emerald-500'
                      : 'bg-slate-900 border-slate-800 text-slate-600'
                    }`}
                  >
                    {animStep > idx
                      ? <CheckCircle2 size={18} />
                      : animStep === idx
                      ? <Loader2 size={18} className="animate-spin" />
                      : <div className="w-[18px] h-[18px] rounded-full border-2 border-slate-700" />
                    }
                    <span className="text-sm font-medium">{step}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Result state */}
          {result && (
            <div className="card min-h-[450px] flex flex-col animate-slide-up">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                  <CheckCircle2 size={24} className="text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-100">Plan Generated Successfully</h2>
                  <p className="text-slate-500 text-xs font-mono">
                    {result.run_code} · {solverMetrics?.solver_status}
                  </p>
                </div>
              </div>

              {/* Solver metrics */}
              {solverMetrics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-center">
                    <div className={`text-lg font-bold mb-0.5 ${solverMetrics.solver_status === 'OPTIMAL' ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {solverMetrics.solver_status}
                    </div>
                    <div className="text-[10px] text-slate-500">Solver Status</div>
                  </div>
                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-center">
                    <div className="text-lg font-bold text-blue-400 mb-0.5">
                      {result.summary?.total_blocks ?? 0}
                    </div>
                    <div className="text-[10px] text-slate-500">Blocks Created</div>
                  </div>
                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-center">
                    <div className="text-lg font-bold text-purple-400 mb-0.5">
                      {result.summary?.total_tasks_scheduled ?? 0}
                    </div>
                    <div className="text-[10px] text-slate-500">Tasks Scheduled</div>
                  </div>
                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-center">
                    <div className="text-lg font-bold text-cyan-400 mb-0.5">
                      {solverMetrics.solve_time_ms}ms
                    </div>
                    <div className="text-[10px] text-slate-500">Solve Time</div>
                  </div>
                </div>
              )}

              {/* ML model info badge */}
              {result.model_info && (
                <div className="flex items-center gap-2 mb-6 bg-blue-900/10 border border-blue-900/30 rounded-lg p-3 text-xs">
                  <Activity size={14} className="text-blue-400 shrink-0" />
                  <span className="text-blue-300 font-medium">ML Model:</span>
                  <span className="text-slate-400">
                    Priority: {result.model_info.priority_model_loaded ? '✓ Loaded' : '✗ Fallback'} ·{' '}
                    Type: {result.model_info.priority_model_type} ·{' '}
                    Bundling: {result.model_info.bundling_model_loaded ? '✓ Loaded' : '✗ Fallback'}
                  </span>
                </div>
              )}

              {/* Objective value */}
              {solverMetrics && (
                <div className="flex items-center gap-2 mb-6 text-xs text-slate-500">
                  <TrendingUp size={12} />
                  CP-SAT objective value: <span className="text-emerald-400 font-mono">{solverMetrics.objective_value.toFixed(0)}</span>
                  · Tasks evaluated: <span className="font-mono">{solverMetrics.num_tasks}</span>
                  · Windows: <span className="font-mono">{solverMetrics.num_windows}</span>
                </div>
              )}

              <div className="flex gap-4 mt-auto">
                <button onClick={handleViewPlan} className="btn-primary px-6 flex items-center gap-2">
                  <Zap size={16} /> View Generated Plan
                </button>
                <button
                  onClick={() => { setResult(null); setGenerating(false); }}
                  className="btn-secondary px-6"
                >
                  New Run
                </button>
              </div>

              {result.summary?.unscheduled_count > 0 && (
                <p className="text-xs text-amber-400 mt-3 flex items-center gap-1">
                  <AlertTriangle size={12} />
                  {result.summary.unscheduled_count} task(s) could not be scheduled — see unscheduled tab for solver reasons
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
