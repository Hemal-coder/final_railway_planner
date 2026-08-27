import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { scenariosApi } from "../api/scenarios";
import {
  Beaker,
  Play,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Zap,
  Activity,
  Layers,
  Clock,
  ArrowRight,
  ShieldAlert,
  RotateCcw,
  Sparkles,
  Search,
} from "lucide-react";
import toast from "react-hot-toast";

export default function WhatIfSimulator() {
  const qc = useQueryClient();

  // ── Form States ──
  const [naturalQuery, setNaturalQuery] = useState<string>(
    "Heavy rain from 14:00 to 17:00 on COR-MAIN-01",
  );
  const [disturbanceType, setDisturbanceType] = useState<string>("weather");
  const [targetType, setTargetType] = useState<string>("corridor");
  const [targetId, setTargetId] = useState<string>("COR-MAIN-01");
  const [startTime, setStartTime] = useState<string>("14:00");
  const [endTime, setEndTime] = useState<string>("17:00");
  const [impactMagnitude, setImpactMagnitude] = useState<number>(30);
  const [severity, setSeverity] = useState<string>("high");
  const [description, setDescription] = useState<string>(
    "Heavy rain on main corridor requiring operational restriction",
  );

  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [simulationResult, setSimulationResult] = useState<any>(null);

  // ── Fetch Master Entities for Dynamic Dropdowns ──
  const { data: entityMaster } = useQuery({
    queryKey: ["scenario-entities"],
    queryFn: scenariosApi.getEntities,
  });

  // ── Natural Language Quick Parsing (Rule-Based, No LLM) ──
  const handleAutoParse = () => {
    const raw = naturalQuery.trim();
    if (!raw) return;
    const lower = raw.toLowerCase();

    if (lower.includes("rain") || lower.includes("weather")) {
      setDisturbanceType("weather");
      setTargetType("corridor");
    } else if (lower.includes("delay")) {
      setDisturbanceType("train_delay");
      setTargetType("train");
    } else if (lower.includes("cancel")) {
      setDisturbanceType("train_cancellation");
      setTargetType("train");
    } else if (lower.includes("track") || lower.includes("section")) {
      setDisturbanceType("section_unavailable");
      setTargetType("section");
    } else if (lower.includes("signal")) {
      setDisturbanceType("signal_failure");
      setTargetType("section");
    } else if (
      lower.includes("ohe") ||
      lower.includes("traction") ||
      lower.includes("power")
    ) {
      setDisturbanceType("ohe_issue");
      setTargetType("corridor");
    } else if (lower.includes("emergency")) {
      setDisturbanceType("emergency_maintenance");
      setTargetType("section");
    } else if (lower.includes("duration") || lower.includes("longer")) {
      setDisturbanceType("duration_increase");
      setTargetType("task");
    } else if (lower.includes("crew") || lower.includes("team")) {
      setDisturbanceType("crew_unavailable");
      setTargetType("crew");
    }

    const timeMatches = raw.match(/\b(\d{1,2}:\d{2})\b/g);
    if (timeMatches && timeMatches.length >= 2) {
      setStartTime(timeMatches[0]);
      setEndTime(timeMatches[1]);
    }

    const numMatch = lower.match(/(\d+)\s*(?:min|mins|m|hr|hour)?/);
    if (numMatch) {
      setImpactMagnitude(parseInt(numMatch[1], 10));
    }

    setDescription(raw);
    toast.success("Parsed query into structured disturbance parameters");
  };

  // ── Mutations ──
  const simMutation = useMutation({
    mutationFn: async () => {
      // 1. Create scenario with generic disturbance object
      const scen = await scenariosApi.create({
        name: `${disturbanceType.toUpperCase()} - ${targetId}`,
        modifications: [
          {
            disturbance_type: disturbanceType,
            target_entity_type: targetType,
            target_entity_id: targetId,
            start_time: startTime,
            end_time: endTime,
            impact_magnitude: impactMagnitude,
            severity,
            description,
          },
        ],
      });
      setActiveScenarioId(scen.id);
      // 2. Run simulation via CP-SAT solver
      const res = await scenariosApi.run(scen.id);
      return { scenId: scen.id, res };
    },
    onSuccess: (data) => {
      setSimulationResult(data.res);
      toast.success("What-If simulation completed with CP-SAT rescheduling!");
    },
    onError: (err: any) => {
      const msg =
        err?.response?.data?.detail || err?.message || "Simulation failed";
      toast.error(typeof msg === "string" ? msg : JSON.stringify(msg));
    },
  });

  const acceptMutation = useMutation({
    mutationFn: () => scenariosApi.accept(activeScenarioId!),
    onSuccess: (data) => {
      toast.success(`✓ ${data.message}`);
      // Global state sync: invalidate queries so Gantt & Calendars update instantly!
      qc.invalidateQueries({ queryKey: ["planning-runs"] });
      qc.invalidateQueries({ queryKey: ["plan-blocks"] });
      qc.invalidateQueries({ queryKey: ["weekly-calendar"] });
      qc.invalidateQueries({ queryKey: ["monthly-calendar"] });
      qc.invalidateQueries({ queryKey: ["before-after"] });
      setActiveScenarioId(null);
      setSimulationResult(null);
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.detail || "Failed to commit plan to database",
      );
    },
  });

  const discardMutation = useMutation({
    mutationFn: () => scenariosApi.discard(activeScenarioId!),
    onSuccess: () => {
      toast.success("Scenario discarded — live schedule remains untouched");
      setActiveScenarioId(null);
      setSimulationResult(null);
    },
  });

  // Target Entity Options based on targetType
  const getEntityOptions = () => {
    if (!entityMaster) return [];
    switch (targetType) {
      case "corridor":
        return (
          entityMaster.corridors?.map((c: any) => ({
            id: c.code || c.id,
            label: `${c.code} (${c.name})`,
          })) || []
        );
      case "train":
        return (
          entityMaster.trains?.map((t: any) => ({
            id: t.train_number || t.id,
            label: `Train ${t.train_number || t.id}`,
          })) || []
        );
      case "task":
        return (
          entityMaster.tasks?.map((t: any) => ({
            id: t.task_code || t.id,
            label: `${t.task_code} - ${t.description?.slice(0, 25)}`,
          })) || []
        );
      case "asset":
        return (
          entityMaster.assets?.map((a: any) => ({
            id: a.asset_code || a.id,
            label: `${a.asset_code} (${a.name})`,
          })) || []
        );
      case "resource":
        return (
          entityMaster.resources?.map((r: any) => ({
            id: r.resource_code || r.id,
            label: r.name,
          })) || []
        );
      case "crew":
        return (
          entityMaster.teams?.map((tm: any) => ({
            id: tm.team_code || tm.id,
            label: `${tm.name} (${tm.department})`,
          })) || []
        );
      default:
        return (
          entityMaster.corridors?.map((c: any) => ({
            id: c.code || c.id,
            label: c.code,
          })) || []
        );
    }
  };

  const compMetrics =
    simulationResult?.comparison_metrics || simulationResult?.metrics || {};
  const feas =
    compMetrics.feasibility || simulationResult?.feasibility_scores || {};
  const delay = compMetrics.total_delay || {};
  const confs = compMetrics.active_conflicts || {};
  const affTasks = compMetrics.affected_tasks || {};
  const reschTasks = compMetrics.rescheduled_tasks || {};
  const revisedBlocks =
    simulationResult?.revised_block_plan ||
    simulationResult?.revised_plan ||
    [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Beaker className="text-blue-400" size={24} />
            Data-Driven What-If Disruption Simulator
          </h1>
          <p className="page-subtitle">
            Simulate 14 disturbance types & re-optimize block plans using
            OR-Tools CP-SAT (No LLM required)
          </p>
        </div>
      </div>

      {/* Main Grid: Input Form + Simulation Results */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Disturbance Form */}
        <div className="card space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="font-semibold text-slate-200 border-b border-slate-800 pb-3 flex items-center gap-2">
              <ShieldAlert size={18} className="text-amber-400" />
              Configure Disruption Parameters
            </h3>

            {/* Quick Natural Language Parser Input */}
            <div className="space-y-1 bg-slate-950 p-3 rounded-lg border border-slate-800">
              <label className="label text-[11px] flex justify-between items-center text-slate-400">
                <span>Natural Language Query</span>
                <span className="text-[10px] text-blue-400">Auto-Parser</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={naturalQuery}
                  onChange={(e) => setNaturalQuery(e.target.value)}
                  placeholder="e.g. Heavy rain from 14:00 to 17:00 on COR-MAIN-01"
                  className="input-field text-xs py-1.5"
                />
                <button
                  type="button"
                  onClick={handleAutoParse}
                  className="btn-secondary text-xs px-2 shrink-0 flex items-center gap-1"
                  title="Auto Parse"
                >
                  <Sparkles size={14} className="text-amber-400" /> Parse
                </button>
              </div>
            </div>

            {/* Structured Form Fields */}
            <div className="space-y-3">
              {/* Disturbance Type */}
              <div>
                <label className="label text-xs">Disturbance Type</label>
                <select
                  value={disturbanceType}
                  onChange={(e) => setDisturbanceType(e.target.value)}
                  className="select-field text-xs py-1.5"
                >
                  <option value="weather">
                    1. Weather / Rain Operational Restriction
                  </option>
                  <option value="train_delay">
                    2. Train Delay & Propagation
                  </option>
                  <option value="train_cancellation">
                    3. Train Cancellation
                  </option>
                  <option value="train_addition">
                    4. Special Train Addition
                  </option>
                  <option value="section_unavailable">
                    5. Track / Section Unavailable
                  </option>
                  <option value="signal_failure">
                    6. Signal Failure / S&T Outage
                  </option>
                  <option value="ohe_issue">
                    7. OHE / Traction Power Issue
                  </option>
                  <option value="asset_failure">
                    8. Asset Breakdown / Failure
                  </option>
                  <option value="duration_increase">
                    9. Maintenance Duration Extension
                  </option>
                  <option value="emergency_maintenance">
                    10. Emergency Maintenance Task
                  </option>
                  <option value="crew_unavailable">
                    11. Crew / Team Unavailable
                  </option>
                  <option value="resource_unavailable">
                    12. Resource / Machinery Unavailable
                  </option>
                  <option value="block_window_reduction">
                    13. Block Window Reduction
                  </option>
                  <option value="corridor_restriction">
                    14. Corridor Speed Restriction
                  </option>
                </select>
              </div>

              {/* Target Entity Type & Target ID */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label text-xs">Target Entity Type</label>
                  <select
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value)}
                    className="select-field text-xs py-1.5"
                  >
                    <option value="corridor">Corridor</option>
                    <option value="section">Section</option>
                    <option value="train">Train</option>
                    <option value="task">Maintenance Task</option>
                    <option value="asset">Asset</option>
                    <option value="crew">Crew / Team</option>
                    <option value="resource">Resource</option>
                  </select>
                </div>
                <div>
                  <label className="label text-xs">Target Entity ID</label>
                  <input
                    type="text"
                    list="entity-list"
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    placeholder="Enter or select ID…"
                    className="input-field text-xs py-1.5 font-mono"
                  />
                  <datalist id="entity-list">
                    {getEntityOptions().map((opt: any) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Times */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label text-xs">Start Time</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="input-field text-xs py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="label text-xs">End Time</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="input-field text-xs py-1.5 font-mono"
                  />
                </div>
              </div>

              {/* Impact Magnitude & Severity */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label text-xs">Impact / Delay (mins)</label>
                  <input
                    type="number"
                    value={impactMagnitude}
                    onChange={(e) => setImpactMagnitude(Number(e.target.value))}
                    className="input-field text-xs py-1.5 font-mono"
                    min={0}
                  />
                </div>
                <div>
                  <label className="label text-xs">Severity</label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                    className="select-field text-xs py-1.5"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="label text-xs">Disruption Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input-field text-xs py-1.5"
                />
              </div>
            </div>
          </div>

          {/* Action Button */}
          <button
            onClick={() => simMutation.mutate()}
            disabled={simMutation.isPending}
            className="btn-primary w-full flex items-center justify-center gap-2 py-2.5 mt-4"
          >
            {simMutation.isPending ? (
              <span className="flex items-center gap-2">
                <RotateCcw size={16} className="animate-spin" /> Solvers
                Running…
              </span>
            ) : (
              <>
                <Play size={16} /> Run What-If Simulation
              </>
            )}
          </button>
        </div>

        {/* Right Column: Simulation Results & Actions */}
        <div className="lg:col-span-2 space-y-6">
          {simulationResult ? (
            <div className="card space-y-6 animate-fade-in border-slate-700">
              {/* Results Header */}
              <div className="flex justify-between items-center pb-4 border-b border-slate-800 flex-wrap gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                    <Activity size={20} className="text-emerald-400" />
                    CP-SAT Simulation & Rescheduling Results
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Scenario:{" "}
                    <strong className="text-blue-400 font-mono">
                      {disturbanceType}
                    </strong>{" "}
                    on <strong className="text-slate-200">{targetId}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold font-mono border ${
                      simulationResult.status === "OPTIMAL"
                        ? "bg-emerald-900/40 text-emerald-400 border-emerald-700"
                        : simulationResult.status === "FEASIBLE"
                          ? "bg-blue-900/40 text-blue-400 border-blue-700"
                          : "bg-red-900/40 text-red-400 border-red-700"
                    }`}
                  >
                    CP-SAT: {simulationResult.status}
                  </span>
                </div>
              </div>

              {/* Module 8 & 9: Performance Metrics Table (Before | Disturbed | Mitigated) */}
              <div>
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                  Performance Comparison (Before | Disturbed | Mitigated)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                  {/* Feasibility Score */}
                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                    <div className="text-[10px] text-slate-500 font-medium">
                      FEASIBILITY SCORE
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Before: {feas.before || 95}%
                    </div>
                    <div className="text-xs text-red-400">
                      Disturbed: {feas.disturbed || 0}%
                    </div>
                    <div className="text-lg text-emerald-400 font-bold mt-1">
                      Mitigated: {feas.mitigated || 0}%
                    </div>
                  </div>

                  {/* Total Delay */}
                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                    <div className="text-[10px] text-slate-500 font-medium">
                      TOTAL DELAY
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Before: {delay.before || 0}m
                    </div>
                    <div className="text-xs text-red-400">
                      Disturbed: {delay.disturbed || 0}m
                    </div>
                    <div className="text-lg text-amber-400 font-bold mt-1">
                      Mitigated: {delay.mitigated || 0}m
                    </div>
                  </div>

                  {/* Active Conflicts */}
                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                    <div className="text-[10px] text-slate-500 font-medium">
                      ACTIVE CONFLICTS
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Before: {confs.before || 0}
                    </div>
                    <div className="text-xs text-red-400">
                      Disturbed: {confs.disturbed || 0}
                    </div>
                    <div className="text-lg text-blue-400 font-bold mt-1">
                      Mitigated: {confs.mitigated || 0}
                    </div>
                  </div>

                  {/* Affected Tasks */}
                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                    <div className="text-[10px] text-slate-500 font-medium">
                      AFFECTED TASKS
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Before: {affTasks.before || 0}
                    </div>
                    <div className="text-xs text-amber-400">
                      Disturbed: {affTasks.disturbed || 0}
                    </div>
                    <div className="text-lg text-slate-200 font-bold mt-1">
                      Mitigated: {affTasks.mitigated || 0}
                    </div>
                  </div>

                  {/* Rescheduled Tasks */}
                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                    <div className="text-[10px] text-slate-500 font-medium">
                      RESCHEDULED TASKS
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Before: 0</div>
                    <div className="text-xs text-slate-400">Disturbed: 0</div>
                    <div className="text-lg text-purple-400 font-bold mt-1">
                      Mitigated: {reschTasks.mitigated || 0}
                    </div>
                  </div>
                </div>
              </div>

              {/* Module 10: Actionable Mitigation Suggestions */}
              {simulationResult.mitigation_suggestions?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Zap size={14} className="text-amber-400" /> Solver
                    Mitigation Suggestions
                  </h4>
                  <div className="space-y-2">
                    {simulationResult.mitigation_suggestions.map(
                      (sug: any, idx: number) => (
                        <div
                          key={idx}
                          className="bg-blue-900/10 border border-blue-900/40 p-3 rounded-lg text-xs space-y-1"
                        >
                          <div className="flex justify-between items-center font-semibold text-blue-300">
                            <span>{sug.action}</span>
                            <span className="text-emerald-400 font-mono">
                              -{sug.expected_delay_reduction_min} mins delay
                            </span>
                          </div>
                          <p className="text-slate-300">{sug.reason}</p>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              )}

              {/* Gemini AI Situation Analysis & Executive Recovery Strategy Banner */}
              {simulationResult.ai_situation_analysis && (
                <div className="bg-gradient-to-r from-blue-950/60 to-purple-950/60 border border-blue-800/60 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-blue-300 flex items-center gap-2 uppercase tracking-wider">
                      <Sparkles
                        size={16}
                        className="text-amber-400 animate-pulse"
                      />
                      Gemini AI Situation Analysis & Executive Strategy
                    </h4>
                    <span className="text-[10px] font-mono bg-blue-900/60 text-blue-200 px-2.5 py-0.5 rounded-full border border-blue-700">
                      Model:{" "}
                      {simulationResult.model_used ||
                        "gemini-flash-lite-latest"}
                    </span>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed font-sans">
                    {simulationResult.ai_situation_analysis}
                  </p>

                  {/* Departmental Time Allocation Pills */}
                  {simulationResult.ai_departmental_time_allocation && (
                    <div className="pt-2 border-t border-slate-800/60">
                      <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                        Departmental Time Allocations:
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {Object.entries(
                          simulationResult.ai_departmental_time_allocation,
                        ).map(([dept, win]: [string, any]) => (
                          <div
                            key={dept}
                            className="bg-slate-900/80 border border-slate-700/80 px-2.5 py-1 rounded-md text-[11px]"
                          >
                            <span className="font-bold text-blue-400 uppercase">
                              {dept}:{" "}
                            </span>
                            <span className="text-slate-200 font-mono">
                              {String(win)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* AI Priority Recommendations */}
                  {simulationResult.ai_recommended_priorities?.length > 0 && (
                    <div className="pt-2">
                      <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                        Recommended Recovery Actions:
                      </div>
                      <ul className="list-disc list-inside text-xs text-slate-300 space-y-0.5">
                        {simulationResult.ai_recommended_priorities.map(
                          (item: string, i: number) => (
                            <li key={i}>{item}</li>
                          ),
                        )}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Module 7: Revised Block Plan Table with Exact Department Working Times */}
              <div>
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Actionable Revised Block Schedule ({revisedBlocks.length}{" "}
                  Blocks)
                </h4>
                <div className="overflow-x-auto border border-slate-800 rounded-lg max-h-80">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-slate-400 sticky top-0">
                      <tr>
                        <th className="p-2.5">Block / Dept</th>
                        <th className="p-2.5">Corridor / Section</th>
                        <th className="p-2.5">Original → Revised Window</th>
                        <th className="p-2.5">Exact Department Working Time</th>
                        <th className="p-2.5">Action</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5">Reason for Schedule Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {revisedBlocks.map((b: any, idx: number) => (
                        <tr
                          key={idx}
                          className="hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="p-2.5">
                            <div className="font-bold text-blue-400">
                              {b.block_code}
                            </div>
                            <div className="text-[10px] text-slate-400 font-sans">
                              {b.department || "Engineering"}
                            </div>
                          </td>
                          <td className="p-2.5 text-slate-300 font-sans">
                            <div className="font-semibold text-slate-200">
                              {b.corridor_id}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {b.section_id}
                            </div>
                          </td>
                          <td className="p-2.5 text-slate-300">
                            <div className="text-slate-500 line-through text-[11px]">
                              {b.original_start} - {b.original_end}
                            </div>
                            <div className="font-bold text-emerald-400">
                              {b.revised_start} - {b.revised_end}
                            </div>
                          </td>
                          <td className="p-2.5 text-blue-300 font-sans text-[11px]">
                            {b.exact_department_window ||
                              `${b.department || "Department"} window: ${b.revised_start} - ${b.revised_end}`}
                          </td>
                          <td className="p-2.5 font-sans">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                b.priority_action === "PRIORITIZE"
                                  ? "bg-purple-900/40 text-purple-300 border border-purple-800"
                                  : b.priority_action === "POSTPONE"
                                    ? "bg-amber-900/40 text-amber-300 border border-amber-800"
                                    : b.priority_action === "CANCEL"
                                      ? "bg-red-900/40 text-red-400 border border-red-800"
                                      : "bg-slate-800 text-slate-300"
                              }`}
                            >
                              {b.priority_action || "AS_PLANNED"}
                            </span>
                          </td>
                          <td className="p-2.5 font-sans">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                b.status === "AS_PLANNED"
                                  ? "bg-blue-900/40 text-blue-300 border border-blue-800"
                                  : b.status === "RESCHEDULED"
                                    ? "bg-amber-900/40 text-amber-300 border border-amber-800"
                                    : b.status === "CANCELLED"
                                      ? "bg-red-900/40 text-red-400 border border-red-800"
                                      : "bg-emerald-900/40 text-emerald-300 border border-emerald-800"
                              }`}
                            >
                              {b.status}
                            </span>
                          </td>
                          <td className="p-2.5 text-slate-300 font-sans text-[11px] max-w-xs leading-tight">
                            {b.reason_for_change}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Module 13: ACCEPT PLAN vs DISCARD PLAN Buttons */}
              <div className="pt-4 border-t border-slate-800 flex justify-between items-center">
                <button
                  onClick={() => discardMutation.mutate()}
                  disabled={discardMutation.isPending}
                  className="btn-danger text-xs flex items-center gap-2 py-2 px-4"
                >
                  <XCircle size={16} /> Discard Scenario
                </button>

                <button
                  onClick={() => acceptMutation.mutate()}
                  disabled={acceptMutation.isPending}
                  className="btn-success text-xs flex items-center gap-2 py-2 px-5"
                >
                  {acceptMutation.isPending ? (
                    <span className="flex items-center gap-2">
                      <RotateCcw size={16} className="animate-spin" />{" "}
                      Committing…
                    </span>
                  ) : (
                    <>
                      <CheckCircle2 size={16} /> Accept & Commit Revised
                      Schedule to Database
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="card h-full min-h-[400px] flex flex-col items-center justify-center text-slate-500 border-dashed border-2 border-slate-800 bg-slate-900/30 text-center p-8">
              <Beaker size={48} className="mb-4 opacity-30 text-blue-400" />
              <h3 className="text-base font-semibold text-slate-300 mb-1">
                No What-If Simulation Running
              </h3>
              <p className="text-xs text-slate-500 max-w-md mb-4">
                Select a disturbance type, enter target entity parameters or a
                natural-language query, and click{" "}
                <strong className="text-blue-400">
                  Run What-If Simulation
                </strong>{" "}
                to run CP-SAT rescheduling.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
