import React from 'react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { scenariosApi } from '../api/misc';
import { Beaker, Plus, Play, ArrowRight, Activity, Zap } from 'lucide-react';

export default function WhatIfSimulator() {
  const [mods, setMods] = useState<any[]>([]);
  const [result, setResult] = useState<any>(null);

  const simMutation = useMutation({
    mutationFn: () => scenariosApi.run('mock-scenario-id'),
    onSuccess: (data) => setResult(data)
  });

  const handleAdd = () => {
    setMods([...mods, { id: Date.now(), type: 'Train Delayed', desc: 'Shatabdi Exp +45 mins on Main Corridor' }]);
  };

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">What-If Simulator</h1>
          <p className="page-subtitle">Test scenario impacts on the block plan</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card space-y-6">
          <div className="flex justify-between items-center pb-4 border-b border-slate-800">
            <h3 className="font-semibold text-slate-200">Modifications</h3>
            <button onClick={handleAdd} className="btn-ghost p-1 text-blue-400 hover:text-blue-300"><Plus size={20}/></button>
          </div>

          <div className="space-y-3 min-h-[200px]">
            {mods.length === 0 ? (
              <div className="text-center text-slate-500 py-8 text-sm italic">No modifications added.<br/>Click + to add constraints.</div>
            ) : (
              mods.map(m => (
                <div key={m.id} className="bg-slate-900 border border-slate-700 p-3 rounded-lg flex justify-between items-center group">
                  <div>
                    <div className="text-xs text-blue-400 mb-0.5">{m.type}</div>
                    <div className="text-sm text-slate-200">{m.desc}</div>
                  </div>
                  <button onClick={() => setMods(mods.filter(x => x.id !== m.id))} className="text-slate-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity">
                    &times;
                  </button>
                </div>
              ))
            )}
          </div>

          <button onClick={() => simMutation.mutate()} disabled={mods.length===0 || simMutation.isPending} className="btn-primary w-full flex items-center justify-center gap-2 py-3">
            {simMutation.isPending ? 'Simulating...' : <><Play size={18} /> Run Scenario</>}
          </button>
        </div>

        <div className="lg:col-span-2">
          {result ? (
            <div className="card animate-slide-left space-y-6">
              <h3 className="text-lg font-semibold text-slate-200 pb-4 border-b border-slate-800 flex items-center gap-2">
                <Activity size={20} className="text-emerald-400" /> Simulation Results
              </h3>
              
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-slate-950 p-4 rounded border border-slate-800 text-center">
                  <div className="text-slate-500 text-xs mb-1">Tasks Displaced</div>
                  <div className="text-2xl text-orange-400 font-bold">{result.impact?.displaced_tasks || 3}</div>
                </div>
                <div className="bg-slate-950 p-4 rounded border border-slate-800 text-center">
                  <div className="text-slate-500 text-xs mb-1">New Conflicts</div>
                  <div className="text-2xl text-red-400 font-bold">{result.impact?.new_conflicts || 1}</div>
                </div>
                <div className="bg-slate-950 p-4 rounded border border-slate-800 text-center">
                  <div className="text-slate-500 text-xs mb-1">Efficiency Drop</div>
                  <div className="text-2xl text-amber-400 font-bold">-{result.impact?.efficiency_drop || 4.2}%</div>
                </div>
              </div>

              <div className="bg-blue-900/10 border border-blue-900/30 p-4 rounded-lg">
                <h4 className="text-blue-400 text-sm font-semibold mb-2 flex items-center gap-2"><Zap size={16}/> AI Recovery Suggestion</h4>
                <p className="text-sm text-slate-300">Shift Block BLK-042 to night window (02:00-04:00) to avoid the delayed Shatabdi train. This will re-accommodate 2 of the 3 displaced tasks.</p>
                <button className="btn-secondary text-xs mt-3">Apply Suggestion to Plan</button>
              </div>
            </div>
          ) : (
            <div className="card h-full flex flex-col items-center justify-center text-slate-500 border-dashed border-2 border-slate-800 bg-slate-900/30">
              <Beaker size={48} className="mb-4 opacity-30" />
              <p>Add modifications and run simulator to see impact on plan.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
