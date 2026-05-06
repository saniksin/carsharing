import { useEffect, useMemo, useState } from 'react';
import Header from '../components/Header.jsx';
import { api } from '../api/client.js';

export default function AdminTariffsScreen() {
  const [tariffs, setTariffs] = useState([]);
  const [error, setError] = useState(null);
  const [activeCategory, setActiveCategory] = useState(null);

  useEffect(() => {
    api.admin
      .tariffs()
      .then((data) => {
        setTariffs(data);
        if (data.length && !activeCategory) setActiveCategory(data[0].category);
      })
      .catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categories = useMemo(() => {
    const seen = new Set();
    return tariffs
      .filter((t) => {
        if (seen.has(t.category)) return false;
        seen.add(t.category);
        return true;
      })
      .map((t) => t.category);
  }, [tariffs]);

  const visibleTariffs = useMemo(
    () => tariffs.filter((t) => t.category === activeCategory),
    [tariffs, activeCategory],
  );

  if (error) {
    return (
      <div className="h-full">
        <Header title="Тарифи та категорії" />
        <div className="mx-3 mt-6 text-danger">Помилка: {error}</div>
      </div>
    );
  }

  return (
    <div className="h-full pb-[64px] flex flex-col">
      <Header title="Тарифи та категорії" />

      <div className="flex-1 flex overflow-hidden">
        {/* Ліва панель — категорії */}
        <div className="w-[40%] border-r border-border flex flex-col">
          <div className="text-center font-bold py-3 border-b border-border">
            Категорії
          </div>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setActiveCategory(c)}
              className={`mx-2 my-1 py-2 rounded text-sm font-semibold border ${
                c === activeCategory
                  ? 'bg-header text-white border-header'
                  : 'bg-white text-gray-800 border-border'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Права — тарифи */}
        <div className="flex-1 flex flex-col">
          <div className="text-center font-bold py-3 border-b border-border">
            Тарифи: {activeCategory || '—'}
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            {visibleTariffs.map((t) => (
              <div
                key={t.tariff_id}
                className="border border-border rounded px-3 py-2 flex justify-between"
              >
                <div>
                  <div className="font-bold">{t.tariff_name}</div>
                  <div className="text-xs text-gray-600 mt-1">
                    {parseFloat(t.price_per_day).toFixed(0)} грн/день · {' '}
                    {parseFloat(t.price_per_hour).toFixed(0)} грн/год · {' '}
                    {parseFloat(t.price_per_min).toFixed(2)} грн/хв
                  </div>
                  <div className="text-xs text-gray-500">
                    Авто на тарифі: {t.cars_assigned}
                  </div>
                </div>
                <button className="text-gray-400">✎</button>
              </div>
            ))}
            {visibleTariffs.length === 0 && (
              <div className="text-gray-500 text-sm text-center py-4">
                У цій категорії тарифів ще немає
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Кнопки внизу */}
      <div className="grid grid-cols-2 border-t border-border">
        <button className="py-3 text-sm">+ Нова категорія</button>
        <button className="py-3 text-sm border-l border-border">
          + Новий тариф
        </button>
      </div>
    </div>
  );
}
