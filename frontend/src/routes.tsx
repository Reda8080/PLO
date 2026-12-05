import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { BenchmarksPage } from './pages/BenchmarksPage';
import { ComparePage } from './pages/ComparePage';
import { DashboardPage } from './pages/DashboardPage';
import { DatasetsPage } from './pages/DatasetsPage';
import { HistoryPage } from './pages/HistoryPage';
import { NetworkPage, NetworksPage } from './pages/NetworkPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OptimizePage } from './pages/OptimizePage';
import { RunDetailPage } from './pages/RunDetailPage';
import { WorkspacePage } from './pages/WorkspacePage';

export const routes = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'datasets', element: <DatasetsPage /> },
      { path: 'datasets/:id', element: <DatasetsPage /> },
      { path: 'networks', element: <NetworksPage /> },
      { path: 'networks/:id', element: <NetworkPage /> },
      { path: 'railway', element: <WorkspacePage mode="railway" /> },
      { path: 'urban', element: <WorkspacePage mode="urban" /> },
      { path: 'optimize', element: <OptimizePage /> },
      { path: 'runs/:id', element: <RunDetailPage /> },
      { path: 'compare', element: <ComparePage /> },
      { path: 'benchmarks', element: <BenchmarksPage /> },
      { path: 'history', element: <HistoryPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
