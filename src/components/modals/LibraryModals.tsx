import React, { useMemo, useState } from 'react';
import { FIFOQueue } from '../../structures/dataStructures';
import {
  AcquisitionSuggestion,
  Book,
  BookCategory,
  Loan,
  NavSection,
  Reader,
  Reservation,
} from '../../types/library';
import { formatCurrencyPtBr } from '../../utils/libraryUtils';

/* ---------------- NEW LOAN / FIFO RESERVATION MODAL ---------------- */
interface NewLoanModalProps {
  open: boolean;
  onClose: () => void;
  books: Book[];
  readers: Reader[];
  booksById: Map<string, Book>;
  loansByReaderId: Map<string, Loan[]>;
  reservationQueuesByBookId: Map<string, FIFOQueue<Reservation>>;
  maxSimultaneousLoans: number;
  initialBookId?: string;
  initialReaderId?: string;
  terminalId: string;
  onConfirmLoan: (payload: {
    readerId: string;
    bookId: string;
    durationDays: number;
    terminal: string;
  }) => void;
  onEnqueueReservation: (payload: { readerId: string; bookId: string }) => void;
}

export const NewLoanModal: React.FC<NewLoanModalProps> = ({
  open,
  onClose,
  books,
  readers,
  booksById,
  loansByReaderId,
  reservationQueuesByBookId,
  maxSimultaneousLoans,
  initialBookId,
  initialReaderId,
  terminalId,
  onConfirmLoan,
  onEnqueueReservation,
}) => {
  const [readerId, setReaderId] = useState(initialReaderId || readers[0]?.id || '');
  const [bookId, setBookId] = useState(initialBookId || books[0]?.id || '');
  const [durationDays, setDurationDays] = useState(14);

  React.useEffect(() => {
    if (open) {
      setReaderId(initialReaderId || readers[0]?.id || '');
      const firstAvail = books.find((b) => b.availableCopies > 0);
      setBookId(initialBookId || firstAvail?.id || books[0]?.id || '');
      setDurationDays(14);
    }
  }, [open, initialBookId, initialReaderId, readers, books]);

  if (!open) return null;

  const selectedBook = booksById.get(bookId);
  const readerActiveLoans = (loansByReaderId.get(readerId) || []).filter(
    (l) => l.status !== 'Devolvido'
  ).length;
  const readerOverdueCount = (loansByReaderId.get(readerId) || []).filter(
    (l) => l.status === 'Atrasado'
  ).length;
  const bookQueueSize = selectedBook
    ? reservationQueuesByBookId.get(selectedBook.id)?.size || 0
    : 0;
  const bookAvailable = (selectedBook?.availableCopies || 0) > 0;
  const reachedLoanLimit = readerActiveLoans >= maxSimultaneousLoans;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!readerId || !bookId || !selectedBook) return;
    if (bookAvailable) {
      if (reachedLoanLimit) return;
      onConfirmLoan({ readerId, bookId, durationDays, terminal: terminalId });
    } else {
      onEnqueueReservation({ readerId, bookId });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-loan-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden">
        <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">
              {bookAvailable ? 'add_circle' : 'queue'}
            </span>
            <h2 id="new-loan-title" className="text-[16px] font-semibold text-on-surface">
              {bookAvailable ? 'Registrar Novo Empréstimo' : 'Entrar na Fila de Reservas (FIFO)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
            aria-label="Fechar"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          <div>
            <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
              Selecionar Leitor *
            </label>
            <select
              required
              value={readerId}
              onChange={(e) => setReaderId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {readers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.registration}) — {r.category}
                </option>
              ))}
            </select>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-on-surface-variant">
              <span className="tabular-nums">
                Empréstimos ativos: <strong>{readerActiveLoans}</strong>/{maxSimultaneousLoans}
              </span>
              {readerOverdueCount > 0 && (
                <span className="text-error font-semibold">
                  Atenção: {readerOverdueCount} atraso(s) pendente(s)
                </span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
              Selecionar Obra *
            </label>
            <select
              required
              value={bookId}
              onChange={(e) => setBookId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} — {b.author} (
                  {b.availableCopies > 0
                    ? `${b.availableCopies} disp.`
                    : `0 disp. • Fila FIFO: ${reservationQueuesByBookId.get(b.id)?.size || 0}`}
                  )
                </option>
              ))}
            </select>
          </div>

          {!bookAvailable ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[12px] text-amber-900">
              Todos os exemplares desta obra estão emprestados ou retidos. O leitor será inserido na{' '}
              <strong>posição #{bookQueueSize + 1} da Fila FIFO</strong> e será avisado assim que
              houver devolução.
            </div>
          ) : (
            <div>
              <label className="block text-[12px] font-semibold text-on-surface-variant mb-1.5">
                Prazo de Devolução
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[7, 14, 21].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setDurationDays(days)}
                    className={`py-2 rounded-lg text-[13px] font-semibold transition-colors ${
                      durationDays === days
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    {days} dias
                  </button>
                ))}
              </div>
            </div>
          )}

          {bookAvailable && reachedLoanLimit && (
            <div className="p-3 rounded-xl bg-error-container text-on-error-container text-[12px] font-medium">
              Este leitor atingiu o limite máximo de {maxSimultaneousLoans} empréstimos simultâneos.
            </div>
          )}

          <div className="p-3 rounded-xl bg-surface-container-low text-[12px] text-on-surface-variant flex items-center justify-between">
            <span>Registro via:</span>
            <span className="font-mono font-semibold text-on-surface">{terminalId}</span>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-surface-container">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-surface-container text-on-surface text-[13px] font-medium hover:bg-surface-container-high"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={bookAvailable && reachedLoanLimit}
              className="px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-container shadow-sm disabled:opacity-50"
            >
              {bookAvailable ? 'Confirmar Retirada' : `Entrar na Fila (#${bookQueueSize + 1})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- NEW RESERVATION (FIFO) MODAL ---------------- */
interface NewReservationModalProps {
  open: boolean;
  onClose: () => void;
  books: Book[];
  readers: Reader[];
  reservationQueuesByBookId: Map<string, FIFOQueue<Reservation>>;
  initialBookId?: string;
  onEnqueueReservation: (payload: { readerId: string; bookId: string }) => void;
}

export const NewReservationModal: React.FC<NewReservationModalProps> = ({
  open,
  onClose,
  books,
  readers,
  reservationQueuesByBookId,
  initialBookId,
  onEnqueueReservation,
}) => {
  const [readerId, setReaderId] = useState(readers[0]?.id || '');
  const [bookId, setBookId] = useState(initialBookId || books[0]?.id || '');

  React.useEffect(() => {
    if (open) {
      setReaderId(readers[0]?.id || '');
      const unavailableFirst = books.find((b) => b.availableCopies === 0);
      setBookId(initialBookId || unavailableFirst?.id || books[0]?.id || '');
    }
  }, [open, initialBookId, readers, books]);

  if (!open) return null;

  const currentQueue = reservationQueuesByBookId.get(bookId);
  const queueItems = currentQueue?.toArray() || [];
  const alreadyInQueue = queueItems.some((r) => r.readerId === readerId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!readerId || !bookId || alreadyInQueue) return;
    onEnqueueReservation({ readerId, bookId });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden">
        <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">queue</span>
            <h2 className="text-[16px] font-semibold text-on-surface">
              Nova Reserva na Fila (Ordem FIFO)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          <div>
            <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
              Obra *
            </label>
            <select
              value={bookId}
              onChange={(e) => setBookId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.availableCopies}/{b.totalCopies} disp. • Fila:{' '}
                  {reservationQueuesByBookId.get(b.id)?.size || 0})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
              Leitor *
            </label>
            <select
              value={readerId}
              onChange={(e) => setReaderId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {readers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.registration})
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-xl bg-surface-container-low text-[12px] text-on-surface-variant">
            <div className="font-semibold text-on-surface mb-1">
              Fila FIFO Atual para esta Obra ({queueItems.length})
            </div>
            {queueItems.length === 0 ? (
              <span>Fila vazia — este leitor assumirá a posição #1.</span>
            ) : (
              <div className="flex flex-col gap-1">
                {queueItems.map((item, idx) => (
                  <div key={item.id} className="flex items-center justify-between text-[11px]">
                    <span>
                      <strong>{idx + 1}º</strong> {item.readerName}
                    </span>
                    <span className="font-mono text-outline">{item.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {alreadyInQueue && (
            <div className="p-3 rounded-xl bg-error-container text-on-error-container text-[12px] font-medium">
              Este leitor já está na fila de reserva desta obra.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-surface-container">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-surface-container text-on-surface text-[13px] font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={alreadyInQueue}
              className="px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-50"
            >
              Inserir na Fila (#{queueItems.length + 1})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- GLOBAL SEARCH (⌘K) MODAL ---------------- */
interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  query: string;
  onChangeQuery: (q: string) => void;
  books: Book[];
  readers: Reader[];
  loans: Loan[];
  onNavigate: (section: NavSection) => void;
  onQuickLoanBook: (bookId: string) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  query,
  onChangeQuery,
  books,
  readers,
  loans,
  onNavigate,
  onQuickLoanBook,
}) => {
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedBooks = books
      .filter(
        (b) =>
          !q ||
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.isbn.toLowerCase().includes(q)
      )
      .slice(0, 4);

    const matchedReaders = readers
      .filter(
        (r) =>
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.registration.toLowerCase().includes(q)
      )
      .slice(0, 3);

    const matchedLoans = loans
      .filter(
        (l) =>
          !q ||
          l.bookTitle.toLowerCase().includes(q) ||
          l.readerName.toLowerCase().includes(q)
      )
      .slice(0, 3);

    return { matchedBooks, matchedReaders, matchedLoans };
  }, [query, books, readers, loans]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Busca global"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-surface-container-lowest shadow-2xl border border-outline-variant/30 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-surface-container flex items-center gap-3">
          <span className="material-symbols-outlined text-primary text-[20px]">search</span>
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="Buscar livros, autores, ISBN, leitores ou empréstimos..."
            className="flex-1 text-[14px] text-on-surface bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded bg-surface-container text-[11px] font-mono text-on-surface-variant"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-4 flex flex-col gap-4">
          {/* Books */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Obras no Acervo
              </span>
              <button
                type="button"
                onClick={() => {
                  onNavigate('acervo');
                  onClose();
                }}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                Abrir Acervo →
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              {results.matchedBooks.length === 0 ? (
                <p className="text-[12px] text-outline py-1">Nenhuma obra correspondente.</p>
              ) : (
                results.matchedBooks.map((b) => (
                  <div
                    key={b.id}
                    className="p-2.5 rounded-xl bg-surface-container-low hover:bg-surface-container flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-on-surface truncate">
                        {b.title}
                      </div>
                      <div className="text-[11px] text-on-surface-variant">
                        {b.author} • {b.isbn} • {b.availableCopies}/{b.totalCopies} disp.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onQuickLoanBook(b.id);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-primary text-on-primary text-[11px] font-semibold shrink-0"
                    >
                      {b.availableCopies > 0 ? 'Emprestar' : 'Reservar (FIFO)'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Readers */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Leitores
              </span>
              <button
                type="button"
                onClick={() => {
                  onNavigate('leitores');
                  onClose();
                }}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                Ver Leitores →
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              {results.matchedReaders.length === 0 ? (
                <p className="text-[12px] text-outline py-1">Nenhum leitor correspondente.</p>
              ) : (
                results.matchedReaders.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onNavigate('leitores');
                      onClose();
                    }}
                    className="text-left p-2.5 rounded-xl bg-surface-container-low hover:bg-surface-container flex items-center justify-between"
                  >
                    <div>
                      <div className="text-[13px] font-semibold text-on-surface">{r.name}</div>
                      <div className="font-mono text-[11px] text-on-surface-variant">
                        {r.registration} • {r.department}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-primary">{r.category}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- RETENTION / FIFO RESERVATIONS MODAL ---------------- */
interface RetentionModalProps {
  open: boolean;
  onClose: () => void;
  reservationQueuesByBookId: Map<string, FIFOQueue<Reservation>>;
  onConfirmPickup: (id: string) => void;
  onReleaseReservation: (id: string) => void;
  onOpenNewReservation: () => void;
}

export const RetentionModal: React.FC<RetentionModalProps> = ({
  open,
  onClose,
  reservationQueuesByBookId,
  onConfirmPickup,
  onReleaseReservation,
  onOpenNewReservation,
}) => {
  if (!open) return null;

  const groupedQueues: { bookTitle: string; items: Reservation[] }[] = [];
  reservationQueuesByBookId.forEach((q) => {
    const arr = q.toArray();
    if (arr.length > 0) {
      groupedQueues.push({ bookTitle: arr[0].bookTitle, items: arr });
    }
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden">
        <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-on-surface">
              Lista de Retenção &amp; Fila de Reservas (FIFO)
            </h2>
            <p className="text-[12px] text-on-surface-variant">
              Atendimento estritamente por ordem de chegada — apenas o 1º da fila pode retirar o exemplar retido
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNewReservation();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-primary text-on-primary text-[11px] font-semibold"
            >
              + Nova Reserva
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        <div className="p-5 max-h-[65vh] overflow-y-auto flex flex-col gap-3">
          {groupedQueues.length === 0 ? (
            <p className="text-[13px] text-on-surface-variant py-6 text-center">
              Nenhuma reserva ativa na fila FIFO.
            </p>
          ) : (
            groupedQueues.map((group) => (
              <div
                key={group.bookTitle}
                className="p-3.5 rounded-xl bg-surface-container-low flex flex-col gap-2"
              >
                <div className="text-[13px] font-semibold text-on-surface border-b border-surface-container-high pb-1.5">
                  {group.bookTitle}
                </div>
                {group.items.map((res, idx) => {
                  const isFirst = idx === 0;
                  const canConfirm = isFirst && res.status === 'Aguardando Retirada';
                  return (
                    <div
                      key={res.id}
                      className="p-2.5 rounded-lg bg-surface-container-lowest flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-6 h-6 rounded-full font-mono text-[11px] font-bold flex items-center justify-center shrink-0 ${
                            isFirst
                              ? 'bg-primary text-on-primary'
                              : 'bg-surface-container-high text-on-surface-variant'
                          }`}
                        >
                          {idx + 1}º
                        </span>
                        <div>
                          <div className="text-[12px] font-semibold text-on-surface">
                            {res.readerName} ({res.readerRegistration})
                          </div>
                          <div className="text-[11px] text-outline">
                            {res.shelfCode} • Entrada: {res.createdAt}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {canConfirm ? (
                          <button
                            type="button"
                            onClick={() => onConfirmPickup(res.id)}
                            className="px-2.5 py-1 rounded-lg bg-primary text-on-primary text-[11px] font-semibold hover:bg-primary-container"
                          >
                            Confirmar Retirada
                          </button>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-container text-on-surface-variant">
                            {res.status}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onReleaseReservation(res.id)}
                          className="px-2.5 py-1 rounded-lg bg-error-container text-on-error-container text-[11px] font-semibold"
                        >
                          Liberar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------- ACQUISITIONS MODAL ---------------- */
interface AcquisitionsModalProps {
  open: boolean;
  onClose: () => void;
  acquisitions: AcquisitionSuggestion[];
  onToggleApproval: (id: string) => void;
  onAddSuggestion: (item: Omit<AcquisitionSuggestion, 'id' | 'status'>) => void;
}

export const AcquisitionsModal: React.FC<AcquisitionsModalProps> = ({
  open,
  onClose,
  acquisitions,
  onToggleApproval,
  onAddSuggestion,
}) => {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [price, setPrice] = useState(85);
  const [category, setCategory] = useState<BookCategory>('Tecnologia & TI');

  if (!open) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !author.trim()) return;
    onAddSuggestion({
      code: title.trim().slice(0, 2).toUpperCase(),
      badgeColorClass: 'bg-primary-fixed text-primary',
      title: title.trim(),
      author: author.trim(),
      requestsCount: 1,
      estimatedPrice: Number(price) || 85,
      category,
    });
    setTitle('');
    setAuthor('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden">
        <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-on-surface">
              Central de Compras &amp; Doações
            </h2>
            <p className="text-[12px] text-on-surface-variant">
              Priorize aquisições com base nos pedidos dos leitores
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4 max-h-[70vh] overflow-y-auto">
          <div className="flex flex-col gap-2.5">
            {acquisitions.map((item) => {
              const approved = item.status !== 'Pendente';
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-11 rounded flex items-center justify-center text-[11px] font-bold shrink-0 ${item.badgeColorClass}`}
                    >
                      {item.code}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-on-surface truncate">
                        {item.title}
                      </div>
                      <div className="text-[12px] text-on-surface-variant">
                        {item.author} • {item.requestsCount} pedidos •{' '}
                        {formatCurrencyPtBr(item.estimatedPrice)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleApproval(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 transition-colors ${
                      approved
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-primary text-on-primary hover:bg-primary-container'
                    }`}
                  >
                    {approved ? 'Aprovado' : 'Aprovar Compra'}
                  </button>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleAdd}
            className="p-4 rounded-xl bg-surface-container border border-outline-variant/20 grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <div className="sm:col-span-3 text-[12px] font-semibold text-on-surface">
              Registrar Nova Sugestão / Doação
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título da obra"
              className="h-9 px-3 rounded-lg bg-surface-container-lowest text-[12px] focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <input
              type="text"
              required
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Autor"
              className="h-9 px-3 rounded-lg bg-surface-container-lowest text-[12px] focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <div className="flex gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BookCategory)}
                className="flex-1 h-9 px-2 rounded-lg bg-surface-container-lowest text-[12px]"
              >
                <option value="Tecnologia & TI">Tecnologia &amp; TI</option>
                <option value="Literatura Brasileira">Literatura Brasileira</option>
                <option value="Ficção Científica">Ficção Científica</option>
                <option value="História & Biografias">História &amp; Biografias</option>
                <option value="Autoajuda & Gestão">Autoajuda &amp; Gestão</option>
              </select>
              <input
                type="number"
                min={1}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-16 h-9 px-2 rounded-lg bg-surface-container-lowest font-mono text-[12px]"
                title="Preço estimado (R$)"
              />
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary text-[12px] font-semibold"
              >
                Adicionar à Lista
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

/* ---------------- KEYBOARD SHORTCUTS MODAL ---------------- */
export const ShortcutsModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;

  const shortcuts = [
    { keys: '⌘K / Ctrl+K', desc: 'Abrir busca global no acervo, leitores e empréstimos' },
    { keys: 'Alt + N', desc: 'Abrir janela de Novo Empréstimo rápido' },
    {
      keys: 'Alt + 1..6',
      desc: 'Alternar entre Dashboard, Acervo, Empréstimos, Leitores, Relatórios e Configurações',
    },
    { keys: 'ESC', desc: 'Fechar modais e painéis abertos' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-on-surface">
            Atalhos de Teclado do Operador
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          {shortcuts.map((s) => (
            <div
              key={s.keys}
              className="flex items-center justify-between gap-3 py-1.5 border-b border-surface-container last:border-0"
            >
              <span className="text-[12px] text-on-surface-variant">{s.desc}</span>
              <kbd className="px-2 py-1 rounded bg-surface-container-high font-mono text-[11px] font-semibold text-on-surface shrink-0">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
