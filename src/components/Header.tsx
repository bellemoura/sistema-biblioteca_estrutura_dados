import React, { useEffect, useRef, useState } from 'react';
import { STITCH_ASSETS } from '../data/initialData';
import { LibraryNotification, LibrarySettings, NavSection } from '../types/library';
import { AvatarImage, BrandLogo } from './SmartImage';

interface HeaderProps {
  searchQuery: string;
  onSearchClick: () => void;
  onOpenMobileMenu: () => void;
  notifications: LibraryNotification[];
  onMarkAllRead: () => void;
  onSelectNotification: (notif: LibraryNotification) => void;
  onNavigate: (section: NavSection) => void;
  settings: LibrarySettings;
}

export const Header: React.FC<HeaderProps> = ({
  searchQuery,
  onSearchClick,
  onOpenMobileMenu,
  notifications,
  onMarkAllRead,
  onSelectNotification,
  onNavigate,
  settings,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <header className="fixed top-0 left-0 lg:left-64 right-0 h-16 bg-surface/85 backdrop-blur-xl z-30 shadow-[0_1px_8px_rgba(0,0,0,0.04)] px-4 lg:px-6 flex items-center justify-between gap-4 border-b border-outline-variant/20">
      {/* Left: Mobile toggle + Logo + Global Search */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          aria-label="Abrir menu lateral"
        >
          <span className="material-symbols-outlined text-[20px]">menu</span>
        </button>

        <div className="hidden sm:block shrink-0">
          <BrandLogo
            src={STITCH_ASSETS.logoUrl}
            alt="Biblioteca Fácil Logo"
            className="h-8 w-auto object-contain rounded"
          />
        </div>

        <button
          type="button"
          onClick={onSearchClick}
          className="relative w-full h-9 pl-10 pr-14 rounded-lg bg-surface-container-lowest text-left text-outline text-[12px] border border-outline-variant/30 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 transition-colors flex items-center"
        >
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[16px]">
            search
          </span>
          <span className="truncate">
            {searchQuery || 'Buscar por título, autor, ISBN ou leitor...'}
          </span>
          <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant font-mono text-[11px] font-medium">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Date + Notifications + User Profile */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="hidden lg:flex flex-col text-right">
          <span className="text-[11px] font-semibold text-on-surface-variant leading-none">
            Data do Sistema
          </span>
          <span className="text-[13px] font-medium text-on-surface mt-1">
            Segunda-feira, 24 de Outubro
          </span>
        </div>

        <div className="h-8 w-px bg-outline-variant/30 hidden lg:block" />

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notificações"
            aria-expanded={notifOpen}
            className="relative p-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <span className="material-symbols-outlined text-[20px]">notifications</span>
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-error" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-surface-container-lowest shadow-lg border border-outline-variant/40 overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-surface-container flex items-center justify-between bg-surface-container-low">
                <div>
                  <h3 className="text-[13px] font-semibold text-on-surface">Notificações Operacionais</h3>
                  <p className="text-[11px] text-on-surface-variant">
                    {unreadCount > 0
                      ? `${unreadCount} alerta(s) não lido(s)`
                      : 'Todos os alertas visualizados'}
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-[11px] font-semibold text-primary hover:underline"
                  >
                    Marcar todas lidas
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-surface-container">
                {notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      onSelectNotification(notif);
                      setNotifOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3 hover:bg-surface-container-low/70 transition-colors flex items-start gap-3 ${
                      !notif.read ? 'bg-primary-fixed/15' : ''
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[18px] mt-0.5 ${
                        notif.type === 'warning'
                          ? 'text-error'
                          : notif.type === 'success'
                          ? 'text-emerald-600'
                          : 'text-primary'
                      }`}
                    >
                      {notif.type === 'warning'
                        ? 'warning'
                        : notif.type === 'success'
                        ? 'check_circle'
                        : 'info'}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-on-surface truncate">
                          {notif.title}
                        </span>
                        <span className="text-[11px] text-outline shrink-0">{notif.timeAgo}</span>
                      </div>
                      <p className="text-[12px] text-on-surface-variant mt-0.5 leading-snug">
                        {notif.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Profile */}
        <button
          type="button"
          onClick={() => onNavigate('configuracoes')}
          className="flex items-center gap-3 rounded-lg px-1.5 py-1 hover:bg-surface-container-high/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          title="Abrir perfil e configurações do operador"
        >
          <div className="text-right hidden sm:block">
            <div className="text-[13px] font-semibold text-on-surface leading-tight">
              {settings.operatorName}
            </div>
            <div className="text-[12px] text-on-surface-variant leading-tight">
              {settings.operatorRole}
            </div>
          </div>
          <AvatarImage
            src={STITCH_ASSETS.carlosAvatarUrl}
            alt={settings.operatorName}
            initials="CM"
            className="w-8 h-8 rounded-full ring-2 ring-primary/20"
          />
        </button>
      </div>
    </header>
  );
};
