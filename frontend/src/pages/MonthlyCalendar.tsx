import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { calendarApi } from '../api/scenarios';
import { ChevronLeft, ChevronRight, Calendar as CalIcon, Info, X } from 'lucide-react';

export default function MonthlyCalendar() {
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [activeDayBlocks, setActiveDayBlocks] = useState<{ date: string; blocks: any[] } | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));

  // Query live monthly calendar API
  const { data: monthData, isLoading } = useQuery({
    queryKey: ['monthly-calendar', year, month + 1],
    queryFn: () => calendarApi.getMonthly(year, month + 1),
  });

  const getDaysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  const getFirstDayOfMonth = (y: number, m: number) => new Date(y, m, 1).getDay();

  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const offset = firstDay === 0 ? 6 : firstDay - 1;

  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let i = 1; i <= daysInMonth; i++) cells.push(i);

  const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const todayDateNum = today.getDate();

  const daysMap = monthData?.days || {};

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <CalIcon className="text-blue-400" size={24} />
            Monthly Maintenance View
          </h1>
          <p className="page-subtitle">Module 15: Long-term maintenance horizon & daily block density</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex bg-slate-900 rounded-lg border border-slate-700">
            <button onClick={prevMonth} className="p-2 text-slate-400 hover:text-slate-200">
              <ChevronLeft size={18} />
            </button>
            <div className="px-4 py-2 text-sm font-semibold text-slate-200 border-x border-slate-700 w-44 text-center font-mono">
              {monthName}
            </div>
            <button onClick={nextMonth} className="p-2 text-slate-400 hover:text-slate-200">
              <ChevronRight size={18} />
            </button>
          </div>
          {!isCurrentMonth && (
            <button onClick={() => setCurrentDate(new Date())} className="btn-secondary text-xs py-2 px-3">
              Today
            </button>
          )}
        </div>
      </div>

      {/* Aggregate Statistics Header */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="card py-4 px-6 flex justify-between items-center bg-slate-900 border-slate-800">
          <div>
            <span className="text-slate-400 text-xs font-medium block">Total Scheduled Blocks</span>
            <span className="text-2xl font-bold text-blue-400">{monthData?.total_blocks || 0}</span>
          </div>
          <div className="w-10 h-10 rounded-full bg-blue-900/30 border border-blue-800 flex items-center justify-center text-blue-400 font-bold">
            {monthData?.total_blocks || 0}
          </div>
        </div>

        <div className="card py-4 px-6 flex justify-between items-center bg-slate-900 border-slate-800">
          <div>
            <span className="text-slate-400 text-xs font-medium block">Total Tasks Scheduled</span>
            <span className="text-2xl font-bold text-emerald-400">{monthData?.tasks_scheduled || 0}</span>
          </div>
          <div className="w-10 h-10 rounded-full bg-emerald-900/30 border border-emerald-800 flex items-center justify-center text-emerald-400 font-bold">
            {monthData?.tasks_scheduled || 0}
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="card p-0 overflow-hidden border-slate-800 rounded-xl shadow-xl">
        <div className="grid grid-cols-7 border-b border-slate-800 bg-slate-950 text-xs font-semibold text-slate-400">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d} className="p-3 text-center border-r border-slate-800 last:border-0">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 bg-slate-900/40">
          {cells.map((day, i) => {
            if (!day) return <div key={i} className="min-h-[110px] border-r border-b border-slate-800/60 bg-slate-950/40" />;

            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const blocks = daysMap[dateStr] || [];
            const isToday = isCurrentMonth && day === todayDateNum;

            return (
              <div
                key={i}
                onClick={() => blocks.length > 0 && setActiveDayBlocks({ date: dateStr, blocks })}
                className={`min-h-[110px] border-r border-b border-slate-800/60 p-2.5 transition-colors cursor-pointer group ${
                  isToday ? 'bg-blue-950/30' : 'hover:bg-slate-800/40'
                }`}
              >
                <div className="flex justify-between items-center mb-2">
                  <span
                    className={`text-xs font-bold ${
                      isToday
                        ? 'bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center shadow-lg shadow-blue-900/50'
                        : 'text-slate-400'
                    }`}
                  >
                    {day}
                  </span>
                  {blocks.length > 0 && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                  )}
                </div>

                {blocks.length > 0 ? (
                  <div className="space-y-1">
                    <div className="text-[10px] bg-blue-900/40 text-blue-300 px-2 py-0.5 rounded border border-blue-800 truncate font-mono">
                      {blocks.length} Block(s)
                    </div>
                    <div className="text-[10px] bg-emerald-900/30 text-emerald-400 px-2 py-0.5 rounded border border-emerald-900 truncate font-mono">
                      {blocks.reduce((acc: number, b: any) => acc + (b.task_count || 1), 0)} Task(s)
                    </div>
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-600 pt-2 italic hidden group-hover:block">No blocks</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Day Blocks Modal */}
      {activeDayBlocks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center p-4 border-b border-slate-800">
              <h3 className="font-bold text-slate-100 text-base flex items-center gap-2">
                <Info size={18} className="text-blue-400" />
                Scheduled Maintenance for {activeDayBlocks.date}
              </h3>
              <button onClick={() => setActiveDayBlocks(null)} className="text-slate-400 hover:text-slate-200 p-1">
                <X size={20} />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-96 overflow-y-auto">
              {activeDayBlocks.blocks.map((b: any) => (
                <div key={b.id} className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs space-y-1.5">
                  <div className="flex justify-between items-center font-mono font-bold text-blue-400">
                    <span>{b.block_code}</span>
                    <span className="text-slate-300 font-sans">{b.start_time} - {b.end_time} ({b.duration}m)</span>
                  </div>
                  <p className="text-slate-300 font-medium">Corridor: {b.corridor_id}</p>
                  <p className="text-slate-400">Departments: {(b.departments || []).join(', ')}</p>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-slate-800 flex justify-end">
              <button onClick={() => setActiveDayBlocks(null)} className="btn-secondary text-xs px-4 py-2">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
