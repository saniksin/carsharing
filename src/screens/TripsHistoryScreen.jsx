import { useEffect, useState } from 'react';
import Header from '../components/Header.jsx';
import BottomTabs from '../components/BottomTabs.jsx';
import { api } from '../api/client.js';

export default function TripsHistoryScreen() {
  const [query, setQuery] = useState('');
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    api
      .trips(query || undefined)
      .then((data) => {
        setTrips(data);
        setError(null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [query]);

  return (
    <div className="h-full pb-[64px]">
      <Header title="Мої поїздки" />

      <div className="px-3 mt-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Пошук за датою або авто..."
          className="w-full px-3 py-2 bg-rowalt rounded text-center text-gray-500 placeholder-gray-500"
        />
      </div>

      {error && <div className="mx-3 mt-3 text-danger text-sm">Помилка: {error}</div>}

      <div className="mt-3">
        {loading && (
          <div className="px-4 py-3 text-gray-500">Завантаження…</div>
        )}
        {!loading && trips.length === 0 && (
          <div className="px-4 py-3 text-gray-500">Поїздок не знайдено</div>
        )}
        {trips.map((t) => (
          <div
            key={t.id}
            className="flex items-center justify-between px-4 py-3 border-b border-border"
          >
            <div>
              <div className="font-semibold">{t.car}</div>
              <div className="text-gray-600 text-sm">
                {t.date} <span className="mx-1">•</span> {t.durationMin} хв{' '}
                <span className="mx-1">•</span> {t.cost.toFixed(2)} грн
              </div>
            </div>
            <div
              className={`font-semibold ${
                t.status === 'Завершена' ? 'text-success' : 'text-danger'
              }`}
            >
              {t.status}
            </div>
          </div>
        ))}
        {!loading && trips.length > 0 && (
          <button className="w-full py-3 bg-rowalt text-gray-700 mt-1">
            Завантажити ще...
          </button>
        )}
      </div>

      <BottomTabs />
    </div>
  );
}
