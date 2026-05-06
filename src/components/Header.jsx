import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MenuDrawer from './MenuDrawer.jsx';

export default function Header({ title, showBack = false, showMenu = true, showActions = true }) {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="bg-header text-white h-[60px] flex items-center px-4 select-none">
        <div className="w-12 flex items-center">
          {showBack && (
            <button onClick={() => nav(-1)} className="text-2xl leading-none">←</button>
          )}
          {!showBack && showMenu && (
            <button onClick={() => setOpen(true)} className="text-2xl leading-none">☰</button>
          )}
        </div>
        <div className="flex-1 text-center font-bold text-lg">{title}</div>
        <div className="w-12 flex items-center justify-end gap-2">
          {showActions && (
            <>
              <span className="inline-block w-6 h-6 rounded-full border border-white text-xs flex items-center justify-center">!</span>
              <span className="inline-block w-6 h-6 rounded-full border border-white text-xs flex items-center justify-center">●</span>
            </>
          )}
        </div>
      </div>
      <MenuDrawer open={open} onClose={() => setOpen(false)} />
    </>
  );
}
