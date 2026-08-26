import React from 'react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { planningApi } from '../api/planning';
import { ChevronLeft, ChevronRight, Calendar as CalIcon } from 'lucide-react';

export default function WeeklyCalendar() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const { data: run } = useQuery({ queryKey: ['latest-run'], queryFn: () => planningApi.get('latest') });
  
  // Dummy generate days based on offset
  const today = new Date();
  today.setDate(today.getDate() + (weekOffset * 7));
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - today.getDay() + 1); // Monday

  const days = Array.from({length: 7}).map((_, i) => {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const dayBlocks = run?.blocks?.filter((b:any) => b.date === dateStr) || [];
    return {
      date: d,
      dateStr,
      dayName: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()],
      blocks: dayBlocks
    };
  });

  return (
    <div className="space-y-6 flex flex-col h-[calc(100vh-6rem)]">
      <div className="page-header shrink-0">
        <div>
          <h1 className="page-title">Weekly Block Calendar</h1>
          <p className="page-subtitle">Overview of scheduled maintenance windows</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex bg-slate-900 rounded-lg border border-slate-700">
            <button onClick={() => setWeekOffset(o => o-1)} className="p-2 text-slate-400 hover:text-slate-200"><ChevronLeft size={18}/></button>
            <div className="px-4 py-2 text-sm font-medium text-slate-200 border-x border-slate-700">
              {days[0].date.toLocaleDateString('en-US', {month:'short', day:'numeric'})} - {days[6].date.toLocaleDateString('en-US', {month:'short', day:'numeric'})}
            </div>
            <button onClick={() => setWeekOffset(o => o+1)} className="p-2 text-slate-400 hover:text-slate-200"><ChevronRight size={18}/></button>
          </div>
        </div>
      </div>

      <div className="flex-1 flex gap-4 overflow-hidden">
        {/* Calendar Grid */}
        <div className="flex-1 grid grid-cols-7 gap-2">
          {days.map((day, i) => (
            <div key={i} className={`flex flex-col rounded-xl border transition-colors cursor-pointer overflow-hidden ${selectedDay === day.dateStr ? 'bg-blue-900/20 border-blue-600' : 'bg-slate-900 border-slate-800 hover:border-slate-600'}`} onClick={() => setSelectedDay(day.dateStr)}>
              <div className={`p-2 text-center text-sm font-medium border-b ${selectedDay === day.dateStr ? 'bg-blue-900/40 border-blue-800 text-blue-300' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
                {day.dayName} {day.date.getDate()}
              </div>
              <div className="flex-1 p-2 space-y-2 overflow-y-auto">
                {day.blocks.map((b:any) => (
                  <div key={b.id} className="bg-slate-800/80 border border-slate-700 p-2 rounded text-xs space-y-1 hover:border-blue-500 transition-colors">
                    <div className="flex justify-between items-center text-slate-300 font-mono">
                      <span>{b.block_code}</span>
                      <span>{b.start_time}-{b.end_time}</span>
                    </div>
                    <div className="text-slate-500 truncate">{b.corridor_id}</div>
                    <div className="flex gap-1 pt-1 border-t border-slate-700/50">
                      {b.departments?.map((d:string) => (
                         <div key={d} className="w-1.5 h-1.5 rounded-full" style={{backgroundColor: d==='engineering'?'#3b82f6':d==='signalling'?'#a855f7':'#f59e0b'}} />
                      ))}
                    </div>
                  </div>
                ))}
                {day.blocks.length === 0 && (
                  <div className="h-full flex items-center justify-center text-slate-600 text-xs italic">No blocks</div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Side Panel */}
        {selectedDay && (
          <div className="w-80 bg-slate-900 rounded-xl border border-slate-700 flex flex-col shrink-0 animate-slide-left">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center">
              <h3 className="font-semibold text-slate-200">Day Details</h3>
              <span className="text-xs text-slate-400 font-mono">{selectedDay}</span>
            </div>
            <div className="p-4 flex-1 overflow-y-auto space-y-4">
              {days.find(d => d.dateStr === selectedDay)?.blocks.map((b:any) => (
                <div key={b.id} className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-2">
                  <div className="text-blue-400 font-mono text-sm">{b.block_code}</div>
                  <div className="text-slate-300 text-xs flex justify-between">
                    <span>Time: {b.start_time} - {b.end_time}</span>
                    <span>Dur: {b.duration}m</span>
                  </div>
                  <div className="text-slate-400 text-xs mt-2 border-t border-slate-800 pt-2">
                    {b.task_count} Tasks Scheduled
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
