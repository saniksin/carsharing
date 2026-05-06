import { useEffect, useState } from 'react';
import Header from '../components/Header.jsx';
import { api } from '../api/client.js';

const MONTHS_UA = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень',
];

export default function AdminReportsScreen() {
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState(null);
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState(null);
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(4);

  useEffect(() => {
    api.admin.analytics()
      .then(setAnalytics)
      .catch((e) => setError(e.message));
  }, []);

  async function generateReport() {
    setReportLoading(true);
    setReportError(null);
    try {
      const data = await api.admin.reportMonthly(year, month);
      setReport(data);
    } catch (e) {
      setReportError(e.message);
    } finally {
      setReportLoading(false);
    }
  }

  if (error) {
    return (
      <div className="h-full">
        <Header title="Звіти та експорт" />
        <div className="mx-3 mt-6 text-danger">Помилка: {error}</div>
      </div>
    );
  }
  if (!analytics) {
    return (
      <div className="h-full">
        <Header title="Звіти та експорт" />
        <div className="mx-3 mt-6 text-gray-600">Завантаження…</div>
      </div>
    );
  }

  const bars = analytics.monthly;
  const maxRev = Math.max(...bars.map((b) => b.revenue), 1);
  const util = analytics.utilization;

  return (
    <div className="h-full overflow-y-auto pb-[40px]">
      <Header title="Звіти та експорт" />

      {/* Період */}
      <div className="px-3 py-2 flex items-center gap-2 text-sm flex-wrap">
        <span className="text-gray-700">Період:</span>
        <select
          value={month}
          onChange={(e) => setMonth(parseInt(e.target.value))}
          className="border border-border rounded px-2 py-1"
        >
          {MONTHS_UA.map((m, i) => (
            <option key={i + 1} value={i + 1}>{m}</option>
          ))}
        </select>
        <select
          value={year}
          onChange={(e) => setYear(parseInt(e.target.value))}
          className="border border-border rounded px-2 py-1"
        >
          {[2024, 2025, 2026, 2027].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <button
          onClick={generateReport}
          disabled={reportLoading}
          className="bg-header text-white px-3 py-1 rounded text-xs font-semibold disabled:opacity-50"
        >
          {reportLoading ? 'Генеруємо…' : 'Згенерувати'}
        </button>
      </div>

      {/* Результат CALL monthly_revenue_report */}
      {reportError && (
        <div className="mx-3 text-danger text-sm">Помилка: {reportError}</div>
      )}
      {report && (
        <div className="mx-3 mt-1 mb-3 border border-border rounded p-2">
          <div className="font-bold text-sm mb-2">
            Звіт по моделям: {MONTHS_UA[month - 1]} {year}{' '}
            <span className="text-xs text-gray-500">
              (CALL monthly_revenue_report)
            </span>
          </div>
          {report.length === 0 ? (
            <div className="text-gray-500 text-sm">
              За цей період завершених поїздок немає
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-1">Модель</th>
                  <th className="text-right py-1">Поїздки</th>
                  <th className="text-right py-1">Виручка</th>
                  <th className="text-right py-1">Сер. час</th>
                </tr>
              </thead>
              <tbody>
                {report.map((r, i) => (
                  <tr key={i} className="border-b border-border last:border-b-0">
                    <td className="py-1">{r.brand} {r.model}</td>
                    <td className="text-right py-1">{r.tripCount}</td>
                    <td className="text-right py-1 font-bold text-blue-900">
                      {r.totalRevenue.toLocaleString('uk-UA')} грн
                    </td>
                    <td className="text-right py-1">{r.avgDurationMin.toFixed(1)} хв</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Місячна виручка bars */}
      <div className="px-3 mt-1">
        <div className="font-bold mb-2">Місячна виручка (грн)</div>
        <div className="h-[140px] flex items-end gap-1 bg-white border border-border p-2">
          {bars.length === 0 && (
            <div className="text-gray-500 text-sm">даних ще немає</div>
          )}
          {bars.map((b) => (
            <div
              key={`${b.year}-${b.month}`}
              className="flex-1 bg-blue-900"
              style={{ height: `${(b.revenue / maxRev) * 100}%`, minHeight: '4px' }}
              title={`${MONTHS_UA[b.month - 1]} ${b.year}: ${b.revenue.toLocaleString('uk-UA')} грн`}
            />
          ))}
        </div>
      </div>

      {/* Утилізація */}
      <div className="px-3 mt-4">
        <div className="font-bold mb-1">
          Утилізація парку: {util.pct.toFixed(0)}%
        </div>
        <div className="h-[24px] bg-rowalt rounded overflow-hidden">
          <div
            className="h-full bg-success"
            style={{ width: `${Math.min(100, util.pct)}%` }}
          />
        </div>
        <div className="text-xs text-gray-500 mt-1">
          Зайнято {util.busyMin.toLocaleString('uk-UA')} хв із{' '}
          {util.totalMin.toLocaleString('uk-UA')} (за 30 днів)
        </div>
      </div>

      {/* Топ клієнти */}
      <div className="px-3 mt-4">
        <div className="font-bold mb-2">Топ клієнти за виручкою</div>
        {analytics.topClients.length === 0 && (
          <div className="text-gray-500 text-sm">даних ще немає</div>
        )}
        {analytics.topClients.map((c) => (
          <div
            key={c.client_id}
            className="flex justify-between border-b border-border py-2 text-sm"
          >
            <div>{c.fullName}</div>
            <div className="font-bold text-blue-900">
              {c.revenue.toLocaleString('uk-UA')} грн
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 px-3 mt-6">
        <button className="border border-border bg-white py-3 rounded font-semibold">
          ↓ Експорт CSV
        </button>
        <button className="bg-header text-white py-3 rounded font-semibold">
          ↓ Звіт PDF
        </button>
      </div>
    </div>
  );
}
