import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../components/Header.jsx';
import { api } from '../api/client.js';

function Stars({ rating }) {
  const full = Math.round(rating);
  return (
    <span className="text-yellow-500 tracking-widest">
      {'★'.repeat(full)}
      <span className="text-gray-300">{'★'.repeat(5 - full)}</span>
    </span>
  );
}

export default function CarCardScreen() {
  const { id } = useParams();
  const nav = useNavigate();
  const [car, setCar] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .car(id)
      .then(setCar)
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) {
    return (
      <div className="h-full">
        <Header title="Картка авто" showBack showMenu={false} showActions={false} />
        <div className="mx-3 mt-6 text-danger">Помилка: {error}</div>
      </div>
    );
  }
  if (!car) {
    return (
      <div className="h-full">
        <Header title="Картка авто" showBack showMenu={false} showActions={false} />
        <div className="mx-3 mt-6 text-gray-600">Завантаження…</div>
      </div>
    );
  }

  // рейтинг беремо із кількості поїздок (4.0 + 0.05 на кожні 10 поїздок, кеп 5.0)
  const rating = Math.min(5, 4 + (car.totalTrips || 0) * 0.05);

  // За макетом 5.1.2 курсової: Тариф = категорія (Економ/Комфорт/Преміум),
  // 4 рядки + рейтинг.
  const rows = [
    ['Тариф:', car.tariffCategory || car.tariff],
    ['Ціна/хв:', `${car.pricePerMin.toFixed(2)} грн`],
    ['Мінімум:', `15 хв / ${car.minPrice.toFixed(2)} грн`],
    ['Зона:', car.zone || '—'],
  ];

  async function bookCar() {
    setBusy(true);
    try {
      // Крок 1 за п. 5.1.2: INSERT INTO reservations на 15 хв
      // (тригер trg_validate_reservation переведе авто у 'reserved')
      await api.createReservation(car.id);
      // Крок 2 — на /reservation/active клієнт натисне «Стартувати поїздку»,
      // що викличе CALL register_new_trip (п. 5.3, Лістинг 31)
      nav('/reservation/active');
    } catch (e) {
      alert('Не вдалося забронювати: ' + e.message);
      setBusy(false);
    }
  }

  return (
    <div className="h-full">
      <Header title="Картка авто" showBack showMenu={false} showActions={false} />

      <div className="bg-gray-200 mt-3 mx-3 h-[180px] flex items-center justify-center text-gray-500">
        [ Фото автомобіля ]
      </div>

      <div className="text-center mt-4">
        <div className="text-2xl font-bold">
          {car.brand} {car.model} {car.year}
        </div>
        <div className="text-gray-600 mt-1">
          {car.plate} <span className="mx-1">•</span> {car.color}{' '}
          <span className="mx-1">•</span> {car.mileage.toLocaleString('uk-UA')} км
        </div>
      </div>

      <table className="w-[calc(100%-24px)] mx-3 mt-4 text-sm border-collapse">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-b border-border">
              <td className="py-2 px-2 text-gray-600 w-[140px]">{k}</td>
              <td className="py-2 px-2 font-semibold">{v}</td>
            </tr>
          ))}
          <tr>
            <td className="py-2 px-2 text-gray-600">Рейтинг:</td>
            <td className="py-2 px-2">
              <Stars rating={rating} />
              <span className="ml-3 text-gray-700">{rating.toFixed(1)} / 5</span>
            </td>
          </tr>
        </tbody>
      </table>

      <div className="grid grid-cols-2 gap-3 px-3 mt-6">
        <button
          onClick={bookCar}
          disabled={busy}
          className="bg-header text-white py-3 rounded font-semibold disabled:opacity-50"
        >
          {busy ? 'Старт…' : 'Забронювати 15 хв'}
        </button>
        <button className="bg-white border border-border py-3 rounded font-semibold">
          Прокласти маршрут
        </button>
      </div>
    </div>
  );
}
