import '@fontsource/ma-shan-zheng/index.css';
import '@fontsource-variable/noto-serif-sc/index.css';
import './styles.css';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AtmosphereProvider } from './Atmosphere';
import { Layout, NotFound } from './Layout';
import { Home } from './pages/Home';
import { WorkPage } from './pages/WorkPage';

const Docs = lazy(() => import('./pages/Docs'));
const Studio = lazy(() => import('./pages/Studio'));

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/works/:slug', element: <WorkPage /> },
      { path: '/docs', element: <Suspense><Docs /></Suspense> },
      { path: '/studio', element: <Suspense><Studio /></Suspense> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AtmosphereProvider>
      <RouterProvider router={router} />
    </AtmosphereProvider>
  </StrictMode>,
);
