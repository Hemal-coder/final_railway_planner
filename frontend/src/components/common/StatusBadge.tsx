import clsx from 'clsx';
import type { Severity, Department } from '../../types';

interface SeverityBadgeProps {
  severity: Severity;
  label?: string;
}

export function SeverityBadge({ severity, label }: SeverityBadgeProps) {
  return (
    <span className={clsx(
      severity === 'critical' && 'badge-critical',
      severity === 'high' && 'badge-high',
      severity === 'medium' && 'badge-medium',
      severity === 'low' && 'badge-low',
    )}>
      {label || severity}
    </span>
  );
}

interface DeptChipProps {
  department: Department;
}

export function DeptChip({ department }: DeptChipProps) {
  return (
    <span className={clsx(
      department === 'engineering' && 'engineering-chip',
      department === 'signalling' && 'signalling-chip',
      department === 'traction' && 'traction-chip',
      !['engineering', 'signalling', 'traction'].includes(department) && 'badge-info',
    )}>
      {department === 'engineering' ? 'Eng' : department === 'signalling' ? 'S&T' : department === 'traction' ? 'Traction' : department}
    </span>
  );
}

interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const cls =
    status === 'completed' || status === 'approved' ? 'badge-low' :
    status === 'failed' || status === 'rejected' ? 'badge-critical' :
    status === 'running' ? 'badge-info' :
    'badge-medium';
  return <span className={cls}>{status}</span>;
}

interface PriorityBarProps {
  score: number;
}

export function PriorityBar({ score }: PriorityBarProps) {
  const color =
    score >= 80 ? 'bg-red-500' :
    score >= 60 ? 'bg-orange-500' :
    score >= 40 ? 'bg-yellow-500' :
    'bg-emerald-500';

  return (
    <div className="flex items-center gap-2">
      <div className="progress-bar w-20 flex-shrink-0">
        <div className={`progress-fill ${color}`} style={{ width: `${Math.min(100, score)}%` }} />
      </div>
      <span className="text-xs text-slate-400 tabular-nums">{score?.toFixed(0)}</span>
    </div>
  );
}
