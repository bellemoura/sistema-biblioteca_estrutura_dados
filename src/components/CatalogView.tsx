import React, { useMemo, useState } from 'react';
import { FIFOQueue, normalizeIsbn } from '../structures/dataStructures';
import { Book, BookCategory, Loan, Reservation } from '../types/library';
import { downloadCsvFile, formatNumberPtBr } from '../utils/libraryUtils';

interface CatalogViewProps {
  books: Book[];
  bookByIsbn: Map<string, Book>;
  loansByBookId: Map<string, Loan[]>;
  reservationQueuesByBookId: Map<string, FIFOQueue<Reservation>>;
  onAddBook: (book: Omit<Book, 'id' | 'timesBorrowed'>) => Promise<boolean> | boolean | void;
  onUpdateBook: (book: Book) => Promise<boolean> | boolean | void;
  onDeleteBook: (bookId: string) => Promise<boolean> | boolean | void;
  onQuickLoanBook: (bookId: string) => void;
  onQuickReserveBook: (bookId: string) => void;
}

const CATEGORIES: ('Todos' | BookCategory)[] = [
  'Todos',
  'Ficção Científica',
  'Literatura Brasileira',
  'Tecnologia & TI',
  'História & Biografias',
  'Autoajuda & Gestão',
];

export const CatalogView: React.FC<CatalogViewProps> = ({
  books,
  bookByIsbn,
  loansByBookId,
  reservationQueuesByBookId,
  onAddBook,
  onUpdateBook,
  onDeleteBook,
  onQuickLoanBook,
  onQuickReserveBook,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'Todos' | BookCategory>('Todos');
  const [availabilityFilter, setAvailabilityFilter] = useState<'Todos' | 'Disponível' | 'Esgotado'>('Todos');

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Consult / Detail modal
  const [consultBook, setConsultBook] = useState<Book | null>(null);

  // Delete confirmation modal
  const [bookToDelete, setBookToDelete] = useState<Book | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [publisher, setPublisher] = useState('');
  const [year, setYear] = useState(2024);
  const [category, setCategory] = useState<BookCategory>('Tecnologia & TI');
  const [shelfLocation, setShelfLocation] = useState('Setor C • Estante 01');
  const [totalCopies, setTotalCopies] = useState(4);
  const [rfidTag, setRfidTag] = useState('');

  // Exact O(1) lookup by ISBN via Map when user types a normalized ISBN
  const exactIsbnMatch = useMemo(() => {
    const normalized = normalizeIsbn(search);
    if (normalized.length >= 10) {
      return bookByIsbn.get(normalized);
    }
    return undefined;
  }, [search, bookByIsbn]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const normQ = normalizeIsbn(search);
    return books.filter((b) => {
      const matchesCat = selectedCategory === 'Todos' || b.category === selectedCategory;
      const matchesAvail =
        availabilityFilter === 'Todos' ||
        (availabilityFilter === 'Disponível' && b.availableCopies > 0) ||
        (availabilityFilter === 'Esgotado' && b.availableCopies === 0);
      const matchesQuery =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        (normQ.length > 0 && normalizeIsbn(b.isbn).includes(normQ)) ||
        b.rfidTag.toLowerCase().includes(q);
      return matchesCat && matchesAvail && matchesQuery;
    });
  }, [books, search, selectedCategory, availabilityFilter]);

  const stats = useMemo(() => {
    const totalTitles = books.length;
    const totalCopiesCount = books.reduce((acc, b) => acc + b.totalCopies, 0);
    const availableCopiesCount = books.reduce((acc, b) => acc + b.availableCopies, 0);
    const lowStock = books.filter((b) => b.availableCopies <= 2).length;
    return { totalTitles, totalCopiesCount, availableCopiesCount, lowStock };
  }, [books]);

  const openCreateModal = () => {
    setEditingBook(null);
    setFormError(null);
    setTitle('');
    setSubtitle('');
    setAuthor('');
    setIsbn('978-85-');
    setPublisher('');
    setYear(2024);
    setCategory('Tecnologia & TI');
    setShelfLocation('Setor C • Estante 01');
    setTotalCopies(4);
    setRfidTag(`RFID-${String(Math.floor(100000 + Math.random() * 899999))}`);
    setModalOpen(true);
  };

  const openEditModal = (book: Book) => {
    setEditingBook(book);
    setFormError(null);
    setTitle(book.title);
    setSubtitle(book.subtitle || '');
    setAuthor(book.author);
    setIsbn(book.isbn);
    setPublisher(book.publisher);
    setYear(book.year);
    setCategory(book.category);
    setShelfLocation(book.shelfLocation);
    setTotalCopies(book.totalCopies);
    setRfidTag(book.rfidTag);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim() || !author.trim() || !isbn.trim()) {
      setFormError('Preencha título, autor e ISBN.');
      return;
    }

    const normNewIsbn = normalizeIsbn(isbn);
    const existingByIsbn = bookByIsbn.get(normNewIsbn);
    if (existingByIsbn && (!editingBook || existingByIsbn.id !== editingBook.id)) {
      setFormError(`Já existe uma obra cadastrada com este ISBN (${existingByIsbn.title}).`);
      return;
    }

    setSubmitting(true);
    try {
      let ok: boolean | void = true;
      if (editingBook) {
        const borrowedNow = (loansByBookId.get(editingBook.id) || []).filter(
          (l) => l.status !== 'Devolvido'
        ).length;
        if (totalCopies < borrowedNow) {
          setFormError(
            `Não é possível reduzir o total para ${totalCopies}: há ${borrowedNow} exemplar(es) emprestado(s) no momento.`
          );
          return;
        }
        const delta = totalCopies - editingBook.totalCopies;
        const updatedAvailable = Math.max(0, editingBook.availableCopies + delta);
        ok = await onUpdateBook({
          ...editingBook,
          title: title.trim(),
          subtitle: subtitle.trim() || undefined,
          author: author.trim(),
          isbn: isbn.trim(),
          publisher: publisher.trim() || 'Editora Padrão',
          year: Number(year) || 2024,
          category,
          shelfLocation: shelfLocation.trim(),
          totalCopies,
          availableCopies: updatedAvailable,
          rfidTag: rfidTag.trim(),
        });
      } else {
        ok = await onAddBook({
          title: title.trim(),
          subtitle: subtitle.trim() || undefined,
          author: author.trim(),
          isbn: isbn.trim(),
          publisher: publisher.trim() || 'Editora Padrão',
          year: Number(year) || 2024,
          category,
          shelfLocation: shelfLocation.trim(),
          totalCopies: Math.max(1, totalCopies),
          availableCopies: Math.max(1, totalCopies),
          rfidTag: rfidTag.trim() || `RFID-${Date.now().toString().slice(-6)}`,
        });
      }
      if (ok !== false) {
        setModalOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCatalog = () => {
    downloadCsvFile(
      'acervo_biblioteca_facil.csv',
      ['ISBN', 'Título', 'Autor', 'Categoria', 'Localização', 'RFID', 'Disponíveis', 'Total'],
      filteredBooks.map((b) => [
        b.isbn,
        b.title,
        b.author,
        b.category,
        b.shelfLocation,
        b.rfidTag,
        b.availableCopies,
        b.totalCopies,
      ])
    );
  };

  const activeLoansForDeleteTarget = bookToDelete
    ? (loansByBookId.get(bookToDelete.id) || []).filter((l) => l.status !== 'Devolvido')
    : [];

  return (
    <div className="flex flex-col w-full gap-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-mono text-[11px] font-semibold tracking-wider uppercase">
            Catálogo Bibliográfico
          </span>
          <h1 className="text-[28px] leading-[36px] font-bold text-on-surface tracking-tight mt-1">
            Gestão do Acervo
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            Cadastre, consulte, edite e exclua obras, com controle de exemplares e fila de reservas FIFO.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCatalog}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-lowest text-on-surface text-[13px] font-medium hover:bg-surface-container shadow-sm transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">file_download</span>
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-medium hover:bg-primary-container shadow-md transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>Cadastrar Livro</span>
          </button>
        </div>
      </div>

      {/* Quick Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Títulos Catalogados
          </span>
          <div className="text-[24px] font-bold text-on-surface mt-1 tabular-nums">
            {formatNumberPtBr(stats.totalTitles)}
          </div>
          <span className="text-[12px] text-outline">Obras distintas no sistema</span>
        </div>
        <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Exemplares no Lote
          </span>
          <div className="text-[24px] font-bold text-primary mt-1 tabular-nums">
            {formatNumberPtBr(stats.totalCopiesCount)}
          </div>
          <span className="text-[12px] text-outline">Unidades registradas</span>
        </div>
        <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Disponíveis na Estante
          </span>
          <div className="text-[24px] font-bold text-secondary mt-1 tabular-nums">
            {formatNumberPtBr(stats.availableCopiesCount)}
          </div>
          <span className="text-[12px] text-outline">Prontos para retirada</span>
        </div>
        <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-error">
            Baixa Disponibilidade
          </span>
          <div className="text-[24px] font-bold text-error mt-1 tabular-nums">
            {formatNumberPtBr(stats.lowStock)}
          </div>
          <span className="text-[12px] text-outline">Com 2 ou menos cópias</span>
        </div>
      </div>

      {/* Filters & Table Card */}
      <div className="p-5 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Search & Availability */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:w-64">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[16px]">
                search
              </span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Título, autor, ISBN ou RFID..."
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-surface-container text-[12px] text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <select
              value={availabilityFilter}
              onChange={(e) =>
                setAvailabilityFilter(e.target.value as 'Todos' | 'Disponível' | 'Esgotado')
              }
              aria-label="Filtrar por disponibilidade"
              className="h-9 px-3 rounded-lg bg-surface-container text-[12px] font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="Todos">Todas disponibilidades</option>
              <option value="Disponível">Disponível</option>
              <option value="Esgotado">Sem exemplares</option>
            </select>
          </div>
        </div>

        {exactIsbnMatch && (
          <div className="p-3 rounded-xl bg-primary-fixed/40 border border-primary/20 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[12px] text-on-primary-fixed">
              <span className="material-symbols-outlined text-[18px] text-primary">qr_code_scanner</span>
              <span>
                Correspondência exata por ISBN: <strong>{exactIsbnMatch.title}</strong> ({exactIsbnMatch.availableCopies}/{exactIsbnMatch.totalCopies} disponíveis)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setConsultBook(exactIsbnMatch)}
              className="px-3 py-1 rounded-lg bg-primary text-on-primary text-[11px] font-semibold"
            >
              Consultar Ficha
            </button>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3 rounded-l-lg font-semibold">Obra / Autor</th>
                <th className="py-2.5 px-3 font-semibold">ISBN &amp; RFID</th>
                <th className="py-2.5 px-3 font-semibold">Categoria</th>
                <th className="py-2.5 px-3 font-semibold">Localização</th>
                <th className="py-2.5 px-3 font-semibold text-center">Exemplares / Fila</th>
                <th className="py-2.5 px-3 font-semibold text-right rounded-r-lg">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {filteredBooks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[13px] text-on-surface-variant">
                    Nenhum livro encontrado com os critérios informados.
                  </td>
                </tr>
              ) : (
                filteredBooks.map((book) => {
                  const isAvailable = book.availableCopies > 0;
                  const queueSize = reservationQueuesByBookId.get(book.id)?.size || 0;
                  return (
                    <tr key={book.id} className="hover:bg-surface-container-low/60 transition-colors">
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setConsultBook(book)}
                          className="text-left flex flex-col group"
                        >
                          <span className="text-[14px] font-semibold text-on-surface group-hover:text-primary transition-colors">
                            {book.title}
                          </span>
                          <span className="text-[12px] text-on-surface-variant">
                            {book.author} • {book.publisher} ({book.year})
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col font-mono text-[11px]">
                          <span className="text-on-surface">{book.isbn}</span>
                          <span className="text-outline">{book.rfidTag}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[12px] text-on-surface-variant">
                        {book.category}
                      </td>
                      <td className="py-3 px-3 text-[12px] font-medium text-on-surface">
                        {book.shelfLocation}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums ${
                              isAvailable
                                ? book.availableCopies <= 2
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                                : 'bg-error-container text-on-error-container'
                            }`}
                          >
                            {book.availableCopies}/{book.totalCopies} disp.
                          </span>
                          {queueSize > 0 && (
                            <span className="text-[11px] font-medium text-primary tabular-nums">
                              {queueSize} na fila FIFO
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isAvailable ? (
                            <button
                              type="button"
                              onClick={() => onQuickLoanBook(book.id)}
                              className="px-2.5 py-1 rounded-lg bg-primary-fixed text-on-primary-fixed text-[11px] font-semibold hover:bg-primary hover:text-on-primary transition-colors whitespace-nowrap"
                            >
                              Emprestar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onQuickReserveBook(book.id)}
                              className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-semibold hover:bg-amber-200 transition-colors whitespace-nowrap"
                            >
                              Reservar (FIFO)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConsultBook(book)}
                            className="p-1.5 rounded-lg bg-surface-container text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors"
                            title="Consultar ficha e fila de reservas"
                            aria-label={`Consultar ${book.title}`}
                          >
                            <span className="material-symbols-outlined text-[16px]">visibility</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(book)}
                            className="p-1.5 rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
                            title="Editar obra"
                            aria-label={`Editar ${book.title}`}
                          >
                            <span className="material-symbols-outlined text-[16px]">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBookToDelete(book)}
                            className="p-1.5 rounded-lg bg-surface-container text-on-surface-variant hover:text-error hover:bg-error-container/60 transition-colors"
                            title="Excluir obra"
                            aria-label={`Excluir ${book.title}`}
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Book Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-modal-title"
        >
          <div className="w-full max-w-xl rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden">
            <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
              <h2 id="book-modal-title" className="text-[16px] font-semibold text-on-surface">
                {editingBook ? 'Editar Registro do Acervo' : 'Cadastrar Novo Livro no Acervo'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
                aria-label="Fechar janela"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {formError && (
                <div className="sm:col-span-2 p-3 rounded-xl bg-error-container text-on-error-container text-[12px] font-medium">
                  {formError}
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Título da Obra *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  placeholder="Ex: O Nome do Vento"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Autor Principal *
                </label>
                <input
                  type="text"
                  required
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  ISBN *
                </label>
                <input
                  type="text"
                  required
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container font-mono text-[12px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Categoria
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BookCategory)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {CATEGORIES.filter((c) => c !== 'Todos').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Localização Física
                </label>
                <input
                  type="text"
                  value={shelfLocation}
                  onChange={(e) => setShelfLocation(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Editora &amp; Ano
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    placeholder="Editora"
                    className="flex-1 h-9 px-3 rounded-lg bg-surface-container text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-20 h-9 px-2 rounded-lg bg-surface-container font-mono text-[12px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-on-surface-variant mb-1">
                  Exemplares &amp; RFID
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={totalCopies}
                    onChange={(e) => setTotalCopies(Number(e.target.value))}
                    className="w-20 h-9 px-2 rounded-lg bg-surface-container font-mono text-[12px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <input
                    type="text"
                    value={rfidTag}
                    onChange={(e) => setRfidTag(e.target.value)}
                    placeholder="RFID-000000"
                    className="flex-1 h-9 px-3 rounded-lg bg-surface-container font-mono text-[12px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2 border-t border-surface-container">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-surface-container text-on-surface text-[13px] font-medium hover:bg-surface-container-high"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-medium hover:bg-primary-container shadow-sm disabled:opacity-60"
                >
                  {submitting
                    ? 'Salvando...'
                    : editingBook
                    ? 'Salvar Alterações'
                    : 'Cadastrar Obra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Book Consultation / Detail Modal */}
      {consultBook && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden">
            <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
              <div>
                <span className="text-[11px] font-mono font-semibold text-primary uppercase">
                  Ficha Catalográfica
                </span>
                <h2 className="text-[17px] font-bold text-on-surface">{consultBook.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setConsultBook(null)}
                className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="p-6 flex flex-col gap-5 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[12px]">
                <div className="p-3 rounded-xl bg-surface-container-low">
                  <div className="text-outline">Autor</div>
                  <div className="font-semibold text-on-surface mt-0.5">{consultBook.author}</div>
                </div>
                <div className="p-3 rounded-xl bg-surface-container-low">
                  <div className="text-outline">ISBN</div>
                  <div className="font-mono font-semibold text-on-surface mt-0.5">{consultBook.isbn}</div>
                </div>
                <div className="p-3 rounded-xl bg-surface-container-low">
                  <div className="text-outline">Localização</div>
                  <div className="font-semibold text-on-surface mt-0.5">{consultBook.shelfLocation}</div>
                </div>
                <div className="p-3 rounded-xl bg-surface-container-low">
                  <div className="text-outline">Editora / Ano</div>
                  <div className="font-semibold text-on-surface mt-0.5">
                    {consultBook.publisher} ({consultBook.year})
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-surface-container-low">
                  <div className="text-outline">Disponibilidade</div>
                  <div className="font-mono font-semibold text-primary mt-0.5 tabular-nums">
                    {consultBook.availableCopies} de {consultBook.totalCopies} exemplares
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-surface-container-low">
                  <div className="text-outline">RFID / Empréstimos</div>
                  <div className="font-mono font-semibold text-on-surface mt-0.5 tabular-nums">
                    {consultBook.rfidTag} • {consultBook.timesBorrowed}x
                  </div>
                </div>
              </div>

              {/* Active Loans for this book */}
              <div>
                <h3 className="text-[13px] font-semibold text-on-surface mb-2">
                  Empréstimos em Curso Desta Obra
                </h3>
                {((loansByBookId.get(consultBook.id) || []).filter((l) => l.status !== 'Devolvido')).length ===
                0 ? (
                  <p className="text-[12px] text-outline">
                    Nenhum exemplar desta obra está emprestado no momento.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {(loansByBookId.get(consultBook.id) || [])
                      .filter((l) => l.status !== 'Devolvido')
                      .map((l) => (
                        <div
                          key={l.id}
                          className="p-2.5 rounded-xl bg-surface-container-low flex items-center justify-between text-[12px]"
                        >
                          <span>
                            <strong>{l.readerName}</strong> ({l.readerRegistration})
                          </span>
                          <span className="font-mono text-on-surface-variant tabular-nums">
                            Prazo: {l.dueDate} • {l.status}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* FIFO Queue for this book */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[13px] font-semibold text-on-surface">
                    Fila de Reservas (Ordem FIFO)
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const id = consultBook.id;
                      setConsultBook(null);
                      onQuickReserveBook(id);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-primary-fixed text-on-primary-fixed text-[11px] font-semibold hover:bg-primary hover:text-on-primary transition-colors"
                  >
                    + Entrar na Fila FIFO
                  </button>
                </div>

                {(reservationQueuesByBookId.get(consultBook.id)?.toArray() || []).length === 0 ? (
                  <p className="text-[12px] text-outline">
                    Fila de espera vazia para esta obra.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {(reservationQueuesByBookId.get(consultBook.id)?.toArray() || []).map(
                      (res, index) => (
                        <div
                          key={res.id}
                          className="p-2.5 rounded-xl bg-surface-container-low flex items-center justify-between text-[12px]"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-primary text-on-primary font-mono text-[11px] font-bold flex items-center justify-center">
                              {index + 1}º
                            </span>
                            <div>
                              <div className="font-semibold text-on-surface">{res.readerName}</div>
                              <div className="text-[11px] text-outline font-mono">
                                {res.readerRegistration} • Entrada: {res.createdAt}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              res.status === 'Aguardando Retirada'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-surface-container-highest text-on-surface-variant'
                            }`}
                          >
                            {res.status}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-surface-container">
                {consultBook.availableCopies > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = consultBook.id;
                      setConsultBook(null);
                      onQuickLoanBook(id);
                    }}
                    className="px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-semibold"
                  >
                    Emprestar Exemplar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConsultBook(null)}
                  className="px-4 py-2 rounded-xl bg-surface-container text-on-surface text-[13px] font-medium"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {bookToDelete && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-surface-container-lowest shadow-xl border border-outline-variant/30 overflow-hidden">
            <div className="px-6 py-4 bg-error-container/40 border-b border-surface-container flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-error">Excluir Obra do Acervo</h2>
              <button
                type="button"
                onClick={() => setBookToDelete(null)}
                className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-6 flex flex-col gap-4">
              {activeLoansForDeleteTarget.length > 0 ? (
                <div className="p-3 rounded-xl bg-error-container text-on-error-container text-[13px]">
                  Não é possível excluir <strong>{bookToDelete.title}</strong> porque existem{' '}
                  <strong>{activeLoansForDeleteTarget.length}</strong> empréstimo(s) ativo(s) vinculados a esta obra. Registre todas as devoluções antes de remover o título.
                </div>
              ) : (
                <p className="text-[13px] text-on-surface-variant">
                  Tem certeza que deseja excluir permanentemente{' '}
                  <strong className="text-on-surface">{bookToDelete.title}</strong> (ISBN{' '}
                  <span className="font-mono">{bookToDelete.isbn}</span>) do catálogo?
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBookToDelete(null)}
                  className="px-4 py-2 rounded-xl bg-surface-container text-on-surface text-[13px] font-medium"
                >
                  Cancelar
                </button>
                {activeLoansForDeleteTarget.length === 0 && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        const ok = await onDeleteBook(bookToDelete.id);
                        if (ok !== false) setBookToDelete(null);
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-error text-on-error text-[13px] font-semibold hover:opacity-95 disabled:opacity-60"
                  >
                    {submitting ? 'Excluindo...' : 'Confirmar Exclusão'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
