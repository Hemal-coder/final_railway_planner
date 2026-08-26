import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { trainsApi } from '../api/misc';
import { planningApi } from '../api/planning';
import type { OptimizedBlock, TrainMovement, MLMetadata } from '../types';
import { ZoomIn, ZoomOut, Activity } from 'lucide-react';

// ── Time helpers ──────────────────────────────────────────────────────────────
function timeToMinutes(t?: string): number {
  if (!t) return 0;
  const clean = t.slice(0, 8);  // HH:MM:SS or HH:MM
  const parts = clean.split(':').map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

function timeToX(t: string | undefined, totalWidth: number): number {
  return (timeToMinutes(t) / (24 * 60)) * totalWidth;
}

function durationToWidth(start: string | undefined, end: string | undefined, totalWidth: number): number {
  const durMin = timeToMinutes(end) - timeToMinutes(start);
  return Math.max((durMin / (24 * 60)) * totalWidth, 4);
}

// ── Risk colour ───────────────────────────────────────────────────────────────
function riskColour(risk?: string): string {
  if (risk === 'high') return 'from-red-600/80 to-red-700/80 border-red-400';
  if (risk === 'medium') return 'from-amber-600/80 to-amber-700/80 border-amber-400';
  return 'from-blue-600/80 to-cyan-600/80 border-blue-400';
}

// ─────────────────────────────────────────────────────────────────────────────
export default function GanttPage() {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [zoom, setZoom] = useState(1);
  const [corridor, setCorridor] = useState('COR-MAIN-01');

  const TOTAL_WIDTH = 2400 * zoom;
  const ROW_HEIGHT = 70;
  const HEADER_H = 32;

  // ── Load train movements
  const { data: movements = [] } = useQuery<TrainMovement[]>({
    queryKey: ['trains', date, corridor],
    queryFn: () => trainsApi.getMovements({ date, corridor_id: corridor }),
  });

  // ── Load latest planning run to get run_id
  const { data: runs = [] } = useQuery({
    queryKey: ['planning-runs'],
    queryFn: planningApi.list,
  });
  const latestRun = Array.isArray(runs) ? runs[0] : null;

  // ── Load blocks for latest run with ML metadata
  const { data: allBlocks = [] } = useQuery<OptimizedBlock[]>({
    queryKey: ['plan-blocks-gantt', latestRun?.id],
    queryFn: () => planningApi.getBlocks(latestRun?.id || ''),
    enabled: !!latestRun?.id,
  });

  // Filter to current date and corridor
  const blocks = allBlocks.filter(
    b => b.block_date === date && b.corridor_id === corridor
  );

  // Derive worst-case risk from tasks for block colouring
  function blockRisk(blk: OptimizedBlock): string {
    const tasks = blk.tasks || [];
    if (tasks.some((t: any) => t.ml_metadata?.risk_level === 'high')) return 'high';
    if (tasks.some((t: any) => t.ml_metadata?.risk_level === 'medium')) return 'medium';
    return 'low';
  }

  const rows = [
    { id: 'trains', label: 'Train Movements' },
    { id: 'blocks', label: 'Optimized Blocks' },
  ];

  return (
    <div className="space-y-4 flex flex-col h-[calc(100vh-6rem)]">
      {/* Header */}
      <div className="page-header shrink-0">
        <div>
          <h1 className="page-title">Gantt Chart</h1>
          <p className="page-subtitle">Block windows vs. train timetable — colour-coded by ML risk</p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="input-field py-1"
          />
          <select
            value={corridor}
            onChange={e => setCorridor(e.target.value)}
            className="input-field py-1"
          >
            <option value="COR-MAIN-01">COR-MAIN-01</option>
            <option value="COR-SUB-02">COR-SUB-02</option>
          </select>
          <div className="flex bg-slate-800 rounded overflow-hidden border border-slate-700">
            <button
              onClick={() => setZoom(z => Math.max(0.4, parseFloat((z - 0.2).toFixed(1))))}
              className="px-2 py-1.5 hover:bg-slate-700 text-slate-400"
            >
              <ZoomOut size={14} />
            </button>
            <span className="px-2 py-1.5 text-xs font-mono text-slate-300 bg-slate-900 border-x border-slate-700 min-w-[44px] text-center">
              {(zoom * 100).toFixed(0)}%
            </span>
            <button
              onClick={() => setZoom(z => Math.min(3, parseFloat((z + 0.2).toFixed(1))))}
              className="px-2 py-1.5 hover:bg-slate-700 text-slate-400"
            >
              <ZoomIn size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex gap-4 items-center text-xs text-slate-400 shrink-0 px-1">
        <span className="font-semibold text-slate-300">Risk:</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-600" /> High</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-600" /> Medium</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-blue-600" /> Low</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-slate-600" /> Train</span>
        {latestRun && (
          <span className="ml-auto text-slate-500">
            Plan: <span className="font-mono text-blue-400">{latestRun.run_code}</span>
          </span>
        )}
      </div>

      {/* Chart */}
      <div className="card p-0 flex-1 flex overflow-hidden border-slate-700">
        {/* Y-axis labels */}
        <div className="w-40 bg-slate-900 border-r border-slate-800 shrink-0 z-10 flex flex-col" style={{ paddingTop: HEADER_H }}>
          {rows.map(r => (
            <div
              key={r.id}
              className="flex items-center px-4 text-xs font-medium text-slate-300 border-b border-slate-800/50"
              style={{ height: ROW_HEIGHT }}
            >
              {r.label}
            </div>
          ))}
        </div>

        {/* Scrollable chart area */}
        <div className="flex-1 overflow-auto bg-slate-950 relative">
          <div style={{ width: TOTAL_WIDTH, minHeight: '100%' }} className="relative">

            {/* X-axis header — sticky */}
            <div
              className="sticky top-0 bg-slate-900/90 backdrop-blur z-20 border-b border-slate-800 flex"
              style={{ height: HEADER_H }}
            >
              {Array.from({ length: 25 }).map((_, i) => (
                <div
                  key={i}
                  className="absolute text-[10px] text-slate-500 pt-1 -translate-x-1/2"
                  style={{ left: (i / 24) * TOTAL_WIDTH }}
                >
                  {String(i).padStart(2, '0')}:00
                </div>
              ))}
            </div>

            {/* Vertical grid lines */}
            {Array.from({ length: 25 }).map((_, i) => (
              <div
                key={i}
                className="absolute top-0 bottom-0 border-l border-slate-800/30 pointer-events-none"
                style={{ left: (i / 24) * TOTAL_WIDTH }}
              />
            ))}

            {/* ── Train row ── */}
            <div
              className="absolute border-b border-slate-800/50 w-full"
              style={{ top: HEADER_H, height: ROW_HEIGHT }}
            >
              {(movements as TrainMovement[]).map(m => {
                const dep = m.departure_time || m.scheduled_departure;
                const arr = m.arrival_time || m.scheduled_arrival;
                return (
                  <div
                    key={m.id}
                    className="absolute h-8 top-1/2 -translate-y-1/2 bg-slate-700/80 rounded border border-slate-600 group cursor-pointer hover:bg-slate-600/90 transition-colors"
                    style={{
                      left: timeToX(dep, TOTAL_WIDTH),
                      width: durationToWidth(dep, arr, TOTAL_WIDTH),
                    }}
                  >
                    <div className="hidden group-hover:flex absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 bg-slate-800 text-xs px-2 py-1.5 rounded shadow-lg whitespace-nowrap z-30 border border-slate-700 text-slate-200 flex-col gap-0.5">
                      <span className="font-semibold">{m.train_number || m.train_id}</span>
                      <span className="text-slate-400">{dep?.slice(0, 5)} → {arr?.slice(0, 5)}</span>
                      <span className="text-slate-500 capitalize">{m.train_type}</span>
                    </div>
                    <span className="absolute inset-0 flex items-center px-1.5 text-[9px] font-mono text-slate-400 truncate">
                      {m.train_number}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* ── Blocks row ── */}
            <div
              className="absolute border-b border-slate-800/50 w-full"
              style={{ top: HEADER_H + ROW_HEIGHT, height: ROW_HEIGHT }}
            >
              {blocks.map((b: OptimizedBlock) => {
                const risk = blockRisk(b);
                const avgScore = b.tasks?.length
                  ? (b.tasks.reduce((acc: number, t: any) => acc + (t.ml_metadata?.priority_score || 50), 0) / b.tasks.length).toFixed(1)
                  : null;

                return (
                  <div
                    key={b.id}
                    className={`absolute h-11 top-1/2 -translate-y-1/2 bg-gradient-to-r ${riskColour(risk)} rounded border-2 group cursor-pointer shadow-md`}
                    style={{
                      left: timeToX(b.block_start, TOTAL_WIDTH),
                      width: durationToWidth(b.block_start, b.block_end, TOTAL_WIDTH),
                    }}
                  >
                    {/* Tooltip */}
                    <div className="hidden group-hover:flex absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-slate-800 text-xs px-3 py-2 rounded-lg shadow-xl whitespace-nowrap z-30 border border-slate-700 text-slate-200 flex-col gap-1 min-w-[200px]">
                      <span className="font-bold text-blue-400 font-mono">{b.block_code}</span>
                      <span className="text-slate-300">{b.block_start?.slice(0, 5)} – {b.block_end?.slice(0, 5)}</span>
                      <span className="text-slate-400">{b.task_count} tasks · {(b.departments || []).join(', ')}</span>
                      {avgScore && (
                        <span className="flex items-center gap-1 text-blue-300">
                          <Activity size={10} /> Avg ML score: {avgScore}
                        </span>
                      )}
                      <span className={`text-xs font-semibold ${risk === 'high' ? 'text-red-400' : risk === 'medium' ? 'text-amber-400' : 'text-emerald-400'}`}>
                        Risk: {risk.toUpperCase()}
                      </span>
                    </div>
                    <span className="absolute inset-0 flex items-center px-1.5 text-[9px] font-mono text-white/80 truncate">
                      {b.block_code}
                    </span>
                  </div>
                );
              })}
            </div>

          </div>
        </div>
      </div>

      {/* No data notice */}
      {blocks.length === 0 && !latestRun && (
        <div className="text-center text-slate-500 text-sm py-2">
          No planning run available. Generate a block plan first.
        </div>
      )}
      {latestRun && blocks.length === 0 && (
        <div className="text-center text-slate-500 text-sm py-2">
          No blocks scheduled for {date} on corridor {corridor}.
        </div>
      )}
    </div>
  );
}
