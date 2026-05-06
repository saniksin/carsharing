import { useEffect, useState } from 'react';
import Header from '../components/Header.jsx';
import BottomTabs from '../components/BottomTabs.jsx';
import { api } from '../api/client.js';

// Форматуємо число з пробілами як розділювачем тисяч (uk-UA дає кому
// для дробових; ми хочемо «1 240,5» а не «1,240.5» і не «1 240 5»).
function fmtNumber(n) {
  if (n == null) return '0';
  const isInt = Number.isInteger(n);
  const intPart = Math.floor(Math.abs(n));
  const intFmt = intPart.toLocaleString('uk-UA').replace(/,/g, ' ').replace(/ /g, ' ');
  const sign = n < 0 ? '-' : '';
  if (isInt) return sign + intFmt;
  const frac = (Math.abs(n) - intPart).toFixed(2).slice(2);
  return `${sign}${intFmt},${frac}`;
}

// +380671234567 → +38 (067) 123-45-67
function formatPhone(phone) {
  if (!phone) return '';
  const m = phone.match(/^\+(\d{2})(\d{3})(\d{3})(\d{2})(\d{2})$/);
  if (!m) return phone;
  return `+${m[1]} (${m[2]}) ${m[3]}-${m[4]}-${m[5]}`;
}

const FINE_TYPE_UA = {
  speeding: 'Перевищення швидкості',
  parking: 'Паркування',
  smoking: 'Куріння в салоні',
  dirt: 'Забруднення салону',
  late_return: 'Затримка повернення',
};

export default function ProfileScreen() {
  const [profile, setProfile] = useState(null);
  const [fines, setFines] = useState([]);
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api.me(), api.myFines(), api.payments()])
      .then(([p, f, pay]) => {
        setProfile(p);
        setFines(f);
        setPayments(pay);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div className="h-full pb-[64px]">
        <Header title="Профіль" />
        <div className="mx-3 mt-6 text-danger">Помилка: {error}</div>
        <BottomTabs />
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="h-full pb-[64px]">
        <Header title="Профіль" />
        <div className="mx-3 mt-6 text-gray-600">Завантаження…</div>
        <BottomTabs />
      </div>
    );
  }

  const unpaid = fines.filter((f) => f.status === 'unpaid');
  const recentTrips = payments.filter((p) => p.type === 'trip').slice(0, 3);

  return (
    <div className="h-full pb-[64px]">
      <Header title="Профіль" />

      <div className="flex flex-col items-center mt-4">
        <div
          className="w-24 h-24 rounded-full bg-gray-300 flex items-center justify-center text-gray-500"
          style={{
            fontFamily: 'Arial, "Liberation Sans", sans-serif',
            fontSize: '2rem',
            fontWeight: 700,
          }}
        >
          {profile.initials}
        </div>
        <div className="mt-3 text-xl font-bold">{profile.fullName}</div>
        <div className="text-gray-600 text-sm mt-1">
          {formatPhone(profile.phone)}
          <span className="mx-2 text-gray-400">•</span>{' '}
          <span className="inline-flex items-center gap-1 text-success">
            <span className="w-2 h-2 rounded-full bg-success inline-block" />
            {profile.status}
          </span>
        </div>
      </div>

      <table className="w-[calc(100%-24px)] mx-3 mt-4 text-sm border-collapse border-t border-border">
        <tbody>
          <tr className="border-b border-border">
            <td className="py-2 px-2 text-gray-700">Поїздок:</td>
            <td className="py-2 px-2 font-bold text-right">{profile.tripsCount}</td>
          </tr>
          <tr className="border-b border-border">
            <td className="py-2 px-2 text-gray-700">Всього км:</td>
            <td className="py-2 px-2 font-bold text-right">
              {fmtNumber(profile.totalKm)}
            </td>
          </tr>
          <tr className="border-b border-border">
            <td className="py-2 px-2 text-gray-700">Витрачено:</td>
            <td className="py-2 px-2 font-bold text-right">
              {fmtNumber(profile.totalSpent)} грн
            </td>
          </tr>
          <tr className="border-b border-border">
            <td className="py-2 px-2 text-gray-700">Штрафів:</td>
            <td className="py-2 px-2 font-bold text-right">{profile.finesCount}</td>
          </tr>
        </tbody>
      </table>

      <div className="mx-3 mt-4">
        <div className="font-bold mb-2">Несплачені штрафи</div>
        {unpaid.length === 0 ? (
          <div className="bg-green-50 border border-green-200 text-success py-3 text-center rounded">
            Штрафів немає ✓
          </div>
        ) : (
          unpaid.map((f) => (
            <div
              key={f.fine_id}
              className="border border-red-200 bg-red-50 rounded px-3 py-2 mb-2"
            >
              <div className="flex justify-between">
                <div className="font-semibold text-danger">
                  {FINE_TYPE_UA[f.fine_type] || f.fine_type}
                </div>
                <div className="font-bold text-danger">
                  {parseFloat(f.amount).toFixed(2)} грн
                </div>
              </div>
              <div className="text-gray-600 text-xs mt-1">
                {f.issued_date} — {f.description}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="mx-3 mt-4">
        <div className="font-bold mb-2">Останні платежі</div>
        {recentTrips.length === 0 ? (
          <div className="text-gray-500 text-sm">Платежів ще немає</div>
        ) : (
          recentTrips.map((p) => (
            <div key={p.id} className="flex justify-between text-sm py-1">
              <div className="text-gray-700">
                {p.date} — {p.car || p.typeLabel}
              </div>
              <div className="font-bold text-danger">
                −{Math.abs(p.amount).toFixed(2)} грн
              </div>
            </div>
          ))
        )}
      </div>

      <BottomTabs />
    </div>
  );
}
