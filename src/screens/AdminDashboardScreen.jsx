import { useEffect, useState } from 'react';
import Header from '../components/Header.jsx';
import { api } from '../api/client.js';

const STATUS_GROUPS = {
  available: { label: 'Доступні', color: '#1f9d3a' },
  in_trip: { label: 'У поїздці', color: '#e67e22' },
  reserved: { label: 'Заброньовані', color: '#3498db' },
  maintenance: { label: 'ТО', color: '#8e44ad' },
  inactive: { label: 'Неактивні', color: '#7f8c8d' },
};

function PieChart({ slices, size = 140 }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (total === 0) return null;
  let acc = 0;
  const r = size / 2;
  const segs = slices.map((s) => {
    const start = (acc / total) * 2 * Math.PI;
    acc += s.value;
    const end = (acc / total) * 2 * Math.PI;
    const x1 = r + r * Math.sin(start);
    const y1 = r - r * Math.cos(start);
    const x2 = r + r * Math.sin(end);
    const y2 = r - r * Math.cos(end);
    const large = end - start > Math.PI ? 1 : 0;
    return (
      <path
        key={s.key}
        d={`M${r},${r} L${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} Z`}
        fill={s.color}
      />
    );
  });
  return (
    <svg width={size} height={size}>
      {segs}
    </svg>
  );
}

export default function AdminDashboardScreen() {
  const [data, setData] = useState(null);
  const [hourly, setHourly] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api.admin.dashboard(), api.admin.dashboardHourly()])
      .then(([d, h]) => {
        setData(d);
        setHourly(h);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div className="h-full">
        <Header title="Дашборд" />
        <div className="mx-3 mt-6 text-danger">Помилка: {error}</div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="h-full">
        <Header title="Дашборд" />
        <div className="mx-3 mt-6 text-gray-600">Завантаження…</div>
      </div>
    );
  }

  const totalCars = data.byStatus.reduce((s, x) => s + x.qty, 0);
  const available = data.byStatus.find((s) => s.status === 'available')?.qty || 0;
  const inTrip = data.byStatus.find((s) => s.status === 'in_trip')?.qty || 0;

  // Погодинне навантаження — реальні дані з GROUP BY HOUR(start_time) за 30 днів
  const hourlyBars = (hourly || []).map((h) => h.count);
  const maxBar = Math.max(...hourlyBars, 1);

  const slices = data.byStatus.map((s) => ({
    key: s.status,
    value: s.qty,
    color: STATUS_GROUPS[s.status]?.color || '#999',
    label: STATUS_GROUPS[s.status]?.label || s.statusUa,
  }));

  return (
    <div className="h-full overflow-y-auto">
      <Header title="Дашборд" />

      {/* 4 KPI-картки 2x2 */}
      <div className="grid grid-cols-2 gap-2 px-2 mt-2">
        <div className="border border-border rounded p-3 text-center">
          <div className="text-2xl font-bold">
            {data.revenueToday.toLocaleString('uk-UA')} грн
          </div>
          <div className="text-xs text-gray-600 mt-1">Виручка (сьогодні)</div>
        </div>
        <div className="border border-border rounded p-3 text-center">
          <div className="text-2xl font-bold">{data.liveTrips}</div>
          <div className="text-xs text-gray-600 mt-1">Активних поїздок</div>
        </div>
        <div className="border border-border rounded p-3 text-center">
          <div className="text-2xl font-bold">{available}</div>
          <div className="text-xs text-gray-600 mt-1">Авто доступно</div>
        </div>
        <div className="border border-border rounded p-3 text-center">
          <div className="text-2xl font-bold">{inTrip}</div>
          <div className="text-xs text-gray-600 mt-1">У поїздці</div>
        </div>
      </div>

      {/* Погодинне навантаження за 30 днів — за макетом ui_screen_06 */}
      <div className="px-3 mt-4">
        <div className="font-bold mb-2">Погодинне навантаження (поїздок)</div>
        <div className="h-[120px] flex items-end gap-[2px] bg-rowalt p-2">
          {hourlyBars.length === 0 && (
            <div className="text-gray-500 text-sm">даних ще немає</div>
          )}
          {hourlyBars.map((b, h) => (
            <div
              key={h}
              className="flex-1 bg-gray-700"
              style={{ height: `${(b / maxBar) * 100}%`, minHeight: '4px' }}
              title={`${String(h).padStart(2, '0')}:00 — ${b} поїздок`}
            />
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-gray-500 mt-1">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>23:00</span>
        </div>
      </div>

      {/* Pie + легенда */}
      <div className="px-3 mt-4 mb-4">
        <div className="font-bold mb-2">Статуси парку</div>
        <div className="flex items-center gap-4">
          <PieChart slices={slices} size={120} />
          <div className="flex-1 space-y-1">
            {slices.map((s) => (
              <div key={s.key} className="flex items-center gap-2 text-sm">
                <span
                  className="w-3 h-3 rounded-sm inline-block"
                  style={{ backgroundColor: s.color }}
                />
                <span>
                  {s.label} ({s.value})
                </span>
              </div>
            ))}
            <div className="text-xs text-gray-500 mt-2">
              Усього в парку: {totalCars}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
