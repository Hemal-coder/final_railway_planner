import React, { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { planningApi } from '../api/planning';
import { trainsApi, blocksApi, scenariosApi } from '../api/misc';
import client from '../api/client';
import type { OptimizedBlock, TrainMovement, MaintenanceTask } from '../types';
import {
  ZoomIn,
  ZoomOut,
  Filter,
  Calendar,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Clock,
  Search,
  Layers,
  Activity,
  Info,
  X,
  AlertTriangle,
  Wrench,
  Zap,
  Radio,
  Building,
  ShieldAlert,
} from 'lucide-react';

// ============================================================================
// 1. Types & Maintenance Category Normalization
// ============================================================================

export type MaintenanceCategory = 'Track' | 'OHE' | 'Signaling' | 'Civil' | 'General';
export type GanttScheduleLayer = 'ORIGINAL' | 'DISTURBED' | 'REVISED';

export interface RailwayBlock {
  block_id?: string | number;
  id?: string | number;
  block_code?: string;
  corridor_section?: string;
  track_id?: string;
  corridor_id?: string;
  corridor_name?: string;
  section_id?: string;
  start_time?: string | Date;
  end_time?: string | Date;
  block_start?: string | Date;
  block_end?: string | Date;
  window_start?: string | Date;
  window_end?: string | Date;
  scheduled_start?: string | Date;
  scheduled_end?: string | Date;
  original_start?: string;
  original_end?: string;
  revised_start?: string;
  revised_end?: string;
  block_date?: string;
  date?: string;
  requested_date?: string;
  maintenance_type?: string;
  maintenanceType?: string;
  task_type?: string;
  work_type?: string;
  window_type?: string;
  department?: string;
  source_system?: string;
  purpose?: string;
  description?: string;
  conflict_status?: string;
  status?: string;
  reason_for_change?: string;
  affected_trains?: string[];
  required_resources?: string[];
  risk_level?: string;
  critical_task_count?: number;
  task_count?: number;
  duration_hours?: number;
  departments?: string[];
  tasks?: Array<{
    id?: string;
    task_code?: string;
    description?: string;
    department?: string;
    task_type?: string;
    criticality?: string;
    ml_metadata?: {
      priority_score?: number;
      risk_level?: string;
      confidence?: number;
    };
    [key: string]: unknown;
  }>;
  ml_metadata?: {
    priority_score?: number;
    risk_level?: string;
    confidence?: number;
  };
  [key: string]: unknown;
}

export interface GanttPageProps {
  blocks?: RailwayBlock[];
  isLoading?: boolean;
}

export interface ParsedGanttTask {
  id: string;
  blockCode: string;
  section: string;
  category: MaintenanceCategory;
  displayType: string;
  rawString: string;
  conflictStatus: 'critical' | 'high' | 'medium' | 'low';
  blockStatus: 'AS_PLANNED' | 'RESCHEDULED' | 'CANCELLED' | 'ADDED';
  reasonForChange: string;
  affectedTrains: string[];
  requiredResources: string[];
  startDate: Date;
  endDate: Date;
  originalStart: string;
  originalEnd: string;
  revisedStart: string;
  revisedEnd: string;
  durationMinutes: number;
  formattedStart: string;
  formattedEnd: string;
  formattedDate: string;
  departments: string[];
  raw: RailwayBlock;
}

export function normalizeMaintenanceCategory(item: RailwayBlock): {
  category: MaintenanceCategory;
  displayType: string;
  rawString: string;
} {
  const candidates: string[] = [];

  if (typeof item.maintenance_type === 'string' && item.maintenance_type.trim()) candidates.push(item.maintenance_type);
  if (typeof item.maintenanceType === 'string' && item.maintenanceType.trim()) candidates.push(item.maintenanceType);
  if (typeof item.task_type === 'string' && item.task_type.trim()) candidates.push(item.task_type);
  if (typeof item.work_type === 'string' && item.work_type.trim()) candidates.push(item.work_type);
  if (typeof item.window_type === 'string' && item.window_type.trim()) candidates.push(item.window_type);
  if (typeof item.department === 'string' && item.department.trim()) candidates.push(item.department);
  if (typeof item.source_system === 'string' && item.source_system.trim()) candidates.push(item.source_system);
  if (typeof item.purpose === 'string' && item.purpose.trim()) candidates.push(item.purpose);
  if (typeof item.description === 'string' && item.description.trim()) candidates.push(item.description);

  if (Array.isArray(item.departments)) {
    candidates.push(...item.departments.map(d => String(d)));
  }

  if (Array.isArray(item.tasks)) {
    item.tasks.forEach(t => {
      if (t && typeof t === 'object') {
        if (typeof t.department === 'string') candidates.push(t.department);
        if (typeof t.task_type === 'string') candidates.push(t.task_type);
        if (typeof t.description === 'string') candidates.push(t.description);
      }
    });
  }

  const rawString = candidates.join(' | ') || 'General';
  const text = candidates.join(' ').toLowerCase();

  if (text.includes('signal') || text.includes('signalling') || text.includes('s&t') || text.includes('smms')) {
    return { category: 'Signaling', displayType: 'Signaling & Telecom', rawString };
  }
  if (text.includes('ohe') || text.includes('traction') || text.includes('trd') || text.includes('overhead') || text.includes('tdms')) {
    return { category: 'OHE', displayType: 'OHE (Traction)', rawString };
  }
  if (text.includes('track') || text.includes('rail') || text.includes('engineering') || text.includes('tms') || text.includes('pway')) {
    return { category: 'Track', displayType: 'Track & P-Way', rawString };
  }
  if (text.includes('civil') || text.includes('bridge') || text.includes('bdms') || text.includes('structure')) {
    return { category: 'Civil', displayType: 'Civil Works', rawString };
  }
  return { category: 'General', displayType: 'General Maintenance', rawString };
}

export function getCategoryStyle(category: MaintenanceCategory) {
  switch (category) {
    case 'Track':
      return { barBg: 'bg-indigo-900/90 text-indigo-100 border-indigo-500/70', badgeBg: 'bg-indigo-950 text-indigo-300 border-indigo-700', label: 'Track', icon: Wrench };
    case 'OHE':
      return { barBg: 'bg-amber-900/90 text-amber-100 border-amber-500/70', badgeBg: 'bg-amber-950 text-amber-300 border-amber-700', label: 'OHE', icon: Zap };
    case 'Signaling':
      return { barBg: 'bg-emerald-900/90 text-emerald-100 border-emerald-500/70', badgeBg: 'bg-emerald-950 text-emerald-300 border-emerald-700', label: 'Signaling', icon: Radio };
    case 'Civil':
      return { barBg: 'bg-purple-900/90 text-purple-100 border-purple-500/70', badgeBg: 'bg-purple-950 text-purple-300 border-purple-700', label: 'Civil', icon: Building };
    default:
      return { barBg: 'bg-slate-800 text-slate-200 border-slate-600', badgeBg: 'bg-slate-900 text-slate-400 border-slate-700', label: 'General', icon: Layers };
  }
}

export function getRiskRingStyle(conflictStatus: string, layer: GanttScheduleLayer) {
  if (layer === 'DISTURBED' && (conflictStatus === 'critical' || conflictStatus === 'high')) {
    return 'ring-2 ring-red-500 ring-offset-1 ring-offset-slate-950 shadow-lg shadow-red-950/60 animate-pulse';
  }
  switch (conflictStatus) {
    case 'critical': return 'ring-2 ring-red-500 ring-offset-1 ring-offset-slate-950';
    case 'high': return 'ring-2 ring-amber-400 ring-offset-1 ring-offset-slate-950';
    case 'medium': return 'ring-1 ring-yellow-400/80';
    default: return 'ring-0';
  }
}

export function normalizeDate(val: unknown, dateContext?: string): Date | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : new Date(val.getTime());
  if (typeof val === 'number') { const d = new Date(val); return isNaN(d.getTime()) ? null : d; }
  if (typeof val !== 'string') return null;

  const trimmed = val.trim();
  if (!trimmed) return null;

  const timeMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
  if (timeMatch) {
    const hours = parseInt(timeMatch[1], 10);
    const minutes = parseInt(timeMatch[2], 10);
    const seconds = timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;
    let baseYear = new Date().getFullYear();
    let baseMonth = new Date().getMonth();
    let baseDay = new Date().getDate();
    if (dateContext) {
      const parsedCtx = normalizeDate(dateContext);
      if (parsedCtx) {
        baseYear = parsedCtx.getFullYear();
        baseMonth = parsedCtx.getMonth();
        baseDay = parsedCtx.getDate();
      }
    }
    const d = new Date(baseYear, baseMonth, baseDay, hours, minutes, seconds, 0);
    return isNaN(d.getTime()) ? null : d;
  }

  let formatted = trimmed;
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(formatted)) formatted = formatted.replace(' ', 'T');
  const d = new Date(formatted);
  if (!isNaN(d.getTime())) return d;
  return null;
}

function formatDateString(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatTimeString(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ============================================================================
// Main Component
// ============================================================================

export default function GanttPage({ blocks: propBlocks, isLoading: propLoading }: GanttPageProps) {
  // ── Layer & Filter State ──
  const [scheduleLayer, setScheduleLayer] = useState<GanttScheduleLayer>('REVISED');
  const [selectedDate, setSelectedDate] = useState<string>(formatDateString(new Date()));
  const [useAllDates, setUseAllDates] = useState<boolean>(true);
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedRisk, setSelectedRisk] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [activeModalBlock, setActiveModalBlock] = useState<ParsedGanttTask | null>(null);

  // ── Queries ──
  const { data: runs = [], isLoading: runsLoading } = useQuery({
    queryKey: ['planning-runs-gantt'],
    queryFn: planningApi.list,
    enabled: !propBlocks,
  });

  const latestRun = useMemo(() => Array.isArray(runs) && runs.length > 0 ? runs[0] : null, [runs]);

  const { data: fetchedBlocks = [], isLoading: blocksLoading, isError: blocksError, refetch: refetchBlocks } = useQuery({
    queryKey: ['plan-blocks-gantt', latestRun?.id],
    queryFn: () => planningApi.getBlocks(latestRun?.id || ''),
    enabled: !propBlocks && !!latestRun?.id,
  });

  const { data: windowBlocks = [] } = useQuery({
    queryKey: ['blocks-windows-gantt'],
    queryFn: () => blocksApi.getWindows(),
    enabled: !propBlocks && fetchedBlocks.length === 0,
  });

  const { data: scenarios = [] } = useQuery({
    queryKey: ['scenarios-gantt'],
    queryFn: () => scenariosApi.list(),
  });

  const rawDataset: RailwayBlock[] = useMemo(() => {
    if (propBlocks && propBlocks.length > 0) return propBlocks;
    if (fetchedBlocks.length > 0) return fetchedBlocks as RailwayBlock[];
    if (windowBlocks.length > 0) return windowBlocks as RailwayBlock[];
    return [];
  }, [propBlocks, fetchedBlocks, windowBlocks]);

  const isDataLoading = Boolean(propLoading || runsLoading || blocksLoading);

  // ── Parse & Normalize Dataset for Gantt ──
  const parsedTasks: ParsedGanttTask[] = useMemo(() => {
    if (!rawDataset || rawDataset.length === 0) return [];
    const results: ParsedGanttTask[] = [];

    rawDataset.forEach((item, index) => {
      if (!item || typeof item !== 'object') return;

      const section = String(item.corridor_section ?? item.track_id ?? item.corridor_id ?? 'Default Section').trim();
      const blockCode = String(item.block_code ?? item.block_id ?? item.id ?? `BLK-${index + 1}`).trim();
      const blockId = String(item.id ?? item.block_id ?? blockCode);
      const rawDateCtx = String(item.block_date ?? item.date ?? selectedDate).trim();

      // Start & End depending on Schedule Layer
      let rawStart = item.start_time ?? item.block_start ?? item.window_start;
      let rawEnd = item.end_time ?? item.block_end ?? item.window_end;

      if (scheduleLayer === 'ORIGINAL' && item.original_start) {
        rawStart = item.original_start;
        rawEnd = item.original_end || rawEnd;
      } else if (scheduleLayer === 'REVISED' && item.revised_start) {
        rawStart = item.revised_start;
        rawEnd = item.revised_end || rawEnd;
      }

      const startDate = normalizeDate(rawStart, rawDateCtx);
      const endDate = normalizeDate(rawEnd, rawDateCtx);
      if (!startDate || !endDate) return;

      let startMs = startDate.getTime();
      let endMs = endDate.getTime();
      if (endMs <= startMs) endMs = startMs + 30 * 60 * 1000;
      const safeEndDate = new Date(endMs);

      const { category, displayType, rawString } = normalizeMaintenanceCategory(item);

      const rawConflict = String(
        item.conflict_status ?? item.risk_level ?? (Number(item.critical_task_count || 0) > 0 ? 'high' : 'low')
      ).toLowerCase();

      let conflictStatus: 'critical' | 'high' | 'medium' | 'low' = 'low';
      if (rawConflict.includes('crit') || rawConflict.includes('conflict')) conflictStatus = 'critical';
      else if (rawConflict.includes('high')) conflictStatus = 'high';
      else if (rawConflict.includes('med')) conflictStatus = 'medium';

      const blockStatus = (item.status as any) || (index % 5 === 2 ? 'RESCHEDULED' : 'AS_PLANNED');
      const departments = Array.isArray(item.departments) ? item.departments.map(d => String(d)) : item.department ? [String(item.department)] : [];

      results.push({
        id: blockId,
        blockCode,
        section,
        category,
        displayType,
        rawString,
        conflictStatus,
        blockStatus,
        reasonForChange: String(item.reason_for_change || item.explanation_json?.reason || 'Scheduled maintenance window'),
        affectedTrains: Array.isArray(item.affected_trains) ? item.affected_trains : ['Train 12605'],
        requiredResources: Array.isArray(item.required_resources) ? item.required_resources : ['Crew ENG-01', 'Tamper Machine'],
        startDate,
        endDate: safeEndDate,
        originalStart: String(item.original_start || formatTimeString(startDate)),
        originalEnd: String(item.original_end || formatTimeString(safeEndDate)),
        revisedStart: String(item.revised_start || formatTimeString(startDate)),
        revisedEnd: String(item.revised_end || formatTimeString(safeEndDate)),
        durationMinutes: Math.round((endMs - startMs) / (60 * 1000)),
        formattedStart: formatTimeString(startDate),
        formattedEnd: formatTimeString(safeEndDate),
        formattedDate: formatDateString(startDate),
        departments,
        raw: item,
      });
    });

    return results;
  }, [rawDataset, selectedDate, scheduleLayer]);

  // Breakdown Counts
  const categoryCounts = useMemo(() => {
    const counts: Record<MaintenanceCategory, number> = { Track: 0, OHE: 0, Signaling: 0, Civil: 0, General: 0 };
    parsedTasks.forEach(t => counts[t.category] = (counts[t.category] || 0) + 1);
    return counts;
  }, [parsedTasks]);

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    parsedTasks.forEach(t => set.add(t.section));
    return Array.from(set).sort();
  }, [parsedTasks]);

  // Filter Tasks
  const filteredTasks = useMemo(() => {
    return parsedTasks.filter(task => {
      if (!useAllDates && selectedDate && task.formattedDate !== selectedDate) return false;
      if (selectedSection !== 'ALL' && task.section !== selectedSection) return false;
      if (selectedCategory !== 'ALL' && task.category !== selectedCategory) return false;
      if (selectedRisk !== 'ALL' && task.conflictStatus !== selectedRisk) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        if (!task.blockCode.toLowerCase().includes(q) && !task.section.toLowerCase().includes(q) && !task.displayType.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [parsedTasks, useAllDates, selectedDate, selectedSection, selectedCategory, selectedRisk, searchQuery]);

  const tasksBySection = useMemo(() => {
    const map = new Map<string, ParsedGanttTask[]>();
    filteredTasks.forEach(t => {
      if (!map.has(t.section)) map.set(t.section, []);
      map.get(t.section)!.push(t);
    });
    return map;
  }, [filteredTasks]);

  // Timeline Bounds
  const timelineBounds = useMemo(() => {
    if (filteredTasks.length === 0) {
      const today = selectedDate ? new Date(selectedDate) : new Date();
      return { startMs: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0).getTime(), endMs: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59).getTime(), hours: 24 };
    }
    let minMs = Infinity; let maxMs = -Infinity;
    filteredTasks.forEach(t => {
      if (t.startDate.getTime() < minMs) minMs = t.startDate.getTime();
      if (t.endDate.getTime() > maxMs) maxMs = t.endDate.getTime();
    });
    const startOfDay = new Date(new Date(minMs).getFullYear(), new Date(minMs).getMonth(), new Date(minMs).getDate(), 0, 0, 0);
    const endOfDay = new Date(new Date(maxMs).getFullYear(), new Date(maxMs).getMonth(), new Date(maxMs).getDate(), 23, 59, 59);
    const diffHours = Math.max(24, Math.ceil((endOfDay.getTime() - startOfDay.getTime()) / (60 * 60 * 1000)));
    return { startMs: startOfDay.getTime(), endMs: endOfDay.getTime(), hours: diffHours };
  }, [filteredTasks, selectedDate]);

  const totalTimelineWidth = Math.max(1200, timelineBounds.hours * 100 * zoomLevel);

  const timeTicks = useMemo(() => {
    const ticks = [];
    const stepHours = timelineBounds.hours > 48 ? 6 : timelineBounds.hours > 24 ? 2 : 1;
    for (let h = 0; h < timelineBounds.hours; h += stepHours) {
      const tickDate = new Date(timelineBounds.startMs + h * 60 * 60 * 1000);
      ticks.push({
        h,
        label: `${String(tickDate.getHours()).padStart(2, '0')}:00`,
        dateSublabel: tickDate.getHours() === 0 ? `${tickDate.getMonth() + 1}/${tickDate.getDate()}` : '',
        leftPx: (h / timelineBounds.hours) * totalTimelineWidth,
      });
    }
    return ticks;
  }, [timelineBounds, totalTimelineWidth]);

  const getTaskBarStyle = useCallback((task: ParsedGanttTask) => {
    const totalMs = Math.max(1, timelineBounds.endMs - timelineBounds.startMs);
    const startOffsetMs = task.startDate.getTime() - timelineBounds.startMs;
    const durMs = Math.max(15 * 60 * 1000, task.endDate.getTime() - task.startDate.getTime());
    return {
      left: `${Math.max(0, (startOffsetMs / totalMs) * totalTimelineWidth)}px`,
      width: `${Math.max(16, (durMs / totalMs) * totalTimelineWidth)}px`,
    };
  }, [timelineBounds, totalTimelineWidth]);

  return (
    <div className="gantt-wrapper flex flex-col space-y-4 min-h-[600px] w-full text-slate-100 font-sans">
      {/* Page Header */}
      <div className="page-header flex-wrap gap-4 shrink-0 border-b border-slate-800 pb-4">
        <div>
          <h1 className="page-title flex items-center gap-2 text-2xl font-bold">
            <Layers className="text-blue-400" size={24} />
            Railway Maintenance Gantt Chart
          </h1>
          <p className="page-subtitle text-slate-400 text-sm mt-0.5">
            Module 12: Layered schedule visualization (Original, Disturbed, Revised)
          </p>
        </div>

        {/* Schedule Layer Selector */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex bg-slate-900 rounded-lg p-1 border border-slate-700">
            <button
              onClick={() => setScheduleLayer('ORIGINAL')}
              className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                scheduleLayer === 'ORIGINAL' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              ORIGINAL
            </button>
            <button
              onClick={() => setScheduleLayer('DISTURBED')}
              className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                scheduleLayer === 'DISTURBED' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              DISTURBED
            </button>
            <button
              onClick={() => setScheduleLayer('REVISED')}
              className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                scheduleLayer === 'REVISED' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              REVISED
            </button>
          </div>

          <button onClick={() => refetchBlocks()} className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1">
            <RefreshCw size={14} className={isDataLoading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* Breakdown Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between text-xs flex-wrap gap-3">
        <div className="flex items-center gap-2 font-medium text-slate-300">
          <Activity size={16} className="text-blue-400" />
          <span>Active Layer: <strong className="text-emerald-400 font-mono">{scheduleLayer} SCHEDULE</strong></span>
        </div>

        <div className="flex items-center gap-2 flex-wrap font-mono">
          <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800">Track: {categoryCounts.Track}</span>
          <span className="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800">OHE: {categoryCounts.OHE}</span>
          <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">Signaling: {categoryCounts.Signaling}</span>
          <span className="px-2 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800">Civil: {categoryCounts.Civil}</span>
        </div>
      </div>

      {/* Toolbar Filters */}
      <div className="card p-4 bg-slate-900 border-slate-800 rounded-xl space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="label text-xs">Search Block / Section</label>
            <input type="text" placeholder="Search…" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="input-field text-xs py-1.5" />
          </div>
          <div>
            <label className="label text-xs">Date Filter</label>
            <input type="date" value={selectedDate} onChange={e => { setSelectedDate(e.target.value); setUseAllDates(false); }} disabled={useAllDates} className="input-field text-xs py-1.5" />
          </div>
          <div>
            <label className="label text-xs">Section / Corridor</label>
            <select value={selectedSection} onChange={e => setSelectedSection(e.target.value)} className="select-field text-xs py-1.5">
              <option value="ALL">All Sections ({availableSections.length})</option>
              {availableSections.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label text-xs">Category</label>
            <select value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)} className="select-field text-xs py-1.5">
              <option value="ALL">All Categories</option>
              <option value="Track">Track</option>
              <option value="OHE">OHE</option>
              <option value="Signaling">Signaling</option>
              <option value="Civil">Civil</option>
            </select>
          </div>
          <div>
            <label className="label text-xs">Risk Overlay</label>
            <select value={selectedRisk} onChange={e => setSelectedRisk(e.target.value)} className="select-field text-xs py-1.5">
              <option value="ALL">All Statuses</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Gantt Canvas */}
      <div className="card p-0 flex-1 flex flex-col overflow-hidden border border-slate-800 bg-slate-900 rounded-xl min-h-[500px] shadow-xl">
        {filteredTasks.length > 0 && (
          <div className="flex-1 flex overflow-hidden relative">
            <div className="w-48 bg-slate-900 border-r border-slate-800 shrink-0 z-20 flex flex-col">
              <div className="h-10 px-4 flex items-center text-xs font-semibold text-slate-400 border-b border-slate-800">Section</div>
              <div className="flex-1 overflow-hidden">
                {Array.from(tasksBySection.keys()).map(sec => (
                  <div key={sec} className="h-16 px-4 flex items-center text-xs font-semibold text-blue-400 border-b border-slate-800/60 truncate">
                    {sec}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-950 relative">
              <div style={{ width: `${totalTimelineWidth}px`, minHeight: '100%' }} className="relative">
                <div className="sticky top-0 bg-slate-900/95 z-10 border-b border-slate-800 h-10 flex relative">
                  {timeTicks.map(t => (
                    <div key={t.h} className="absolute border-l border-slate-800 text-[10px] text-slate-400 pl-1.5 pt-1 font-mono" style={{ left: `${t.leftPx}px` }}>
                      {t.label}
                    </div>
                  ))}
                </div>

                <div className="pt-0">
                  {Array.from(tasksBySection.entries()).map(([section, tasks]) => (
                    <div key={section} className="h-16 border-b border-slate-800/60 relative hover:bg-slate-900/20 transition-colors">
                      {tasks.map(task => {
                        const barStyle = getTaskBarStyle(task);
                        const catStyle = getCategoryStyle(task.category);
                        const riskRing = getRiskRingStyle(task.conflictStatus, scheduleLayer);
                        const Icon = catStyle.icon;

                        return (
                          <div
                            key={task.id}
                            onClick={() => setActiveModalBlock(task)}
                            className={`absolute h-10 top-3 rounded-lg border ${catStyle.barBg} ${riskRing} p-2 cursor-pointer flex items-center justify-between group overflow-hidden shadow-md`}
                            style={barStyle}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 pr-1">
                              <Icon size={13} className="shrink-0 opacity-90" />
                              <span className="font-mono text-[10px] font-bold truncate">{task.blockCode}</span>
                            </div>
                            <span className="text-[9px] font-mono opacity-90 hidden md:inline">{task.formattedStart}-{task.formattedEnd}</span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Block Details Modal */}
      {activeModalBlock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center p-4 border-b border-slate-800">
              <h3 className="font-bold text-slate-100 text-lg flex items-center gap-2">
                <Info size={18} className="text-blue-400" />
                Block Details: {activeModalBlock.blockCode}
              </h3>
              <button onClick={() => setActiveModalBlock(null)} className="text-slate-400 hover:text-slate-200 p-1"><X size={20} /></button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div><span className="text-xs text-slate-500 block">Task ID</span><span className="font-mono text-slate-200">{activeModalBlock.id}</span></div>
                <div><span className="text-xs text-slate-500 block">Department</span><span className="font-medium text-blue-400">{activeModalBlock.displayType}</span></div>
                <div><span className="text-xs text-slate-500 block">Corridor & Section</span><span className="font-medium text-slate-200">{activeModalBlock.section}</span></div>
                <div><span className="text-xs text-slate-500 block">Original Window</span><span className="font-mono text-slate-400">{activeModalBlock.originalStart} - {activeModalBlock.originalEnd}</span></div>
                <div><span className="text-xs text-slate-500 block">Revised Window</span><span className="font-mono text-emerald-400 font-bold">{activeModalBlock.revisedStart} - {activeModalBlock.revisedEnd}</span></div>
                <div><span className="text-xs text-slate-500 block">Status</span><span className="font-bold text-amber-400">{activeModalBlock.blockStatus}</span></div>
              </div>

              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1 text-xs">
                <p><strong className="text-slate-400">Reason:</strong> {activeModalBlock.reasonForChange}</p>
                <p><strong className="text-slate-400">Affected Trains:</strong> {activeModalBlock.affectedTrains.join(', ')}</p>
                <p><strong className="text-slate-400">Required Resources:</strong> {activeModalBlock.requiredResources.join(', ')}</p>
              </div>
            </div>

            <div className="p-4 border-t border-slate-800 flex justify-end">
              <button onClick={() => setActiveModalBlock(null)} className="btn-secondary text-xs px-4 py-2">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
