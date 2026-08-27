import { Check, Circle, Loader2 } from 'lucide-react';
import clsx from 'clsx';

interface Step {
  label: string;
  status: 'waiting' | 'active' | 'done' | 'error';
}

interface ProgressStepsProps {
  steps: Step[];
}

export default function ProgressSteps({ steps }: ProgressStepsProps) {
  return (
    <div className="space-y-2">
      {steps.map((step, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className={clsx(
            'w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-semibold transition-all duration-300',
            step.status === 'done' && 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40',
            step.status === 'active' && 'bg-blue-500/20 text-blue-400 border border-blue-500/40',
            step.status === 'error' && 'bg-red-500/20 text-red-400 border border-red-500/40',
            step.status === 'waiting' && 'bg-slate-800 text-slate-500 border border-slate-700',
          )}>
            {step.status === 'done' && <Check size={12} />}
            {step.status === 'active' && <Loader2 size={12} className="animate-spin" />}
            {step.status === 'waiting' && i + 1}
            {step.status === 'error' && '!'}
          </div>
          <span className={clsx(
            'text-sm transition-colors duration-300',
            step.status === 'done' && 'text-emerald-400',
            step.status === 'active' && 'text-blue-300 font-medium',
            step.status === 'error' && 'text-red-400',
            step.status === 'waiting' && 'text-slate-500',
          )}>
            {step.label}
          </span>
        </div>
      ))}
    </div>
  );
}
