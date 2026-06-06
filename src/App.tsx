import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import MainLayout from './layouts/MainLayout';
import Landing from './pages/Landing';
import CitizenDashboard from './pages/CitizenDashboard';
import AdminDashboard from './pages/AdminDashboard';
import ReportComplaint from './pages/ReportComplaint';
import MapView from './pages/MapView';
import AQIMonitor from './pages/AQIMonitor';
import Leaderboard from './pages/Leaderboard';

function App() {
  return (
    <AppProvider>
      <Router>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<Landing />} />
            <Route path="/dashboard" element={<CitizenDashboard />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/report" element={<ReportComplaint />} />
            <Route path="/map" element={<MapView />} />
            <Route path="/aqi" element={<AQIMonitor />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
          </Route>
        </Routes>
      </Router>
    </AppProvider>
  );
}

export default App;
