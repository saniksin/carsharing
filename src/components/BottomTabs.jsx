import { NavLink } from 'react-router-dom';

const tabs = [
  { to: '/map',     icon: '▼', label: 'Карта' },
  { to: '/trips',   icon: '☰', label: 'Мої поїздки' },
  { to: '/profile', icon: '●', label: 'Профіль' },
  { to: '/payment', icon: '✓', label: 'Оплата' },
];

export default function BottomTabs() {
  return (
    <div className="border-t border-border bg-white absolute bottom-0 left-0 right-0">
      <div className="grid grid-cols-4 h-[64px]">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center text-sm gap-1 ${
                isActive ? 'text-accent' : 'text-gray-700'
              }`
            }
          >
            <span className="text-base leading-none">{t.icon}</span>
            <span>{t.label}</span>
          </NavLink>
        ))}
      </div>
    </div>
  );
}
