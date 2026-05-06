import { useNavigate } from 'react-router-dom';

const CLIENT_LINKS = [
  { path: '/map', label: 'Карта', icon: '▼' },
  { path: '/trips', label: 'Мої поїздки', icon: '≡' },
  { path: '/profile', label: 'Профіль', icon: '●' },
  { path: '/payment', label: 'Оплата', icon: '✓' },
];

const ADMIN_LINKS = [
  { path: '/admin/dashboard', label: 'Дашборд', icon: '▦' },
  { path: '/admin/cars', label: 'Автопарк', icon: '🚗' },
  { path: '/admin/tariffs', label: 'Тарифи та категорії', icon: '₴' },
  { path: '/admin/clients', label: 'Клієнти та інциденти', icon: '👤' },
  { path: '/admin/reports', label: 'Звіти та експорт', icon: '📊' },
];

export default function MenuDrawer({ open, onClose }) {
  const nav = useNavigate();
  if (!open) return null;
  const go = (p) => {
    nav(p);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-black bg-opacity-50"
        onClick={onClose}
      />
      <div className="absolute top-0 left-0 h-full w-[260px] bg-white shadow-lg flex flex-col">
        <div className="bg-header text-white px-4 h-[60px] flex items-center">
          <div className="font-bold text-lg">Каршеринг</div>
        </div>
        <div className="px-4 py-3 text-xs uppercase tracking-wide text-gray-500">
          Користувач
        </div>
        {CLIENT_LINKS.map((l) => (
          <button
            key={l.path}
            onClick={() => go(l.path)}
            className="px-4 py-3 text-left hover:bg-gray-100 border-b border-gray-100 flex gap-3"
          >
            <span className="w-5 text-center">{l.icon}</span>
            <span>{l.label}</span>
          </button>
        ))}
        <div className="px-4 py-3 mt-2 text-xs uppercase tracking-wide text-gray-500">
          Адмін-консоль (5.2)
        </div>
        {ADMIN_LINKS.map((l) => (
          <button
            key={l.path}
            onClick={() => go(l.path)}
            className="px-4 py-3 text-left hover:bg-gray-100 border-b border-gray-100 flex gap-3"
          >
            <span className="w-5 text-center">{l.icon}</span>
            <span>{l.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
