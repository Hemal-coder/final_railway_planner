import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { importApi } from '../api/import';
import {
  Database, UploadCloud, CheckCircle2, XCircle, AlertCircle,
  RefreshCw, X, Loader2, ArrowRight, FileText
} from 'lucide-react';
import toast from 'react-hot-toast';

const SOURCES = [
  { id: 'TMS',           key: 'TMS',       name: 'TMS',                  desc: 'Track Management System — Engineering tasks',   req: 'Required' },
  { id: 'SMMS',          key: 'SMMS',      name: 'SMMS',                 desc: 'Signalling Maintenance Management System',       req: 'Required' },
  { id: 'TDMS',          key: 'TDMS',      name: 'TDMS',                 desc: 'Traction Distribution Management System',        req: 'Required' },
  { id: 'COA-Timetable', key: 'COA_Trains',name: 'COA (Train Timetable)',desc: 'Control Office Application — Timetable',         req: 'Required' },
  { id: 'COA-Blocks',    key: 'COA_Blocks',name: 'COA (Block Windows)',  desc: 'Pre-approved maintenance block windows',         req: 'Optional' },
  { id: 'BDMS',          key: 'BDMS',      name: 'BDMS',                 desc: 'Bridge/Block Demand Management System',          req: 'Optional' },
];

export default function DataIntegration() {
  const qc = useQueryClient();
  const [uploadSource, setUploadSource] = useState<string | null>(null);

  const { data: status, isLoading, refetch } = useQuery({
    queryKey: ['import-status'],
    queryFn: importApi.getStatus,
    refetchInterval: 15000,  // auto-refresh every 15s
  });

  const connected = status ? Object.values(status).filter((s: any) => s.connected).length : 0;
  const readiness = (connected / SOURCES.length) * 100;

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Data Integration</h1>
          <p className="page-subtitle">Connect railway department systems by uploading CSV/XLSX data files</p>
        </div>
        <button onClick={() => refetch()} className="btn-secondary flex items-center gap-2" disabled={isLoading}>
          <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} /> Refresh Status
        </button>
      </div>

      {/* Overall readiness bar */}
      <div className="card">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-sm font-semibold text-slate-300">Overall Data Readiness</h3>
          <span className="text-xs text-slate-400">{connected}/{SOURCES.length} sources connected</span>
        </div>
        <div className="w-full bg-slate-800 rounded-full h-2.5 mb-2">
          <div
            className={`h-2.5 rounded-full transition-all duration-500 ${readiness >= 67 ? 'bg-emerald-500' : readiness >= 33 ? 'bg-amber-500' : 'bg-red-500'}`}
            style={{ width: `${readiness}%` }}
          />
        </div>
        <p className="text-xs text-slate-500">
          {readiness.toFixed(0)}% ready — {readiness >= 67 ? 'sufficient to run planning' : readiness >= 33 ? 'partial data — plan may be limited' : 'insufficient — upload required data sources'}
        </p>
      </div>

      {/* Source cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {SOURCES.map(source => {
          const sStatus = status?.[source.key] || { connected: false, record_count: 0, status: 'not_connected' };
          return (
            <div key={source.id} className={`card flex flex-col justify-between border ${sStatus.connected ? 'border-emerald-900/50' : 'border-slate-700'}`}>
              <div>
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-2">
                    <Database size={18} className={sStatus.connected ? 'text-emerald-400' : 'text-slate-400'} />
                    <h3 className="font-semibold text-slate-200">{source.name}</h3>
                  </div>
                  <span className={`badge-${source.req === 'Required' ? 'critical' : 'low'}`}>{source.req}</span>
                </div>
                <p className="text-xs text-slate-400 mb-4">{source.desc}</p>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status</span>
                    {sStatus.connected ? (
                      <span className="flex items-center gap-1 text-emerald-400 text-xs"><CheckCircle2 size={14} /> Connected</span>
                    ) : (
                      <span className="flex items-center gap-1 text-red-400 text-xs"><XCircle size={14} /> Not Connected</span>
                    )}
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Records in DB</span>
                    <span className={`font-mono text-sm ${sStatus.record_count > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {sStatus.record_count.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setUploadSource(source.id)}
                className="btn-secondary w-full mt-4 flex items-center justify-center gap-2"
              >
                <UploadCloud size={16} /> Upload {source.name} Data
              </button>
            </div>
          );
        })}
      </div>

      {/* Upload modal */}
      {uploadSource && (
        <ImportStepper
          sourceId={uploadSource}
          sourceName={SOURCES.find(s => s.id === uploadSource)?.name || uploadSource}
          onClose={() => {
            setUploadSource(null);
            qc.invalidateQueries({ queryKey: ['import-status'] });
          }}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ImportStepper — real multipart upload → validate → confirm flow
// ─────────────────────────────────────────────────────────────────────────────
interface ImportStepperProps {
  sourceId: string;
  sourceName: string;
  onClose: () => void;
}

function ImportStepper({ sourceId, sourceName, onClose }: ImportStepperProps) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [uploadResult, setUploadResult] = useState<any>(null);
  const [validateResult, setValidateResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // ── Step 1 → 2: Upload and parse file (immediately persists to DB)
  const uploadMutation = useMutation({
    mutationFn: () => importApi.uploadFile(file!, sourceId),
    onSuccess: (data) => {
      setUploadResult(data);
      setStep(2);
      setError(null);
    },
    onError: (err: any) => {
      setError(err?.response?.data?.detail || 'Upload failed. Check file format.');
    },
  });

  // ── Step 2 → 3: Validate mapping
  const validateMutation = useMutation({
    mutationFn: () =>
      importApi.validate({
        file_id: uploadResult.file_id,
        source_system: sourceId,
        field_mapping: uploadResult.suggested_mapping || {},
      }),
    onSuccess: (data) => {
      setValidateResult(data);
      setStep(3);
      setError(null);
    },
    onError: (err: any) => {
      setError(err?.response?.data?.detail || 'Validation failed.');
    },
  });

  // ── Step 3 → 4: Confirm (records already in DB from upload step)
  const handleConfirm = () => {
    toast.success(`✓ ${uploadResult?.imported_count ?? uploadResult?.total_rows} records imported from ${sourceName}`);
    onClose();
  };

  const STEPS = ['Upload File', 'Review Mapping', 'Validate', 'Confirm Import'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex justify-between items-center p-4 border-b border-slate-800">
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <FileText size={18} className="text-blue-400" />
            Import Data: {sourceName}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 p-1"><X size={20} /></button>
        </div>

        {/* Step indicator */}
        <div className="p-6 pb-0">
          <div className="flex items-center justify-between mb-8 relative">
            <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-0.5 bg-slate-800 -z-10" />
            {STEPS.map((label, i) => (
              <div key={label} className="flex flex-col items-center gap-1">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold border-2 ${
                  step > i + 1 ? 'bg-emerald-600 border-emerald-600 text-white'
                  : step === i + 1 ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-slate-900 border-slate-700 text-slate-500'
                }`}>
                  {step > i + 1 ? <CheckCircle2 size={14} /> : i + 1}
                </div>
                <span className="text-[10px] text-slate-500 hidden sm:block">{label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6">
          {/* ── Step 1: Upload file ── */}
          {step === 1 && (
            <div className="space-y-4">
              <h3 className="text-slate-200 font-medium">Step 1: Select & Upload File</h3>
              <div className="border-2 border-dashed border-slate-700 rounded-lg p-8 text-center hover:bg-slate-800/30 transition-colors">
                <input
                  type="file" id="file-upload" className="hidden"
                  accept=".csv,.xlsx,.xls"
                  onChange={e => { setFile(e.target.files?.[0] || null); setError(null); }}
                />
                <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center gap-2">
                  <UploadCloud size={36} className="text-slate-400" />
                  <span className="text-blue-400 font-medium">Click to select file</span>
                  <span className="text-xs text-slate-500">CSV or XLSX — Max 20 MB</span>
                  {file && (
                    <div className="mt-3 flex items-center gap-2 bg-blue-900/20 border border-blue-800/50 px-3 py-2 rounded-lg">
                      <FileText size={14} className="text-blue-400" />
                      <span className="text-sm text-emerald-400 font-mono">{file.name}</span>
                      <span className="text-xs text-slate-500">({(file.size / 1024).toFixed(1)} KB)</span>
                    </div>
                  )}
                </label>
              </div>
              {error && <p className="text-sm text-red-400 bg-red-900/20 p-3 rounded border border-red-800">{error}</p>}
              <div className="flex justify-end">
                <button
                  className="btn-primary flex items-center gap-2"
                  onClick={() => uploadMutation.mutate()}
                  disabled={!file || uploadMutation.isPending}
                >
                  {uploadMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
                  {uploadMutation.isPending ? 'Uploading & Importing…' : 'Upload & Import'}
                </button>
              </div>
            </div>
          )}

          {/* ── Step 2: Field mapping review ── */}
          {step === 2 && uploadResult && (
            <div className="space-y-4">
              <div className="flex items-start justify-between">
                <h3 className="text-slate-200 font-medium">Step 2: Review Field Mapping</h3>
                <div className="flex items-center gap-2 bg-emerald-900/20 border border-emerald-800/50 px-3 py-1.5 rounded-lg">
                  <CheckCircle2 size={14} className="text-emerald-400" />
                  <span className="text-sm text-emerald-400 font-semibold">{uploadResult.imported_count ?? uploadResult.total_rows} records imported</span>
                </div>
              </div>

              <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 space-y-2 max-h-48 overflow-y-auto">
                <p className="text-xs text-slate-400 mb-3">
                  Detected {uploadResult.columns?.length || 0} columns. Auto-mapped fields:
                </p>
                {Object.entries(uploadResult.suggested_mapping || {}).slice(0, 12).map(([src, tgt]) => (
                  <div key={src} className="flex justify-between text-xs py-1 border-b border-slate-800/50 last:border-0">
                    <span className="font-mono text-slate-400">{src}</span>
                    <ArrowRight size={12} className="text-slate-600 mx-2 shrink-0" />
                    <span className="font-mono text-blue-400">{tgt as string}</span>
                  </div>
                ))}
              </div>

              <div className="text-xs text-slate-500 bg-blue-900/10 border border-blue-900/30 rounded p-3">
                ✓ Records have already been saved to the database. Continue to validate data quality.
              </div>
              {error && <p className="text-sm text-red-400 bg-red-900/20 p-3 rounded border border-red-800">{error}</p>}
              <div className="flex justify-between">
                <button className="btn-secondary" onClick={() => setStep(1)}>Back</button>
                <button
                  className="btn-primary flex items-center gap-2"
                  onClick={() => validateMutation.mutate()}
                  disabled={validateMutation.isPending}
                >
                  {validateMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
                  {validateMutation.isPending ? 'Validating…' : 'Next'}
                </button>
              </div>
            </div>
          )}

          {/* ── Step 3: Validation results ── */}
          {step === 3 && validateResult && (
            <div className="space-y-4">
              <h3 className="text-slate-200 font-medium">Step 3: Validation Results</h3>
              <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 grid grid-cols-3 gap-4 text-sm">
                <div className="text-center p-3 bg-emerald-900/20 rounded">
                  <div className="text-2xl text-emerald-400 font-bold">{validateResult.valid_count}</div>
                  <div className="text-xs text-slate-400 mt-1">Valid Rows</div>
                </div>
                <div className="text-center p-3 bg-amber-900/20 rounded">
                  <div className="text-2xl text-amber-400 font-bold">{validateResult.warnings?.length || 0}</div>
                  <div className="text-xs text-slate-400 mt-1">Warnings</div>
                </div>
                <div className="text-center p-3 bg-red-900/20 rounded">
                  <div className="text-2xl text-red-400 font-bold">{validateResult.invalid_count}</div>
                  <div className="text-xs text-slate-400 mt-1">Invalid Rows</div>
                </div>
              </div>
              {validateResult.warnings?.length > 0 && (
                <div className="bg-amber-900/10 border border-amber-900/30 rounded p-3">
                  <p className="text-xs font-semibold text-amber-400 mb-1 flex items-center gap-1"><AlertCircle size={12}/> Warnings</p>
                  <ul className="text-xs text-slate-400 space-y-0.5 list-disc list-inside">
                    {validateResult.warnings.slice(0, 5).map((w: string, i: number) => <li key={i}>{w}</li>)}
                  </ul>
                </div>
              )}
              <div className="flex justify-between">
                <button className="btn-secondary" onClick={() => setStep(2)}>Back</button>
                <button className="btn-primary flex items-center gap-2" onClick={() => setStep(4)}>
                  <ArrowRight size={16} /> Proceed to Confirm
                </button>
              </div>
            </div>
          )}

          {/* ── Step 4: Confirm ── */}
          {step === 4 && (
            <div className="space-y-4 text-center py-6">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto">
                <CheckCircle2 size={36} className="text-emerald-400" />
              </div>
              <h3 className="text-slate-200 text-lg font-semibold">Import Complete</h3>
              <p className="text-slate-400 text-sm">
                <span className="text-emerald-400 font-bold">{uploadResult?.imported_count ?? uploadResult?.total_rows}</span> records from{' '}
                <span className="font-semibold">{sourceName}</span> have been saved to the database.
              </p>
              <p className="text-xs text-slate-500">
                The data readiness status has been updated. You can now run the block planner.
              </p>
              <div className="flex justify-center gap-4 mt-4">
                <button className="btn-secondary" onClick={() => setStep(1)}>Import Another File</button>
                <button className="btn-primary" onClick={handleConfirm}>Done</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
