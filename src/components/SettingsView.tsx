import React, { useState } from 'react';
import { LibrarySettings } from '../types/library';
import { isSupabaseConfigured } from '../utils/supabase';

interface SettingsViewProps {
  settings: LibrarySettings;
  onSaveSettings: (updated: LibrarySettings) => void;
  onReloadFromDb: () => Promise<void>;
  onSeedInitialData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onReloadFromDb,
  onSeedInitialData,
}) => {
  const [form, setForm] = useState<LibrarySettings>(settings);
  const [reloading, setReloading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(form);
  };

  const handleReload = async () => {
    setReloading(true);
    try {
      await onReloadFromDb();
    } finally {
      setReloading(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedInitialData();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="flex flex-col w-full gap-6 max-w-4xl">
      <div>
        <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-mono text-[11px] font-semibold tracking-wider uppercase">
          Parâmetros Operacionais
        </span>
        <h1 className="text-[28px] leading-[36px] font-bold text-on-surface tracking-tight mt-1">
          Configurações do Sistema
        </h1>
        <p className="text-[14px] text-on-surface-variant">
          Ajuste regras de circulação, limites por categoria de leitor e sincronização com o Supabase.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        {/* Operator & Terminal */}
        <div className="p-6 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-4">
          <h2 className="text-[16px] font-semibold text-on-surface border-b border-surface-container pb-2">
            Identificação da Unidade e Operador
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Nome da Biblioteca
              </label>
              <input
                type="text"
                value={form.libraryName}
                onChange={(e) => setForm({ ...form, libraryName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Terminal Ativo
              </label>
              <input
                type="text"
                value={form.terminalId}
                onChange={(e) => setForm({ ...form, terminalId: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container font-mono text-[12px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Operador Responsável
              </label>
              <input
                type="text"
                value={form.operatorName}
                onChange={(e) => setForm({ ...form, operatorName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Cargo / Função
              </label>
              <input
                type="text"
                value={form.operatorRole}
                onChange={(e) => setForm({ ...form, operatorRole: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>
        </div>

        {/* Circulation Rules */}
        <div className="p-6 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-4">
          <h2 className="text-[16px] font-semibold text-on-surface border-b border-surface-container pb-2">
            Regras de Empréstimo e Retenção
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Prazo Estudantes (dias)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={form.defaultLoanDaysStudent}
                onChange={(e) =>
                  setForm({ ...form, defaultLoanDaysStudent: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg bg-surface-container font-mono text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Prazo Docentes (dias)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={form.defaultLoanDaysFaculty}
                onChange={(e) =>
                  setForm({ ...form, defaultLoanDaysFaculty: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg bg-surface-container font-mono text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Limite de Renovações
              </label>
              <input
                type="number"
                min={0}
                max={10}
                value={form.maxRenewals}
                onChange={(e) => setForm({ ...form, maxRenewals: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container font-mono text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Multa Diária (R$)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={form.dailyFineAmount}
                onChange={(e) => setForm({ ...form, dailyFineAmount: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container font-mono text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Horário Limite de Retenção
              </label>
              <input
                type="time"
                value={form.reservationExpiryHour}
                onChange={(e) => setForm({ ...form, reservationExpiryHour: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container font-mono text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                Máximo Simultâneo
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={form.maxSimultaneousLoans}
                onChange={(e) =>
                  setForm({ ...form, maxSimultaneousLoans: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg bg-surface-container font-mono text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 pt-2">
            <label className="flex items-center gap-2.5 text-[13px] text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={form.rfidAutoScan}
                onChange={(e) => setForm({ ...form, rfidAutoScan: e.target.checked })}
                className="w-4 h-4 accent-primary rounded"
              />
              <span>Leitura automática via antena RFID no balcão</span>
            </label>
            <label className="flex items-center gap-2.5 text-[13px] text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={form.emailRemindersEnabled}
                onChange={(e) => setForm({ ...form, emailRemindersEnabled: e.target.checked })}
                className="w-4 h-4 accent-primary rounded"
              />
              <span>Enviar aviso automático 24h antes do vencimento</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!isSupabaseConfigured || reloading}
              onClick={handleReload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-container text-on-surface text-[13px] font-semibold hover:bg-surface-container-high disabled:opacity-50 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">sync</span>
              <span>{reloading ? 'Sincronizando...' : 'Recarregar Dados do Supabase'}</span>
            </button>

            <button
              type="button"
              disabled={!isSupabaseConfigured || seeding}
              onClick={handleSeed}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-container text-primary text-[13px] font-semibold hover:bg-surface-container-high disabled:opacity-50 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">library_add</span>
              <span>{seeding ? 'Cadastrando...' : 'Inserir Dados Iniciais'}</span>
            </button>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-container shadow-md transition-colors"
          >
            Salvar Configurações
          </button>
        </div>
      </form>
    </div>
  );
};
