// HTTP-клієнт до FastAPI (RESTful). Vite proxy у dev / nginx у проді.

const BASE = '/api';

async function request(path, opts = {}) {
  const url = `${BASE}${path}`;
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`API ${res.status}: ${text || res.statusText}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  // 5.1.5 Профіль
  me: () => request('/me'),
  myFines: () => request('/me/fines'),

  // 5.1.1 Карта і 5.1.2 Картка авто
  cars: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/cars${qs ? '?' + qs : ''}`);
  },
  car: (id) => request(`/cars/${id}`),

  // 5.1.2 Бронювання
  createReservation: (carId) =>
    request('/reservations', {
      method: 'POST',
      body: JSON.stringify({ car_id: carId }),
    }),

  // 5.1.3 Поїздки (RESTful)
  activeTrip: async () => {
    // 1) фільтр по статусу даєтьсяя ID + базові поля поїздки (5.1.4)
    const arr = await request('/trips?status=in_progress&limit=1');
    if (arr.length === 0) return null;
    // 2) повна картка із тарифом і зоною — потрібно для таймера на 5.1.3
    return await request(`/trips/${arr[0].id}`);
  },
  createTrip: (carId, reservationId = null) =>
    request('/trips', {
      method: 'POST',
      body: JSON.stringify({ car_id: carId, reservation_id: reservationId }),
    }),
  finishTrip: (tripId) =>
    request(`/trips/${tripId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'completed' }),
    }),

  // 5.1.4 Історія
  trips: (q) =>
    request(`/trips${q ? '?q=' + encodeURIComponent(q) : ''}`),

  // 5.1.5 Платежі
  payments: () => request('/payments'),
  paymentMethods: () => request('/payment-methods'),

  // 5.2 Адмін-консоль
  admin: {
    dashboard: () => request('/admin/dashboard'),
    dashboardHourly: () => request('/admin/dashboard/hourly'),
    cars: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/admin/cars${qs ? '?' + qs : ''}`);
    },
    tariffs: () => request('/admin/tariffs'),
    clients: () => request('/admin/clients'),
    clientsUnderReview: () => request('/admin/clients/under-review'),
    analytics: () => request('/admin/analytics'),
    reportMonthly: (year, month) =>
      request(`/admin/reports/monthly?year=${year}&month=${month}`),

    // 5.3 Виклик процедур через REST
    scheduleMaintenance: (carId, serviceType, description = '') =>
      request(`/admin/cars/${carId}/maintenance`, {
        method: 'POST',
        body: JSON.stringify({ service_type: serviceType, description }),
      }),
    issueFine: (tripId, fineType, amount, description = '') =>
      request(`/admin/trips/${tripId}/fines`, {
        method: 'POST',
        body: JSON.stringify({
          fine_type: fineType,
          amount,
          description,
        }),
      }),
    verifyClient: (clientId, decision) =>
      request(`/admin/clients/${clientId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
  },

  // 5.1.2 Бронювання: список / GET active
  reservations: (status) =>
    request(`/reservations${status ? '?status=' + status : ''}`),
};
