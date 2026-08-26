const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, 'src');

const dirs = [
  'api', 'contexts', 'hooks', 'types', 'components/layout', 'components/charts',
  'components/common', 'components/maintenance', 'components/planning',
  'components/import', 'pages'
];

dirs.forEach(d => fs.mkdirSync(path.join(root, d), { recursive: true }));

const files = {
  'api/auth.ts': `import client from './client';\nexport const login = (data: any) => client.post('/auth/login', data);\n`,
  'api/maintenance.ts': `import client from './client';\nexport const getTasks = () => client.get('/maintenance/tasks');\n`,
  'api/planning.ts': `import client from './client';\nexport const generatePlan = (data: any) => client.post('/planning/generate', data);\n`,
  'api/analytics.ts': `import client from './client';\nexport const getDashboardMetrics = () => client.get('/analytics/dashboard');\nexport const getBeforeAfterMetrics = (id: string) => client.get(\`/analytics/before-after/\${id}\`);\n`,
  'api/blocks.ts': `import client from './client';\nexport const getBlocks = () => client.get('/blocks');\n`,
  'api/import.ts': `import client from './client';\nexport const getIntegrationStatus = () => client.get('/import/status');\n`,
  'api/scenarios.ts': `import client from './client';\nexport const runWhatIf = (data: any) => client.post('/scenarios/what-if', data);\n`,
  'contexts/AuthContext.tsx': `
import React, { createContext, useContext, useState, useEffect } from 'react';
export const AuthContext = createContext<any>(null);
export const AuthProvider = ({ children }: any) => {
  const [user, setUser] = useState(null);
  return <AuthContext.Provider value={{ user, setUser }}>{children}</AuthContext.Provider>;
};
export const useAuth = () => useContext(AuthContext);
`,
  'App.tsx': `
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/layout/Layout';
import Dashboard from './pages/Dashboard';
import LoginPage from './pages/LoginPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" />} />
          <Route path="dashboard" element={<Dashboard />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
export default App;
`,
  'components/layout/Layout.tsx': `
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
export default function Layout() {
  return (
    <div className="flex h-screen w-full bg-slate-950">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header />
        <main className="flex-1 overflow-auto p-4"><Outlet /></main>
      </div>
    </div>
  );
}
`,
  'components/layout/Sidebar.tsx': `
import { Link } from 'react-router-dom';
export default function Sidebar() {
  return (
    <div className="w-64 bg-slate-900 border-r border-slate-800 text-slate-300 flex flex-col p-4">
      <div className="text-xl font-bold text-white mb-8">RailBlock AI</div>
      <Link to="/dashboard" className="sidebar-item">Dashboard</Link>
    </div>
  );
}
`,
  'components/layout/Header.tsx': `
export default function Header() {
  return <header className="h-16 border-b border-slate-800 flex items-center px-6 text-slate-100 bg-slate-900">RailBlock AI</header>;
}
`,
  'pages/Dashboard.tsx': `
export default function Dashboard() {
  return <div className="text-white"><h1>Dashboard</h1><p>Welcome to RailBlock AI</p></div>;
}
`,
  'pages/LoginPage.tsx': `
export default function LoginPage() {
  return <div>Login</div>;
}
`
};

Object.keys(files).forEach(f => {
  fs.writeFileSync(path.join(root, f), files[f]);
});
console.log('Files generated!');
