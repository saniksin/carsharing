import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header.jsx';
import BottomTabs from '../components/BottomTabs.jsx';
import { api } from '../api/client.js';

const FILTERS = ['Усі', 'Седан', 'SUV', 'Мінівен'];

const PIN_POSITIONS = [
  { left: '45%', top: '25%' },
  { left: '25%', top: '32%' },
  { left: '70%', top: '40%' },
  { left: '32%', top: '50%' },
  { left: '60%', top: '55%' },
  { left: '50%', top: '65%' },
  { left: '20%', top: '60%' },
  { left: '78%', top: '60%' },
];

export default function MapScreen() {
  const nav = useNavigate();
  const [filter, setFilter] = useState('Усі');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    api
      .cars({ body: filter, status: 'available' })
      .then((data) => {
        setCars(data);
        setSelectedIdx(0);
        setError(null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [filter]);

  const selected = cars[selectedIdx] ?? cars[0];

  return (
    <div className="h-full pb-[64px]">
      <Header title="Карта" />

      <div className="bg-mapbg relative h-[480px] flex items-start justify-center">
        <div className="text-gray-500 mt-4">
          {loading ? 'Завантаження…' : `Доступно авто: ${cars.length}`}
        </div>
        {!loading &&
          cars.map((c, i) => (
            <button
              key={c.id}
              onClick={() => setSelectedIdx(i)}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={PIN_POSITIONS[i % PIN_POSITIONS.length]}
              title={`${c.brand} ${c.model}`}
            >
              <span className={`text-2xl ${i === selectedIdx ? 'text-accent' : 'text-blue-600'}`}>
                ▲
              </span>
            </button>
          ))}
      </div>

      {error && (
        <div className="mx-3 mt-3 text-danger text-sm">Помилка API: {error}</div>
      )}

      {selected && (
        <button
          onClick={() => nav(`/car/${selected.id}`)}
          className="block w-[calc(100%-24px)] mx-3 mt-3 px-4 py-3 border border-border bg-white text-left rounded"
        >
          <span className="text-gray-500">▼</span>{' '}
          <span className="font-medium">
            {selected.brand} {selected.model}
          </span>{' '}
          <span className="text-gray-500">— {selected.zone || 'зона невідома'}</span>{' '}
          <span className="text-gray-400">•</span>{' '}
          <span className="text-gray-700">від {selected.pricePerMin.toFixed(2)} грн/хв</span>
        </button>
      )}

      <div className="grid grid-cols-4 gap-2 px-3 mt-3">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`py-3 border rounded text-sm ${
              filter === f
                ? 'bg-header text-white border-header'
                : 'bg-white text-gray-800 border-border'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <BottomTabs />
    </div>
  );
}
