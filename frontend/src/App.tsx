import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext';
import Layout from './components/layout/Layout';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import DataIntegration from './pages/DataIntegration';
import DataValidation from './pages/DataValidation';
import MaintenanceTasks from './pages/MaintenanceTasks';
import BlockPlanner from './pages/BlockPlanner';
import GeneratedPlan from './pages/GeneratedPlan';
import GanttPage from './pages/GanttPage';
import WeeklyCalendar from './pages/WeeklyCalendar';
import MonthlyCalendar from './pages/MonthlyCalendar';
import ConflictAnalysis from './pages/ConflictAnalysis';
import WhatIfSimulator from './pages/WhatIfSimulator';
import BeforeAfterMetrics from './pages/BeforeAfterMetrics';
import AuditLog from './pages/AuditLog';
import AdminRoles from './pages/AdminRoles';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30000, retry: 1 } },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Toaster position="top-right" toastOptions={{
            style: { background: '#1e293b', color: '#f1f5f9', border: '1px solid #334155' },
          }} />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<Layout />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="data-integration" element={<DataIntegration />} />
              <Route path="data-validation" element={<DataValidation />} />
              <Route path="maintenance" element={<MaintenanceTasks />} />
              <Route path="block-planner" element={<BlockPlanner />} />
              <Route path="plan/:runId" element={<GeneratedPlan />} />
              <Route path="plan" element={<GeneratedPlan />} />
              <Route path="gantt" element={<GanttPage />} />
              <Route path="weekly" element={<WeeklyCalendar />} />
              <Route path="monthly" element={<MonthlyCalendar />} />
              <Route path="conflicts" element={<ConflictAnalysis />} />
              <Route path="what-if" element={<WhatIfSimulator />} />
              <Route path="metrics" element={<BeforeAfterMetrics />} />
              <Route path="audit" element={<AuditLog />} />
              <Route path="admin" element={<AdminRoles />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
