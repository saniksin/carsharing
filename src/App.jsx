import { Routes, Route, Navigate } from 'react-router-dom';
import MapScreen from './screens/MapScreen.jsx';
import CarCardScreen from './screens/CarCardScreen.jsx';
import ActiveTripScreen from './screens/ActiveTripScreen.jsx';
import ReservationScreen from './screens/ReservationScreen.jsx';
import TripsHistoryScreen from './screens/TripsHistoryScreen.jsx';
import ProfileScreen from './screens/ProfileScreen.jsx';
import PaymentScreen from './screens/PaymentScreen.jsx';
import AdminDashboardScreen from './screens/AdminDashboardScreen.jsx';
import AdminCarsScreen from './screens/AdminCarsScreen.jsx';
import AdminTariffsScreen from './screens/AdminTariffsScreen.jsx';
import AdminClientsScreen from './screens/AdminClientsScreen.jsx';
import AdminReportsScreen from './screens/AdminReportsScreen.jsx';

export default function App() {
  return (
    <div className="phone">
      <Routes>
        <Route path="/" element={<Navigate to="/map" replace />} />
        {/* 5.1 Мобільний застосунок клієнта */}
        <Route path="/map" element={<MapScreen />} />
        <Route path="/car/:id" element={<CarCardScreen />} />
        <Route path="/reservation/active" element={<ReservationScreen />} />
        <Route path="/trip/active" element={<ActiveTripScreen />} />
        <Route path="/trips" element={<TripsHistoryScreen />} />
        <Route path="/profile" element={<ProfileScreen />} />
        <Route path="/payment" element={<PaymentScreen />} />
        {/* 5.2 Адмін-консоль оператора */}
        <Route path="/admin/dashboard" element={<AdminDashboardScreen />} />
        <Route path="/admin/cars" element={<AdminCarsScreen />} />
        <Route path="/admin/tariffs" element={<AdminTariffsScreen />} />
        <Route path="/admin/clients" element={<AdminClientsScreen />} />
        <Route path="/admin/reports" element={<AdminReportsScreen />} />
      </Routes>
    </div>
  );
}
