import { useEffect, useState } from 'react';
import Header from '../components/Header.jsx';
import BottomTabs from '../components/BottomTabs.jsx';
import { api } from '../api/client.js';

const PAY_METHOD_UA = {
  card: 'Картка',
  google_pay: 'Google Pay',
  apple_pay: 'Apple Pay',
  balance: 'Баланс',
};

export default function PaymentScreen() {
  const [profile, setProfile] = useState(null);
  const [methods, setMethods] = useState([]);
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api.me(), api.paymentMethods(), api.payments()])
      .then(([p, m, pay]) => {
        setProfile(p);
        setMethods(m);
        setPayments(pay);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div className="h-full pb-[64px]">
        <Header title="Оплата" />
        <div className="mx-3 mt-6 text-danger">Помилка: {error}</div>
        <BottomTabs />
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="h-full pb-[64px]">
        <Header title="Оплата" />
        <div className="mx-3 mt-6 text-gray-600">Завантаження…</div>
        <BottomTabs />
      </div>
    );
  }

  return (
    <div className="h-full pb-[64px]">
      <Header title="Оплата" />

      <div className="text-center mt-6">
        <div className="text-gray-600 text-sm">Витрачено за весь час</div>
        <div className="text-4xl font-bold mt-1">
          {profile.totalSpent.toLocaleString('uk-UA').replace(',', ' ')} грн
        </div>
      </div>

      <div className="mx-3 mt-6">
        <div className="font-bold mb-2">Способи оплати</div>
        {methods.map((m) => (
          <div
            key={m.id}
            className="flex items-center justify-between border border-border rounded px-4 py-3 mb-2"
          >
            <div className="font-medium">{m.label}</div>
            {m.primary && (
              <span className="text-xs bg-accent text-white px-2 py-0.5 rounded">
                основний
              </span>
            )}
          </div>
        ))}
        <button className="w-full mt-2 py-3 bg-header text-white rounded font-semibold">
          Додати спосіб оплати
        </button>
      </div>

      <div className="mx-3 mt-6">
        <div className="font-bold mb-2">Останні платежі</div>
        {payments.length === 0 ? (
          <div className="text-gray-500 text-sm">Платежів ще немає</div>
        ) : (
          payments.slice(0, 8).map((p) => (
            <div
              key={p.id}
              className="flex justify-between text-sm py-1.5 border-b border-border"
            >
              <div className="text-gray-700">
                {p.date} — {p.typeLabel}
                {p.car && (
                  <span className="text-gray-500"> ({p.car})</span>
                )}
                <span className="ml-1 text-gray-400 text-xs">
                  · {PAY_METHOD_UA[p.method] || p.method}
                </span>
              </div>
              <div
                className={`font-bold ${
                  p.sign === '-' ? 'text-danger' : 'text-success'
                }`}
              >
                {p.sign}
                {Math.abs(p.amount).toFixed(2)} грн
              </div>
            </div>
          ))
        )}
      </div>

      <BottomTabs />
    </div>
  );
}
