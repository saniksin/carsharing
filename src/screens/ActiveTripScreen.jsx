import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header.jsx';
import { api } from '../api/client.js';

function fmt(secs) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return [h, m, s].map((x) => String(x).padStart(2, '0')).join(':');
}

export default function ActiveTripScreen() {
  const nav = useNavigate();
  const [trip, setTrip] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .activeTrip()
      .then((t) => {
        if (!t) {
          setError('Активної поїздки немає. Почніть з картки авто.');
        } else {
          setTrip(t);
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
        <Header title="Активна поїздка" showMenu={false} showActions={false} />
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
  if (!trip) {
    return (
      <div className="h-full">
        <Header title="Активна поїздка" showMenu={false} showActions={false} />
        <div className="mx-3 mt-6 text-gray-600">Завантаження…</div>
      </div>
    );
  }

  const elapsedSec = Math.max(0, Math.floor((now - trip.startedAtTs) / 1000));

  // Та сама формула, що використовується сервером у PATCH /api/trips/{id}:
  // секундна точність + LEAST з годинним/денним тарифами + MAX(15-хв мінімум).
  const MIN_TRIP_MIN = 15;
  const elapsedMin = Math.max(1, Math.ceil(elapsedSec / 60));
  const costSec = (elapsedSec / 60) * trip.pricePerMin;
  const costHour = Math.ceil(elapsedMin / 60) * (trip.pricePerHour || Infinity);
  const costDay = Math.ceil(elapsedMin / 1440) * (trip.pricePerDay || Infinity);
  const actualCost = Math.min(costSec, costHour, costDay);
  const minCharge = MIN_TRIP_MIN * trip.pricePerMin;
  const liveCost = Math.max(actualCost, minCharge);
  const minActive = actualCost < minCharge;

  async function finish() {
    setBusy(true);
    try {
      const result = await api.finishTrip(trip.tripId);
      alert(
        `Поїздку завершено.\nТривалість: ${result.duration_min} хв\nВартість: ${result.total_cost.toFixed(2)} грн`
      );
      nav('/trips');
    } catch (e) {
      alert('Помилка: ' + e.message);
      setBusy(false);
    }
  }

  return (
    <div className="h-full">
      <Header title="Активна поїздка" showMenu={false} showActions={false} />

      <div className="text-center mt-6">
        <div className="text-6xl font-extrabold tracking-wider">{fmt(elapsedSec)}</div>
        <div className="text-gray-600 mt-1">Тривалість</div>
        <div className="text-3xl font-bold mt-4">{liveCost.toFixed(2)} грн</div>
        <div className="text-gray-600 text-sm mt-1">
          {minActive
            ? `Мінімум 15 хв (${trip.pricePerMin.toFixed(2)} грн/хв)`
            : `Поточна вартість (${trip.pricePerMin.toFixed(2)} грн/хв)`}
        </div>
      </div>

      <div className="bg-mapbg mx-3 mt-6 h-[160px] flex items-center justify-center text-gray-500">
        [ Карта зон завершення ]
      </div>

      <div className="mx-3 mt-3 px-4 py-3 border border-border rounded">
        <span className="text-gray-500">▼</span>{' '}
        <span className="font-semibold">{trip.carBrand}</span>{' '}
        <span className="text-gray-400">•</span>{' '}
        <span className="text-gray-700">{trip.plate}</span>
      </div>

      <div className="px-3 mt-4 space-y-3">
        <button
          onClick={finish}
          disabled={busy}
          className="w-full bg-danger text-white py-3 rounded font-semibold disabled:opacity-50"
        >
          {busy ? 'Завершення…' : 'Завершити поїздку'}
        </button>
        <button className="w-full bg-white border-2 border-danger text-danger py-3 rounded font-semibold">
          ⚠ SOS / Допомога
        </button>
      </div>
    </div>
  );
}
