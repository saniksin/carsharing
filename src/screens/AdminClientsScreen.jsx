import { useEffect, useMemo, useState } from 'react';
import Header from '../components/Header.jsx';
import { api } from '../api/client.js';

const FILTERS = [
  { key: 'all', label: 'Усі', match: () => true },
  { key: 'active', label: 'Активні', match: (c) => c.status === 'active' },
  { key: 'blocked', label: 'Заблоковані', match: (c) => c.status === 'blocked' },
  { key: 'fines', label: 'Зі штрафами', match: (c) => c.unpaidFines > 0 },
];

const FINE_TYPES = [
  { value: 'speeding', label: 'Перевищення швидкості' },
  { value: 'parking', label: 'Паркування' },
  { value: 'smoking', label: 'Куріння' },
  { value: 'dirt', label: 'Забруднення' },
  { value: 'late_return', label: 'Затримка' },
];

function VerifySection({ pending, onAction }) {
  if (pending.length === 0) return null;
  return (
    <div className="mx-3 mt-3 border border-orange-300 bg-orange-50 rounded p-3">
      <div className="font-bold mb-2">
        ⚠ Очікують модерації ({pending.length})
      </div>
      {pending.map((p) => (
        <div
          key={p.client_id}
          className="border-b border-orange-200 py-2 last:border-b-0"
        >
          <div className="font-semibold">{p.full_name}</div>
          <div className="text-xs text-gray-600">
            {p.phone} <span className="mx-1">•</span> Посвідчення {p.series}{' '}
            {p.number} (до {p.expiration_date})
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <button
              onClick={() => onAction(p.client_id, 'approve')}
              className="bg-success text-white py-1 rounded text-sm font-semibold"
            >
              Затвердити
            </button>
            <button
              onClick={() => onAction(p.client_id, 'reject')}
              className="bg-danger text-white py-1 rounded text-sm font-semibold"
            >
              Відхилити
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function FineModal({ client, onClose, onSubmit }) {
  const [fineType, setFineType] = useState('speeding');
  const [amount, setAmount] = useState('200');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (!client) return null;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ fineType, amount: parseFloat(amount), description });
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
          Видати штраф: {client.fullName}
        </div>
        <div className="text-xs text-gray-500 mb-3">
          Штраф буде прив'язаний до останньої завершеної поїздки клієнта.
        </div>
        <div className="space-y-2">
          <label className="block text-sm">
            Тип штрафу:
            <select
              value={fineType}
              onChange={(e) => setFineType(e.target.value)}
              className="w-full border border-border rounded px-2 py-1 mt-1"
            >
              {FINE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Сума (грн):
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full border border-border rounded px-2 py-1 mt-1"
            />
          </label>
          <label className="block text-sm">
            Опис:
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Наприклад: перевищення на 25 км/год"
              className="w-full border border-border rounded px-2 py-1 mt-1"
            />
          </label>
        </div>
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
            {busy ? 'Видача…' : 'Видати штраф'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminClientsScreen() {
  const [clients, setClients] = useState([]);
  const [pending, setPending] = useState([]);
  const [error, setError] = useState(null);
  const [activeFilter, setActiveFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [fineModal, setFineModal] = useState(null);

  async function reload() {
    try {
      const [cl, p] = await Promise.all([
        api.admin.clients(),
        api.admin.clientsUnderReview(),
      ]);
      setClients(cl);
      setPending(p);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    reload();
  }, []);

  async function handleVerify(clientId, decision) {
    try {
      await api.admin.verifyClient(clientId, decision);
      await reload();
    } catch (e) {
      alert('Помилка: ' + e.message);
    }
  }

  async function handleIssueFine({ fineType, amount, description }) {
    // знайти останню завершену поїздку клієнта
    const trips = await api.trips();
    const lastTrip = trips.find((t) => t.status === 'Завершена');
    if (!lastTrip) {
      throw new Error('У клієнта немає завершених поїздок');
    }
    await api.admin.issueFine(lastTrip.id, fineType, amount, description);
    await reload();
    alert(
      `Штраф видано на поїздку #${lastTrip.id}. Якщо у клієнта стало ≥3 несплачених — спрацює тригер trg_check_block_client.`,
    );
  }

  const filterFn = FILTERS.find((f) => f.key === activeFilter)?.match || (() => true);
  const visible = useMemo(
    () =>
      clients.filter(
        (c) =>
          filterFn(c) &&
          (!query || c.fullName.toLowerCase().includes(query.toLowerCase())),
      ),
    [clients, filterFn, query],
  );

  if (error) {
    return (
      <div className="h-full">
        <Header title="Клієнти та інциденти" />
        <div className="mx-3 mt-6 text-danger">Помилка: {error}</div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto pb-[180px]">
      <Header title="Клієнти та інциденти" />

      <VerifySection pending={pending} onAction={handleVerify} />

      <div className="px-3 mt-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Пошук клієнта..."
          className="w-full bg-rowalt rounded px-3 py-2 text-center text-gray-600"
        />
      </div>

      <div className="grid grid-cols-4 gap-2 px-3 mt-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setActiveFilter(f.key)}
            className={`py-2 border rounded text-xs font-semibold ${
              activeFilter === f.key
                ? 'bg-header text-white border-header'
                : 'bg-white text-gray-800 border-border'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-3">
        {visible.length === 0 && (
          <div className="px-4 py-3 text-gray-500 text-sm">Не знайдено</div>
        )}
        {visible.map((c) => {
          const statusColor =
            c.status === 'blocked'
              ? 'text-danger'
              : c.unpaidFines > 0
                ? 'text-orange-600'
                : 'text-success';
          const statusLabel =
            c.status === 'blocked'
              ? 'Заблокований'
              : c.status === 'active'
                ? 'Активний'
                : c.status;
          return (
            <button
              key={c.client_id}
              onClick={() => setSelected(c)}
              className={`w-full text-left flex justify-between items-center px-4 py-3 border-b border-border ${
                selected?.client_id === c.client_id ? 'bg-rowalt' : ''
              }`}
            >
              <div>
                <div className="font-semibold">{c.fullName}</div>
                <div className="text-gray-600 text-sm">
                  {c.totalTrips} поїздок <span className="mx-1">•</span>{' '}
                  {c.unpaidFines} штрафів
                </div>
              </div>
              <div className={`text-sm font-semibold ${statusColor}`}>
                {statusLabel}
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="fixed bottom-0 left-0 right-0 bg-yellow-50 border-t-2 border-yellow-300 px-3 py-3">
          <div className="font-bold">Деталі: {selected.fullName}</div>
          <div className="text-sm">
            {selected.unpaidFines > 0 ? (
              <span className="text-danger">
                {selected.unpaidFines} несплачених штрафів
              </span>
            ) : (
              <span className="text-success">Штрафів немає</span>
            )}{' '}
            <span className="mx-1">•</span> Витрачено:{' '}
            {selected.totalSpent.toFixed(2)} грн
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <button
              onClick={() => setFineModal(selected)}
              className="bg-orange-600 text-white py-2 rounded font-semibold text-sm"
            >
              + Видати штраф
            </button>
            <button
              onClick={() => setSelected(null)}
              className="bg-white border border-border py-2 rounded font-semibold text-sm"
            >
              Закрити
            </button>
          </div>
        </div>
      )}

      <FineModal
        client={fineModal}
        onClose={() => setFineModal(null)}
        onSubmit={handleIssueFine}
      />
    </div>
  );
}
