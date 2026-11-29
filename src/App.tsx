import { Component, lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import AuthPortal from './pages/AuthPortal';
import { pruneLegacyHeavyCache } from './utils/storage';

// Keep the sign-in route lean; app shells, Leaflet, charts, and operations views load on demand.
// Each importer is shared by React.lazy and the idle prefetcher so the module cache warms exactly once.
const routeImporters = {
  layout: () => import('./layouts/MainLayout'),
  landing: () => import('./pages/Landing'),
  citizenDashboard: () => import('./pages/CitizenDashboard'),
  adminDashboard: () => import('./pages/AdminDashboard'),
  reportComplaint: () => import('./pages/ReportComplaint'),
  mapView: () => import('./pages/MapView'),
  workerPortal: () => import('./pages/WorkerPortal'),
};

/** Lazy load with one automatic retry — recovers from transient chunk-load failures. */
function lazyWithRetry<P>(factory: () => Promise<{ default: ComponentType<P> }>) {
  return lazy(() => factory().catch(() => new Promise<void>(resolve => window.setTimeout(resolve, 400)).then(factory)));
}

const MainLayout = lazyWithRetry(routeImporters.layout);
const Landing = lazyWithRetry(routeImporters.landing);
const CitizenDashboard = lazyWithRetry(routeImporters.citizenDashboard);
const AdminDashboard = lazyWithRetry(routeImporters.adminDashboard);
const ReportComplaint = lazyWithRetry(routeImporters.reportComplaint);
const MapView = lazyWithRetry(routeImporters.mapView);
const WorkerPortal = lazyWithRetry(routeImporters.workerPortal);

function RouteLoading() { return <div className="route-loading" role="status" aria-live="polite">Loading CivicSense…</div>; }
function RouteFallback() {
  return <div className="route-skeleton" role="status" aria-live="polite"><span className="route-skeleton-pulse" />Loading view…</div>;
}

/** Catches lazy-chunk and render errors: one silent auto-retry, then a clean recoverable fallback. */
class RouteErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { error: Error | null; retried: boolean }> {
  state = { error: null as Error | null, retried: false };

  static getDerivedStateFromError(error: Error) { return { error }; }

  componentDidUpdate(previous: { resetKey: string }) {
    if (previous.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null, retried: false });
  }

  componentDidCatch(error: Error, errorInfo: { componentStack?: string | null }) {
    console.error('CivicSense route view failed:', error.message, error, errorInfo.componentStack);
    if (!this.state.retried) {
      this.setState({ retried: true });
      window.setTimeout(() => this.setState({ error: null }), 500);
    }
  }

  render() {
    if (this.state.error && this.state.retried) {
      return (
        <div className="route-error" role="alert">
          <h2>This screen hit a snag</h2>
          <p>The view failed to load. Your data is safe — try again or reload the page.</p>
          <div>
            <button type="button" onClick={() => this.setState({ error: null, retried: false })}>Try again</button>
            <button type="button" onClick={() => window.location.reload()}>Reload page</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function LocatedErrorBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  return <RouteErrorBoundary resetKey={location.pathname}>{children}</RouteErrorBoundary>;
}

/** Warm every route chunk in the background after first paint — never blocks navigation or rendering. */
function useIdleRoutePrefetch() {
  useEffect(() => {
    pruneLegacyHeavyCache();
    let cancelled = false;
    const warm = async () => {
      for (const load of Object.values(routeImporters)) {
        if (cancelled) return;
        await load().catch(() => undefined);
        await new Promise(resolve => window.setTimeout(resolve, 120));
      }
    };
    const idle = typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(() => void warm(), { timeout: 2500 })
      : window.setTimeout(() => void warm(), 800);
    return () => {
      cancelled = true;
      if (typeof window.cancelIdleCallback === 'function' && typeof idle === 'number') window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, []);
}

function PrefetchScheduler() {
  useIdleRoutePrefetch();
  return null;
}

const suspended = (node: ReactNode) => <Suspense fallback={<RouteFallback />}>{node}</Suspense>;

function App() {
  return (
    <AppProvider>
      <Router>
        <PrefetchScheduler />
        <LocatedErrorBoundary>
          <Routes>
            <Route path="/" element={<AuthPortal />} />
            <Route element={<Suspense fallback={<RouteLoading />}><MainLayout /></Suspense>}>
              <Route path="/welcome" element={suspended(<Landing />)} />
              <Route path="/dashboard" element={suspended(<ReportComplaint />)} />
              <Route path="/overview" element={suspended(<CitizenDashboard />)} />
              <Route path="/admin" element={suspended(<AdminDashboard tab="overview" />)} />
              <Route path="/admin/reports" element={suspended(<AdminDashboard tab="reports" />)} />
              <Route path="/admin/workers" element={suspended(<AdminDashboard tab="workers" />)} />
              <Route path="/admin/verification" element={suspended(<AdminDashboard tab="verification" />)} />
              <Route path="/worker" element={suspended(<WorkerPortal />)} />
              <Route path="/report" element={suspended(<ReportComplaint />)} />
              <Route path="/map" element={suspended(<MapView />)} />
            </Route>
          </Routes>
        </LocatedErrorBoundary>
      </Router>
    </AppProvider>
  );
}

export default App;