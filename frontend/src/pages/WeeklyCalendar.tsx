import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { calendarApi } from '../api/scenarios';
import { ChevronLeft, ChevronRight, Calendar as CalIcon, Info, X, Clock, Wrench, ShieldCheck } from 'lucide-react';

export default function WeeklyCalendar() {
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [activeModalBlock, setActiveModalBlock] = useState<any>(null);

  // Compute Monday date for current week offset
  const today = new Date();
  const currentMonday = new Date(today);
  currentMonday.setDate(today.getDate() - (today.getDay() === 0 ? 6 : today.getDay() - 1) + weekOffset * 7);

  const startStr = `${currentMonday.getFullYear()}-${String(currentMonday.getMonth() + 1).padStart(2, '0')}-${String(currentMonday.getDate()).padStart(2, '0')}`;
  const Sunday = new Date(currentMonday);
  Sunday.setDate(currentMonday.getDate() + 6);
  const endStr = `${Sunday.getFullYear()}-${String(Sunday.getMonth() + 1).padStart(2, '0')}-${String(Sunday.getDate()).padStart(2, '0')}`;

  // Query live weekly calendar endpoint
  const { data: calendarData, isLoading } = useQuery({
    queryKey: ['weekly-calendar', startStr, endStr],
    queryFn: () => calendarApi.getWeekly(startStr, endStr),
  });

  const daysMap = calendarData?.days || {};

  const daysList = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(currentMonday);
    d.setDate(currentMonday.getDate() + i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const blocks = daysMap[dateStr] || [];

    return {
      date: d,
      dateStr,
      dayName: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i],
      blocks,
    };
  });

  return (
    <div className="space-y-6 flex flex-col min-h-[650px]">
      <div className="page-header shrink-0">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <CalIcon className="text-blue-400" size={24} />
            Weekly Scheduled Maintenance Calendar
          </h1>
          <p className="page-subtitle">Module 14: Active scheduled maintenance blocks (Monday → Sunday)</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex bg-slate-900 rounded-lg border border-slate-700">
            <button onClick={() => setWeekOffset(o => o - 1)} className="p-2 text-slate-400 hover:text-slate-200">
              <ChevronLeft size={18} />
            </button>
            <div className="px-4 py-2 text-xs font-semibold text-slate-200 border-x border-slate-700 font-mono">
              {startStr} — {endStr}
            </div>
            <button onClick={() => setWeekOffset(o => o + 1)} className="p-2 text-slate-400 hover:text-slate-200">
              <ChevronRight size={18} />
            </button>
          </div>
          {weekOffset !== 0 && (
            <button onClick={() => setWeekOffset(0)} className="btn-secondary text-xs py-2 px-3">
              This Week
            </button>
          )}
        </div>
      </div>

      {/* Calendar 7-Day Grid */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-7 gap-3 min-h-[500px]">
        {daysList.map((day) => (
          <div
            key={day.dateStr}
            className={`flex flex-col rounded-xl border overflow-hidden transition-all bg-slate-900 border-slate-800 hover:border-slate-700`}
          >
            {/* Day Header */}
            <div className="p-2.5 text-center text-xs font-semibold border-b bg-slate-950 border-slate-800 text-slate-300 flex justify-between items-center">
              <span>{day.dayName}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                day.dateStr === `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
                  ? 'bg-blue-600 text-white font-bold' : 'text-slate-400'
              }`}>
                {day.date.getDate()}
              </span>
            </div>

            {/* Blocks Body */}
            <div className="flex-1 p-2 space-y-2 overflow-y-auto max-h-[450px]">
              {isLoading ? (
                <div className="text-center text-slate-600 text-xs py-6">Loading…</div>
              ) : day.blocks.length === 0 ? (
                <div className="h-28 flex items-center justify-center text-slate-600 text-xs italic">
                  No active blocks
                </div>
              ) : (
                day.blocks.map((b: any) => (
                  <div
                    key={b.id}
                    onClick={() => setActiveModalBlock(b)}
                    className="bg-slate-950 border border-slate-800 hover:border-blue-500/70 p-2.5 rounded-lg text-xs space-y-1.5 cursor-pointer transition-all hover:scale-[1.02] shadow-sm group"
                  >
                    <div className="flex justify-between items-center font-mono">
                      <span className="font-bold text-blue-400">{b.block_code}</span>
                      <span className="text-[10px] text-slate-400">{b.start_time}-{b.end_time}</span>
                    </div>

                    <div className="text-[11px] text-slate-300 truncate">{b.corridor_id}</div>

                    <div className="flex justify-between items-center pt-1 border-t border-slate-800/80 text-[10px] text-slate-500">
                      <span className="capitalize">{b.department || 'engineering'}</span>
                      <span className="font-semibold text-emerald-400">{b.duration}m</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Block Details Modal */}
      {activeModalBlock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center p-4 border-b border-slate-800">
              <h3 className="font-bold text-slate-100 text-base flex items-center gap-2">
                <Info size={18} className="text-blue-400" />
                Block Details: {activeModalBlock.block_code}
              </h3>
              <button onClick={() => setActiveModalBlock(null)} className="text-slate-400 hover:text-slate-200 p-1">
                <X size={20} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs">
                <div>
                  <span className="text-slate-500 block">Corridor & Section</span>
                  <span className="font-semibold text-slate-200">{activeModalBlock.corridor_id} / {activeModalBlock.section_id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Department</span>
                  <span className="font-semibold text-blue-400 capitalize">{activeModalBlock.department}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Scheduled Window</span>
                  <span className="font-mono text-slate-200">{activeModalBlock.start_time} - {activeModalBlock.end_time}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Duration</span>
                  <span className="font-mono text-emerald-400 font-bold">{activeModalBlock.duration} minutes</span>
                </div>
              </div>

              {/* Tasks List with Asset, Resource, Machinery, Train Clearance */}
              <div>
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Scheduled Tasks & Operational Assets
                </h4>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {activeModalBlock.tasks?.map((t: any, idx: number) => (
                    <div key={idx} className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs space-y-1">
                      <div className="flex justify-between font-mono font-semibold text-blue-400">
                        <span>{t.task_code}</span>
                        <span className="text-slate-400 font-sans capitalize">{t.department}</span>
                      </div>
                      <p className="text-slate-300">{t.description}</p>
                      <div className="pt-1 text-[11px] text-slate-400 space-y-0.5 border-t border-slate-800/80">
                        <p><strong className="text-slate-500">Asset:</strong> {t.asset}</p>
                        <p><strong className="text-slate-500">Resource & Machinery:</strong> {t.resource} · {t.machinery}</p>
                        <p><strong className="text-slate-500">Train Clearance:</strong> <span className="text-emerald-400">{t.train_clearance}</span></p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-800 flex justify-end">
              <button onClick={() => setActiveModalBlock(null)} className="btn-secondary text-xs px-4 py-2">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
