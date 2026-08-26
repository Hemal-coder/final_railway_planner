import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Shield, Users, UserPlus, Lock } from 'lucide-react';

export default function AdminRoles() {
  const { user } = useAuth();

  if (user?.role !== 'administrator') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4">
        <div className="w-20 h-20 bg-red-900/20 text-red-500 rounded-full flex items-center justify-center mb-4">
          <Lock size={40} />
        </div>
        <h2 className="text-2xl font-bold text-slate-200">Access Denied</h2>
        <p className="text-slate-400 max-w-md">You do not have the required administrator privileges to view this page. Your current role is <span className="text-blue-400 uppercase">{user?.role}</span>.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Role Management</h1>
          <p className="page-subtitle">Configure system access and department permissions</p>
        </div>
        <button className="btn-primary flex items-center gap-2"><UserPlus size={16} /> New User</button>
      </div>

      <div className="card p-0">
        <div className="p-4 border-b border-slate-800 flex gap-2 items-center text-slate-300 font-medium">
          <Users size={18} className="text-blue-400" /> System Users
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-900 text-slate-400 text-xs">
            <tr>
              <th className="p-4 font-medium">Username</th>
              <th className="p-4 font-medium">Email</th>
              <th className="p-4 font-medium">Role</th>
              <th className="p-4 font-medium">Department</th>
              <th className="p-4 font-medium">Status</th>
              <th className="p-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            <tr className="hover:bg-slate-800/30">
              <td className="p-4 text-slate-200 font-medium">admin</td>
              <td className="p-4 text-slate-400">admin@railway.gov.in</td>
              <td className="p-4"><span className="badge-critical">administrator</span></td>
              <td className="p-4 text-slate-400">All</td>
              <td className="p-4"><span className="flex items-center gap-1 text-emerald-400 text-xs"><div className="w-1.5 h-1.5 bg-emerald-400 rounded-full"/> Active</span></td>
              <td className="p-4 text-right"><button className="text-blue-400 hover:text-blue-300">Edit</button></td>
            </tr>
            <tr className="hover:bg-slate-800/30">
              <td className="p-4 text-slate-200 font-medium">planner_main</td>
              <td className="p-4 text-slate-400">planner@railway.gov.in</td>
              <td className="p-4"><span className="badge-high">planner</span></td>
              <td className="p-4 text-slate-400">Operations</td>
              <td className="p-4"><span className="flex items-center gap-1 text-emerald-400 text-xs"><div className="w-1.5 h-1.5 bg-emerald-400 rounded-full"/> Active</span></td>
              <td className="p-4 text-right"><button className="text-blue-400 hover:text-blue-300">Edit</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3 className="font-semibold text-slate-200 mb-4 flex items-center gap-2"><Shield size={18} className="text-purple-400"/> Role Permissions Matrix</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border border-slate-800 rounded">
            <thead className="bg-slate-900 text-slate-400 text-xs">
              <tr>
                <th className="p-3">Permission</th>
                <th className="p-3 text-center">Administrator</th>
                <th className="p-3 text-center">Planner</th>
                <th className="p-3 text-center">Viewer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {[
                'View Dashboards', 'Upload Data', 'Generate Plans', 'Approve Plans', 'Run Simulations', 'Manage Users'
              ].map((perm, i) => (
                <tr key={perm}>
                  <td className="p-3 text-slate-300">{perm}</td>
                  <td className="p-3 text-center text-emerald-500">✓</td>
                  <td className="p-3 text-center text-emerald-500">{i < 5 ? '✓' : '-'}</td>
                  <td className="p-3 text-center text-emerald-500">{i === 0 ? '✓' : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
