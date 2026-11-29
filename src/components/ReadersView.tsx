import React, { useMemo, useState } from 'react';
import { Loan, Reader, ReaderCategory } from '../types/library';
import { getInitials } from '../utils/libraryUtils';
import { AvatarImage } from './SmartImage';

interface ReadersViewProps {
  readers: Reader[];
  loans: Loan[];
  onAddReader: (reader: Omit<Reader, 'id'>) => Promise<boolean> | boolean | void;
  onQuickLoanForReader: (readerId: string) => void;
}

const READER_TYPES: ('Todos' | ReaderCategory)[] = [
  'Todos',
  'Estudante',
  'Docente',
  'Pesquisador',
  'Comunidade',
];

export const ReadersView: React.FC<ReadersViewProps> = ({
  readers,
  loans,
  onAddReader,
  onQuickLoanForReader,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Todos' | ReaderCategory>('Todos');
  const [selectedReader, setSelectedReader] = useState<Reader | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [registration, setRegistration] = useState('MAT: 2024-');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('(11) 9');
  const [category, setCategory] = useState<ReaderCategory>('Estudante');
  const [department, setDepartment] = useState('');

  const filteredReaders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return readers.filter((r) => {
      const matchesCat = categoryFilter === 'Todos' || r.category === categoryFilter;
      const matchesQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.registration.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [readers, search, categoryFilter]);

  const readerLoansMap = useMemo(() => {
    const map = new Map<string, Loan[]>();
    loans.forEach((l) => {
      const list = map.get(l.readerId) || [];
      list.push(l);
      map.set(l.readerId, list);
    });
    return map;
  }, [loans]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !registration.trim() || !email.trim()) return;

    const now = new Date();
    const memberSince = `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

    const result = await onAddReader({
      name: name.trim(),
      registration: registration.trim().toUpperCase(),
      initials: getInitials(name),
      initialsColorClass: 'bg-primary-fixed text-primary',
      email: email.trim(),
      phone: phone.trim(),
      category,
      department: department.trim() || 'Geral',
      status: 'Regular',
      memberSince,
    });

    if (result === false) return;

    setCreateOpen(false);
    setName('');
    setRegistration('MAT: 2024-');
    setEmail('');
    setDepartment('');
  };

  return (
    <div className="flex flex-col w-full gap-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-mono text-[11px] font-semibold tracking-wider uppercase">
            Comunidade Acadêmica &amp; Externa
          </span>
          <h1 className="text-[28px] leading-[36px] font-bold text-on-surface tracking-tight mt-1">
            Diretório de Leitores
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            Gerencie matrículas ativas, histórico individual de retiradas e regularidade cadastral.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-medium hover:bg-primary-container shadow-md transition-colors w-fit"
        >
          <span className="material-symbols-outlined text-[18px]">person_add</span>
          <span>Cadastrar Leitor</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="p-5 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {READER_TYPES.map((type) => {
              const active = categoryFilter === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setCategoryFilter(type)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
                    active
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-72">
            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, matrícula, curso ou e-mail..."
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-surface-container text-[12px] text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        {/* Grid of Readers */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredReaders.map((reader) => {
            const readerLoans = readerLoansMap.get(reader.id) || [];
            const activeCount = readerLoans.filter((l) => l.status !== 'Devolvido').length;
            const overdueCount = readerLoans.filter((l) => l.status === 'Atrasado').length;
            const computedStatus = overdueCount > 0 ? 'Com Pendência' : reader.status;

            return (
              <div
                key={reader.id}
                className="p-4 rounded-xl bg-surface-container-low/70 border border-surface-container-high flex flex-col justify-between gap-4 hover:bg-surface-container-low transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarImage
                      src={reader.avatarUrl}
                      alt={reader.name}
                      initials={reader.initials}
                      fallbackClassName={reader.initialsColorClass}
                      className="w-11 h-11 rounded-full"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="text-[14px] font-semibold text-on-surface truncate">
                        {reader.name}
                      </span>
                      <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                        {reader.registration}
                      </span>
                      <span className="text-[12px] text-outline truncate">
                        {reader.category} • {reader.department}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                      computedStatus === 'Regular'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-error-container text-on-error-container'
                    }`}
                  >
                    {computedStatus}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[12px] text-on-surface-variant pt-3 border-t border-surface-container-high">
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums">
                      <strong className="text-on-surface">{activeCount}</strong> ativo(s)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Desde {reader.memberSince}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedReader(reader)}
                      className="px-2.5 py-1 rounded-lg bg-surface-container-lowest text-on-surface text-[11px] font-semibold hover:bg-surface-container-high transition-colors"
                    >
                      Histórico
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickLoanForReader(reader.id)}
                      className="px-2.5 py-1 rounded-lg bg-primary text-on-primary text-[11px] font-semibold hover:bg-primary-container transition-colors"
                    >
                      Emprestar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Reader History Modal */}
      {selectedReader && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden">
            <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AvatarImage
                  src={selectedReader.avatarUrl}
                  alt={selectedReader.name}
                  initials={selectedReader.initials}
                  fallbackClassName={selectedReader.initialsColorClass}
                  className="w-10 h-10 rounded-full"
                />
                <div>
                  <h2 className="text-[16px] font-semibold text-on-surface">
                    {selectedReader.name}
                  </h2>
                  <p className="font-mono text-[11px] text-on-surface-variant">
                    {selectedReader.registration} • {selectedReader.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReader(null)}
                className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="p-6 max-h-[65vh] overflow-y-auto flex flex-col gap-3">
              <h3 className="text-[13px] font-semibold text-on-surface">
                Histórico de Movimentações
              </h3>
              {(readerLoansMap.get(selectedReader.id) || []).length === 0 ? (
                <p className="text-[13px] text-on-surface-variant py-4">
                  Este leitor ainda não possui movimentações registradas.
                </p>
              ) : (
                (readerLoansMap.get(selectedReader.id) || []).map((l) => (
                  <div
                    key={l.id}
                    className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-[13px] font-semibold text-on-surface">{l.bookTitle}</div>
                      <div className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                        Retirada: {l.checkoutDate} • Prazo: {l.dueDate}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface-container-highest text-on-surface">
                      {l.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Reader Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden">
            <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-on-surface">Cadastrar Novo Leitor</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Matrícula / Registro *
                </label>
                <input
                  type="text"
                  required
                  value={registration}
                  onChange={(e) => setRegistration(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container font-mono text-[12px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Vínculo
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ReaderCategory)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="Estudante">Estudante</option>
                  <option value="Docente">Docente</option>
                  <option value="Pesquisador">Pesquisador</option>
                  <option value="Comunidade">Comunidade</option>
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  E-mail Institucional *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Telefone
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Curso / Departamento
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Ex: Engenharia de Software"
                  className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2 border-t border-surface-container">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-xl bg-surface-container text-on-surface text-[13px] font-medium hover:bg-surface-container-high"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-medium hover:bg-primary-container shadow-sm"
                >
                  Salvar Leitor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
