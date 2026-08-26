import React from 'react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { planningApi } from '../api/planning';
import { ChevronLeft, ChevronRight, Calendar as CalIcon } from 'lucide-react';

export default function MonthlyCalendar() {
  const [currentDate, setCurrentDate] = useState(new Date());

  const { data: run } = useQuery({ queryKey: ['latest-run'], queryFn: () => planningApi.get('latest') });

  const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));

  const cells = [];
  // Empty cells for offset
  for (let i = 0; i < (firstDay === 0 ? 6 : firstDay - 1); i++) cells.push(null);
  // Days
  for (let i = 1; i <= daysInMonth; i++) cells.push(i);

  const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Monthly View</h1>
          <p className="page-subtitle">Long-term maintenance planning horizon</p>
        </div>
        <div className="flex bg-slate-900 rounded-lg border border-slate-700">
          <button onClick={prevMonth} className="p-2 text-slate-400 hover:text-slate-200"><ChevronLeft size={18}/></button>
          <div className="px-4 py-2 text-sm font-medium text-slate-200 border-x border-slate-700 w-40 text-center">
            {monthName}
          </div>
          <button onClick={nextMonth} className="p-2 text-slate-400 hover:text-slate-200"><ChevronRight size={18}/></button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4 mb-4">
        <div className="card py-3 px-4 flex justify-between items-center bg-slate-900/50">
          <span className="text-slate-400 text-sm">Total Blocks</span>
          <span className="text-xl font-bold text-blue-400">{(run?.metrics as any)?.planned_blocks as React.ReactNode || 0}</span>
        </div>
        <div className="card py-3 px-4 flex justify-between items-center bg-slate-900/50">
          <span className="text-slate-400 text-sm">Tasks Scheduled</span>
          <span className="text-xl font-bold text-emerald-400">{(run?.metrics as any)?.tasks_scheduled as React.ReactNode || 0}</span>
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-800 bg-slate-950 text-xs font-medium text-slate-400">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
            <div key={d} className="p-3 text-center border-r border-slate-800 last:border-0">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 bg-slate-900/30">
          {cells.map((day, i) => {
            if (!day) return <div key={i} className="min-h-[100px] border-r border-b border-slate-800 bg-slate-950/50" />;
            
            // Dummy data generation
            const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
            const blocks = run?.blocks?.filter((b:any) => b.date === dateStr) || [];
            
            return (
              <div key={i} className="min-h-[100px] border-r border-b border-slate-800 p-2 hover:bg-slate-800/40 transition-colors cursor-pointer group">
                <div className="flex justify-between items-start mb-2">
                  <span className={`text-sm ${day === new Date().getDate() && month === new Date().getMonth() ? 'bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center' : 'text-slate-400'}`}>{day}</span>
                  {blocks.length > 0 && <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]" title="Critical tasks scheduled" />}
                </div>
                {blocks.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] bg-blue-900/30 text-blue-400 px-1.5 py-0.5 rounded border border-blue-900 truncate">
                      {blocks.length} Blocks
                    </div>
                    <div className="text-[10px] bg-emerald-900/30 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-900 truncate">
                      {blocks.reduce((acc:any, b:any) => acc + (b.task_count||0), 0)} Tasks
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
