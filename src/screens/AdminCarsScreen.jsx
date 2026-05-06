import { useEffect, useState } from 'react';
import Header from '../components/Header.jsx';
import { api } from '../api/client.js';

const STATUS_LABEL = {
  available: { text: 'Доступне', cls: 'text-success' },
  in_trip: { text: 'Поїздка', cls: 'text-orange-600' },
  reserved: { text: 'Заброньов.', cls: 'text-blue-600' },
  maintenance: { text: 'ТО', cls: 'text-danger' },
  inactive: { text: 'Неактивне', cls: 'text-gray-500' },
};

const SERVICE_TYPES = [
  { value: 'inspection', label: 'Планове ТО' },
  { value: 'repair', label: 'Ремонт' },
  { value: 'wash', label: 'Миття' },
  { value: 'cleaning', label: 'Прибирання' },
  { value: 'fuel', label: 'Заправка' },
];

function MaintenanceModal({ car, onClose, onSubmit }) {
  const [serviceType, setServiceType] = useState('inspection');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!car) return null;
  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ serviceType, description });
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <div className="fixed inset-0 z-50 bg-black bg-opacity-60 flex items-center justify-center px-3">
      <div className="bg-white rounded-lg w-full max-w-md p-4">
        <div className="font-bold text-lg mb-2">
          Перевести на ТО: {car.brand_name} {car.model_name}
        </div>
        <div className="text-xs text-gray-500 mb-3">
          {car.license_plate} <span className="mx-1">•</span> поточний статус:{' '}
          {STATUS_LABEL[car.status]?.text || car.status}
        </div>
        <label className="block text-sm">
          Тип ТО:
          <select
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            className="w-full border border-border rounded px-2 py-1 mt-1"
          >
            {SERVICE_TYPES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm mt-2">
          Опис:
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Наприклад: планове ТО за пробігом 18 000 км"
            className="w-full border border-border rounded px-2 py-1 mt-1"
          />
        </label>
        {error && <div className="text-danger text-sm mt-2">{error}</div>}
        <div className="grid grid-cols-2 gap-2 mt-4">
          <button
            onClick={onClose}
            className="border border-border bg-white py-2 rounded font-semibold"
          >
            Скасувати
          </button>
          <button
            onClick={submit}
            disabled={busy}
            className="bg-danger text-white py-2 rounded font-semibold disabled:opacity-50"
          >
            {busy ? 'Виконуємо…' : 'Перевести на ТО'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminCarsScreen() {
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filterStatus, setFilterStatus] = useState('');
  const [maintModal, setMaintModal] = useState(null);

  async function reload() {
    setLoading(true);
    try {
      const params = filterStatus ? { status: filterStatus } : {};
      const data = await api.admin.cars(params);
      setCars(data);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterStatus]);

  async function handleMaintenance({ serviceType, description }) {
    await api.admin.scheduleMaintenance(maintModal.car_id, serviceType, description);
    await reload();
  }

  return (
    <div className="h-full overflow-y-auto">
      <Header title="Автопарк" />

      <div className="bg-rowalt px-3 py-2 text-sm flex gap-3 flex-wrap">
        <span>
          Статус:{' '}
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-white border border-border rounded px-1 text-xs"
          >
            <option value="">Усі</option>
            <option value="available">Доступні</option>
            <option value="in_trip">У поїздці</option>
            <option value="reserved">Заброньовані</option>
            <option value="maintenance">ТО</option>
          </select>
        </span>
        <span className="text-gray-500">|</span>
        <span>Марка: Усі</span>
        <span className="text-gray-500">|</span>
        <span>Зона: Усі</span>
      </div>

      <table className="w-full text-sm border-collapse mt-1">
        <thead>
          <tr className="bg-gray-700 text-white">
            <th className="text-left px-2 py-2">Авто</th>
            <th className="text-left px-2 py-2">Номер</th>
            <th className="text-left px-2 py-2">Статус</th>
            <th className="text-left px-2 py-2">Зона</th>
            <th className="text-left px-2 py-2">Дії</th>
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={5} className="px-3 py-4 text-gray-500">
                Завантаження…
              </td>
            </tr>
          )}
          {error && (
            <tr>
              <td colSpan={5} className="px-3 py-4 text-danger">
                {error}
              </td>
            </tr>
          )}
          {!loading &&
            cars.map((c, i) => {
              const status = STATUS_LABEL[c.status] || { text: c.status, cls: '' };
              const canMaint = c.status !== 'in_trip' && c.status !== 'maintenance';
              return (
                <tr
                  key={c.car_id}
                  className={`border-b border-border ${i % 2 ? 'bg-rowalt' : ''}`}
                >
                  <td className="px-2 py-2">
                    {c.brand_name} {c.model_name}
                  </td>
                  <td className="px-2 py-2">{c.license_plate}</td>
                  <td className={`px-2 py-2 font-bold ${status.cls}`}>
                    {status.text}
                  </td>
                  <td className="px-2 py-2 text-xs">{c.zone_name || '—'}</td>
                  <td className="px-2 py-2">
                    {canMaint ? (
                      <button
                        onClick={() => setMaintModal(c)}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        На ТО
                      </button>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>

      {!loading && cars.length > 0 && (
        <div className="text-center py-3 text-sm">
          ← <span className="mx-2 font-bold">1</span>{' '}
          <span className="mx-2 text-gray-500">2</span>{' '}
          <span className="mx-2 text-gray-500">3</span> →
        </div>
      )}

      <MaintenanceModal
        car={maintModal}
        onClose={() => setMaintModal(null)}
        onSubmit={handleMaintenance}
      />
    </div>
  );
}
