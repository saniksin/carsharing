import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header.jsx';
import { api } from '../api/client.js';

function fmtCountdown(ms) {
  if (ms <= 0) return '00:00';
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Реалізує крок бронювання з п. 5.1.2 курсової: після INSERT INTO reservations
 * клієнт бачить таймер до закінчення 15-хвилинної броні і кнопку
 * «Стартувати поїздку», яка викликає процедуру register_new_trip
 * (п. 5.3) — конвертує бронь у trip.
 */
export default function ReservationScreen() {
  const nav = useNavigate();
  const [reservation, setReservation] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .reservations('active')
      .then((arr) => {
        if (arr.length === 0) {
          setError('Активної броні немає. Поверніться на карту.');
        } else {
          setReservation(arr[0]);
        }
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (error) {
    return (
      <div className="h-full">
        <Header title="Активна бронь" showMenu={false} showActions={false} />
        <div className="mx-3 mt-6 text-gray-700">{error}</div>
        <div className="mx-3 mt-4">
          <button
            onClick={() => nav('/map')}
            className="w-full bg-header text-white py-3 rounded font-semibold"
          >
            На карту
          </button>
        </div>
      </div>
    );
  }
  if (!reservation) {
    return (
      <div className="h-full">
        <Header title="Активна бронь" showMenu={false} showActions={false} />
        <div className="mx-3 mt-6 text-gray-600">Завантаження…</div>
      </div>
    );
  }

  const remainingMs = (reservation.endTimeTs || 0) - now;
  const expired = remainingMs <= 0;

  async function startTrip() {
    setBusy(true);
    try {
      await api.createTrip(reservation.car_id, reservation.reservation_id);
      nav('/trip/active');
    } catch (e) {
      alert('Помилка: ' + e.message);
      setBusy(false);
    }
  }

  return (
    <div className="h-full">
      <Header title="Активна бронь" showMenu={false} showActions={false} />

      <div className="text-center mt-6">
        <div className="text-sm text-gray-600">До закінчення броні</div>
        <div
          className={`text-6xl font-extrabold tracking-wider mt-1 ${
            expired ? 'text-danger' : remainingMs < 60000 ? 'text-orange-600' : ''
          }`}
        >
          {fmtCountdown(remainingMs)}
        </div>
      </div>

      <div className="bg-mapbg mx-3 mt-6 h-[160px] flex items-center justify-center text-gray-500">
        [ Маршрут до авто ]
      </div>

      <div className="mx-3 mt-3 px-4 py-3 border border-border rounded">
        <div className="font-semibold">{reservation.carBrand}</div>
        <div className="text-gray-600 text-sm mt-1">
          {reservation.plate} <span className="mx-1">•</span> {reservation.zone}
        </div>
      </div>

      <div className="mx-3 mt-3 px-4 py-3 bg-blue-50 border border-blue-200 text-sm rounded">
        <div className="font-semibold text-blue-900">Куди далі?</div>
        <div className="text-gray-700 mt-1">
          Підійдіть до авто та натисніть «Стартувати поїздку». Процедура{' '}
          <code className="bg-white px-1 rounded text-xs">register_new_trip</code>{' '}
          конвертує бронь у поїздку (п. 5.3 курсової).
        </div>
      </div>

      <div className="px-3 mt-4 space-y-3">
        <button
          onClick={startTrip}
          disabled={busy || expired}
          className="w-full bg-success text-white py-3 rounded font-semibold disabled:opacity-50"
        >
          {busy ? 'Старт…' : expired ? 'Бронь скасовано' : 'Стартувати поїздку'}
        </button>
        <button
          onClick={() => nav('/map')}
          className="w-full bg-white border border-border text-gray-800 py-3 rounded font-semibold"
        >
          Скасувати, повернутися на карту
        </button>
      </div>
    </div>
  );
}
