import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Database, ClipboardList, Calendar, BarChart3,
  Wrench, GitBranch, GanttChart, CalendarDays, CalendarRange,
  AlertTriangle, FlaskConical, TrendingUp, ScrollText, Settings,
  Train, LogOut, User, Shield
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import clsx from 'clsx';

interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  requiredRole?: string[];
}

const navSections = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    ] as NavItem[],
  },
  {
    title: 'Data',
    items: [
      { label: 'Data Integration', path: '/data-integration', icon: Database },
      { label: 'Data Validation', path: '/data-validation', icon: ClipboardList },
      { label: 'Maintenance Tasks', path: '/maintenance', icon: Wrench },
    ] as NavItem[],
  },
  {
    title: 'Planning',
    items: [
      { label: 'Block Planner', path: '/block-planner', icon: GitBranch },
      { label: 'Generated Plan', path: '/plan', icon: BarChart3 },
      { label: 'Gantt Chart', path: '/gantt', icon: GanttChart },
    ] as NavItem[],
  },
  {
    title: 'Calendar',
    items: [
      { label: 'Weekly View', path: '/weekly', icon: CalendarDays },
      { label: 'Monthly View', path: '/monthly', icon: CalendarRange },
    ] as NavItem[],
  },
  {
    title: 'Analysis',
    items: [
      { label: 'Conflict Analysis', path: '/conflicts', icon: AlertTriangle },
      { label: 'What-if Simulator', path: '/what-if', icon: FlaskConical },
      { label: 'Before/After Metrics', path: '/metrics', icon: TrendingUp },
    ] as NavItem[],
  },
  {
    title: 'Admin',
    items: [
      { label: 'Audit Log', path: '/audit', icon: ScrollText },
      { label: 'Roles & Users', path: '/admin', icon: Settings, requiredRole: ['administrator'] },
    ] as NavItem[],
  },
];

export default function Sidebar() {
  const { user, logout, hasRole } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getRoleBadge = (role: string) => {
    const map: Record<string, string> = {
      administrator: 'Admin',
      control_officer: 'Control',
      engineering_planner: 'Eng',
      st_planner: 'S&T',
      traction_planner: 'Traction',
      maintenance_supervisor: 'Supervisor',
      viewer: 'Viewer',
    };
    return map[role] || role;
  };

  return (
    <aside className="w-64 min-h-screen bg-slate-950 border-r border-slate-800 flex flex-col fixed left-0 top-0 bottom-0 z-40">
      <div className="flex items-center gap-3 px-4 py-5 border-b border-slate-800">
        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-blue-500/20">
          <Train size={18} className="text-white" />
        </div>
        <div>
          <div className="text-sm font-bold text-slate-100 leading-tight">RailBlock AI</div>
          <div className="text-[10px] text-slate-500 font-medium">Block Planning System</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {navSections.map((section) => (
          <div key={section.title}>
            <div className="sidebar-section">{section.title}</div>
            {section.items
              .filter(item => !item.requiredRole || hasRole(...item.requiredRole))
              .map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    clsx(isActive ? 'sidebar-item-active' : 'sidebar-item')
                  }
                >
                  <item.icon size={16} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
          </div>
        ))}
      </nav>

      {user && (
        <div className="border-t border-slate-800 p-3">
          <div className="flex items-center gap-3 px-2 py-2 rounded-lg">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center flex-shrink-0">
              <User size={14} className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-slate-200 truncate">{user.full_name || user.username}</div>
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Shield size={10} />
                {getRoleBadge(user.role)}
              </div>
            </div>
            <button onClick={handleLogout} className="text-slate-500 hover:text-red-400 transition-colors p-1 rounded" title="Logout">
              <LogOut size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="px-4 py-2 border-t border-slate-800">
        <div className="text-[10px] text-slate-600 text-center">SIH Prototype v1.0 — Not for operational use</div>
      </div>
    </aside>
  );
}
