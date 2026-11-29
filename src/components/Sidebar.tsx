import React from 'react';
import { STITCH_ASSETS } from '../data/initialData';
import { NavSection } from '../types/library';
import { BrandLogo } from './SmartImage';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenShortcuts: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  overdueCount: number;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'acervo', label: 'Acervo', icon: 'menu_book' },
  { id: 'emprestimos', label: 'Empréstimos', icon: 'sync_alt' },
  { id: 'leitores', label: 'Leitores', icon: 'group' },
  { id: 'relatorios', label: 'Relatórios', icon: 'analytics' },
  { id: 'configuracoes', label: 'Configurações', icon: 'settings' },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  onOpenShortcuts,
  mobileOpen,
  onCloseMobile,
  overdueCount,
}) => {
  const handleNavClick = (section: NavSection) => {
    onSelectSection(section);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-on-surface/40 backdrop-blur-xs z-40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed left-0 top-0 h-screen w-64 bg-inverse-surface text-inverse-on-surface z-50 flex flex-col justify-between shadow-[0_1px_8px_rgba(0,0,0,0.04)] transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col">
          {/* Brand Header */}
          <div className="h-16 px-4 flex items-center justify-between gap-3 border-b border-surface-variant/10">
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed rounded-lg"
            >
              <BrandLogo
                src={STITCH_ASSETS.logoUrl}
                alt="Biblioteca Fácil Logo"
                className="h-8 w-auto object-contain rounded"
              />
              <div className="flex flex-col">
                <span className="text-[16px] font-semibold text-inverse-on-surface tracking-tight leading-none whitespace-nowrap">
                  Biblioteca Fácil
                </span>
                <span className="text-[11px] font-semibold text-surface-container-highest/70 tracking-wide uppercase mt-1 whitespace-nowrap">
                  Gestão Integrada
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-surface-container-highest/70 hover:text-inverse-on-surface hover:bg-surface-variant/10"
              aria-label="Fechar menu"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Section Title */}
          <div className="px-3 pt-4 pb-1">
            <span className="text-[11px] font-semibold text-surface-container-highest/60 uppercase tracking-wider px-2">
              Menu Principal
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1 px-3 mt-1" aria-label="Navegação principal">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed ${
                    isActive
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-surface-container-highest/80 hover:bg-surface-variant/15 hover:text-inverse-on-surface'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'emprestimos' && overdueCount > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                        isActive
                          ? 'bg-on-primary/20 text-on-primary'
                          : 'bg-error-container/90 text-on-error-container font-semibold'
                      }`}
                    >
                      {overdueCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Support Card */}
        <div className="p-3 m-3 bg-surface-variant/10 rounded-xl flex flex-col gap-1">
          <div className="flex items-center gap-2 text-surface-container-highest">
            <span className="material-symbols-outlined text-[16px]">help</span>
            <span className="text-[13px] font-medium">Suporte Técnico</span>
          </div>
          <p className="text-[12px] leading-4 text-surface-container-highest/70">
            Ramal: 1044 / Central de Apoio ao Operador
          </p>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="inline-flex items-center gap-1 text-secondary-fixed text-[11px] font-semibold hover:underline mt-1 w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-fixed rounded"
          >
            <span className="material-symbols-outlined text-[13px]">bolt</span>
            <span>Atalhos de Teclado</span>
          </button>
        </div>
      </aside>
    </>
  );
};
