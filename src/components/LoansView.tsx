import React, { useMemo, useState } from 'react';
import { FIFOQueue } from '../structures/dataStructures';
import { Book, Loan, LoansFilterTab, LoanStatus, Reservation } from '../types/library';
import { downloadCsvFile } from '../utils/libraryUtils';
import { AvatarImage } from './SmartImage';

interface LoansViewProps {
  loans: Loan[];
  books: Book[];
  reservationQueuesByBookId: Map<string, FIFOQueue<Reservation>>;
  initialFilter: LoansFilterTab;
  onOpenNewLoan: () => void;
  onOpenNewReservation: () => void;
  onReturnLoan: (loanId: string) => void;
  onRenewLoan: (loanId: string) => void;
  onSendReminder: (loanId: string) => void;
  onConfirmReservationPickup: (reservationId: string) => void;
  onReleaseReservation: (reservationId: string) => void;
}

const STATUS_TABS: LoansFilterTab[] = [
  'Todos',
  'Retirado Hoje',
  'No Prazo',
  'Devolução Próxima',
  'Atrasado',
  'Devolvido',
  'Reservas FIFO',
];

export const LoansView: React.FC<LoansViewProps> = ({
  loans,
  books,
  reservationQueuesByBookId,
  initialFilter,
  onOpenNewLoan,
  onOpenNewReservation,
  onReturnLoan,
  onRenewLoan,
  onSendReminder,
  onConfirmReservationPickup,
  onReleaseReservation,
}) => {
  const [statusFilter, setStatusFilter] = useState<LoansFilterTab>(initialFilter);
  const [query, setQuery] = useState('');

  React.useEffect(() => {
    setStatusFilter(initialFilter);
  }, [initialFilter]);

  const filteredLoans = useMemo(() => {
    const q = query.trim().toLowerCase();
    return loans.filter((loan) => {
      const matchesStatus =
        statusFilter === 'Todos' ||
        statusFilter === 'Reservas FIFO' ||
        loan.status === statusFilter;
      const matchesQuery =
        !q ||
        loan.readerName.toLowerCase().includes(q) ||
        loan.readerRegistration.toLowerCase().includes(q) ||
        loan.bookTitle.toLowerCase().includes(q) ||
        loan.terminal.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [loans, statusFilter, query]);

  const queuedBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: { book: Book; queue: Reservation[] }[] = [];
    reservationQueuesByBookId.forEach((fifoQueue, bookId) => {
      const items = fifoQueue.toArray();
      if (items.length === 0) return;
      const book = books.find((b) => b.id === bookId);
      if (!book) return;
      const matchesQuery =
        !q ||
        book.title.toLowerCase().includes(q) ||
        items.some(
          (r) =>
            r.readerName.toLowerCase().includes(q) ||
            r.readerRegistration.toLowerCase().includes(q)
        );
      if (matchesQuery) {
        list.push({ book, queue: items });
      }
    });
    return list;
  }, [reservationQueuesByBookId, books, query]);

  const totalFifoQueued = useMemo(() => {
    let count = 0;
    reservationQueuesByBookId.forEach((q) => {
      count += q.size;
    });
    return count;
  }, [reservationQueuesByBookId]);

  const counts = useMemo(() => {
    return {
      active: loans.filter((l) => l.status !== 'Devolvido').length,
      dueSoon: loans.filter((l) => l.status === 'Devolução Próxima').length,
      overdue: loans.filter((l) => l.status === 'Atrasado').length,
      returned: loans.filter((l) => l.status === 'Devolvido').length,
    };
  }, [loans]);

  const getStatusClass = (status: LoanStatus) => {
    switch (status) {
      case 'Retirado Hoje':
        return 'bg-primary-fixed text-on-primary-fixed';
      case 'Devolução Próxima':
        return 'bg-error-container text-on-error-container';
      case 'Atrasado':
        return 'bg-error text-on-error';
      case 'Devolvido':
        return 'bg-surface-container-high text-on-surface-variant';
      case 'No Prazo':
      default:
        return 'bg-emerald-100 text-emerald-800';
    }
  };

  const handleExportLoans = () => {
    downloadCsvFile(
      'emprestimos_biblioteca_facil.csv',
      ['Leitor', 'Matrícula', 'Livro', 'Retirada', 'Prazo', 'Devolução', 'Terminal', 'Status'],
      filteredLoans.map((l) => [
        l.readerName,
        l.readerRegistration,
        l.bookTitle,
        l.checkoutDate,
        l.dueDate,
        l.returnDate || '-',
        l.terminal,
        l.status,
      ])
    );
  };

  return (
    <div className="flex flex-col w-full gap-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-mono text-[11px] font-semibold tracking-wider uppercase">
            Circulação &amp; Fila FIFO
          </span>
          <h1 className="text-[28px] leading-[36px] font-bold text-on-surface tracking-tight mt-1">
            Controle de Empréstimos e Reservas
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            Registre empréstimos, baixas de devolução e atenda reservas na ordem estrita de chegada (FIFO).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportLoans}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-lowest text-on-surface text-[13px] font-medium hover:bg-surface-container shadow-sm transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">file_download</span>
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewReservation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-lowest text-primary text-[13px] font-semibold hover:bg-surface-container shadow-sm transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">queue</span>
            <span>Nova Reserva (FIFO)</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewLoan}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-medium hover:bg-primary-container shadow-md transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>Novo Empréstimo</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Em Circulação
          </span>
          <div className="text-[24px] font-bold text-primary mt-1 tabular-nums">{counts.active}</div>
          <span className="text-[12px] text-outline">Empréstimos em aberto</span>
        </div>
        <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Vencimento Próximo
          </span>
          <div className="text-[24px] font-bold text-amber-700 mt-1 tabular-nums">
            {counts.dueSoon}
          </div>
          <span className="text-[12px] text-outline">Expiram nas próximas 48h</span>
        </div>
        <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-error">
            Em Atraso
          </span>
          <div className="text-[24px] font-bold text-error mt-1 tabular-nums">{counts.overdue}</div>
          <span className="text-[12px] text-outline">Pendentes de notificação</span>
        </div>
        <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            Fila de Reservas (FIFO)
          </span>
          <div className="text-[24px] font-bold text-secondary mt-1 tabular-nums">
            {totalFifoQueued}
          </div>
          <span className="text-[12px] text-outline">Leitores aguardando ordem</span>
        </div>
      </div>

      {/* Main Card */}
      <div className="p-5 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  <span>{tab}</span>
                  {tab === 'Reservas FIFO' && totalFifoQueued > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded font-mono text-[10px] font-bold ${
                        active ? 'bg-on-primary/20 text-on-primary' : 'bg-primary-fixed text-primary'
                      }`}
                    >
                      {totalFifoQueued}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-64">
            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
              search
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar leitor, livro ou terminal..."
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-surface-container text-[12px] text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        {statusFilter === 'Reservas FIFO' ? (
          <div className="flex flex-col gap-4">
            {queuedBooks.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-on-surface-variant">
                Nenhuma reserva ativa na fila FIFO no momento.
              </div>
            ) : (
              queuedBooks.map(({ book, queue }) => (
                <div
                  key={book.id}
                  className="p-4 rounded-xl bg-surface-container-low border border-surface-container-high flex flex-col gap-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-surface-container-high">
                    <div>
                      <h3 className="text-[14px] font-semibold text-on-surface">{book.title}</h3>
                      <p className="text-[12px] text-on-surface-variant">
                        {book.author} • ISBN {book.isbn} • {book.availableCopies}/{book.totalCopies}{' '}
                        disponíveis na estante
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-primary-fixed text-on-primary-fixed font-mono text-[11px] font-semibold w-fit">
                      Fila FIFO: {queue.length} leitor(es)
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    {queue.map((res, idx) => {
                      const isFirst = idx === 0;
                      const readyForPickup = isFirst && res.status === 'Aguardando Retirada';
                      return (
                        <div
                          key={res.id}
                          className="p-3 rounded-xl bg-surface-container-lowest flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-7 h-7 rounded-full font-mono text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                isFirst
                                  ? 'bg-primary text-on-primary'
                                  : 'bg-surface-container-high text-on-surface-variant'
                              }`}
                            >
                              {idx + 1}º
                            </span>
                            <div>
                              <div className="text-[13px] font-semibold text-on-surface">
                                {res.readerName}{' '}
                                <span className="font-mono text-[11px] font-normal text-on-surface-variant">
                                  ({res.readerRegistration})
                                </span>
                              </div>
                              <div className="text-[11px] text-outline">
                                Entrada na fila: {res.createdAt} • {res.shelfCode} • Expira:{' '}
                                {res.expiresAt}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                readyForPickup
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-surface-container text-on-surface-variant'
                              }`}
                            >
                              {res.status}
                            </span>

                            {readyForPickup && (
                              <button
                                type="button"
                                onClick={() => onConfirmReservationPickup(res.id)}
                                className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-[11px] font-semibold hover:bg-primary-container transition-colors"
                              >
                                Atender (Gerar Empréstimo)
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onReleaseReservation(res.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-error-container/70 text-on-error-container text-[11px] font-semibold hover:bg-error-container transition-colors"
                            >
                              Cancelar / Liberar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3 rounded-l-lg font-semibold">Leitor / Matrícula</th>
                  <th className="py-2.5 px-3 font-semibold">Título do Livro</th>
                  <th className="py-2.5 px-3 font-semibold">Retirada / Terminal</th>
                  <th className="py-2.5 px-3 font-semibold">Data Limite</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                  <th className="py-2.5 px-3 font-semibold text-right rounded-r-lg">Operações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {filteredLoans.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[13px] text-on-surface-variant">
                      Nenhum registro encontrado nesta categoria.
                    </td>
                  </tr>
                ) : (
                  filteredLoans.map((loan) => {
                    const isClosed = loan.status === 'Devolvido';
                    const isOverdue = loan.status === 'Atrasado';
                    return (
                      <tr key={loan.id} className="hover:bg-surface-container-low/60 transition-colors">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <AvatarImage
                              src={loan.readerAvatarUrl}
                              alt={loan.readerName}
                              initials={loan.readerInitials}
                              fallbackClassName={loan.readerInitialsColorClass}
                              className="w-8 h-8 rounded-full"
                            />
                            <div className="flex flex-col">
                              <span className="text-[13px] font-semibold text-on-surface">
                                {loan.readerName}
                              </span>
                              <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                                {loan.readerRegistration}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-col">
                            <span className="text-[14px] font-medium text-on-surface">
                              {loan.bookTitle}
                            </span>
                            <span className="text-[12px] text-outline">{loan.bookAuthor}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-col">
                            <span className="font-mono text-[12px] text-on-surface tabular-nums">
                              {loan.checkoutDate}
                            </span>
                            <span className="text-[11px] text-outline">{loan.terminal}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-col">
                            <span
                              className={`font-mono text-[12px] font-semibold tabular-nums ${
                                isOverdue || loan.status === 'Devolução Próxima'
                                  ? 'text-error'
                                  : 'text-on-surface'
                              }`}
                            >
                              {loan.dueDate}
                            </span>
                            {loan.returnDate ? (
                              <span className="text-[11px] text-emerald-700">
                                Devolvido em {loan.returnDate}
                              </span>
                            ) : (
                              <span className="text-[11px] text-outline tabular-nums">
                                {loan.renewalsCount} renovação(ões)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${getStatusClass(
                              loan.status
                            )}`}
                          >
                            {loan.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          {isClosed ? (
                            <span className="text-[12px] text-outline">Baixa concluída</span>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onReturnLoan(loan.id)}
                                className="px-2.5 py-1 rounded-lg bg-primary text-on-primary text-[11px] font-semibold hover:bg-primary-container transition-colors whitespace-nowrap"
                              >
                                Devolver
                              </button>
                              <button
                                type="button"
                                onClick={() => onRenewLoan(loan.id)}
                                className="px-2.5 py-1 rounded-lg bg-surface-container text-on-surface text-[11px] font-semibold hover:bg-surface-container-high transition-colors whitespace-nowrap"
                              >
                                +7 dias
                              </button>
                              {isOverdue && (
                                <button
                                  type="button"
                                  onClick={() => onSendReminder(loan.id)}
                                  disabled={loan.reminderSent}
                                  className="px-2.5 py-1 rounded-lg bg-error-container text-on-error-container text-[11px] font-semibold hover:opacity-90 disabled:opacity-50 transition-colors whitespace-nowrap"
                                >
                                  {loan.reminderSent ? 'Cobrado' : 'Cobrar'}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
