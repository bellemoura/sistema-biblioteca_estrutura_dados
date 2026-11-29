import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CatalogView } from './components/CatalogView';
import { DashboardView } from './components/DashboardView';
import { Header } from './components/Header';
import { LoansView } from './components/LoansView';
import {
  AcquisitionsModal,
  GlobalSearchModal,
  NewLoanModal,
  NewReservationModal,
  RetentionModal,
  ShortcutsModal,
} from './components/modals/LibraryModals';
import { ReadersView } from './components/ReadersView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { INITIAL_ACQUISITIONS, INITIAL_SETTINGS } from './data/initialData';
import {
  confirmReservationPickupInDb,
  createBookInDb,
  createLoanInDb,
  createReaderInDb,
  createReservationInDb,
  deleteBookInDb,
  fetchLibrarySnapshot,
  markLoanReminderInDb,
  releaseReservationInDb,
  renewLoanInDb,
  returnLoanInDb,
  seedInitialLibraryData,
  updateBookInDb,
} from './services/supabaseService';
import { buildLibraryIndexMaps, DoublyLinkedList, FIFOQueue } from './structures/dataStructures';
import {
  AcquisitionSuggestion,
  Book,
  LibraryNotification,
  LibrarySettings,
  Loan,
  LoansFilterTab,
  NavSection,
  Reader,
  Reservation,
  TimeRange,
} from './types/library';
import {
  addDaysToBrDate,
  buildTodayExpiryIso,
  downloadCsvFile,
  formatBrDate,
} from './utils/libraryUtils';
import { isSupabaseConfigured } from './utils/supabase';

const PREFS_STORAGE_KEY = 'biblioteca_facil_prefs_v1';
const SEED_DONE_KEY = 'biblioteca_facil_initial_seed_v1';

interface PersistedPrefs {
  acquisitions: AcquisitionSuggestion[];
  settings: LibrarySettings;
}

function loadPrefs(): PersistedPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedPrefs>;
      return {
        acquisitions: parsed.acquisitions || INITIAL_ACQUISITIONS,
        settings: parsed.settings ? { ...INITIAL_SETTINGS, ...parsed.settings } : INITIAL_SETTINGS,
      };
    }
  } catch {
    // Ignore storage access errors
  }
  return {
    acquisitions: INITIAL_ACQUISITIONS,
    settings: INITIAL_SETTINGS,
  };
}

export default function App() {
  const [initialPrefs] = useState<PersistedPrefs>(() => loadPrefs());

  // Estruturas de Dados: Listas Duplamente Encadeadas para Acervo, Leitores e Empréstimos
  const [booksList, setBooksList] = useState<DoublyLinkedList<Book>>(() => new DoublyLinkedList());
  const [readersList, setReadersList] = useState<DoublyLinkedList<Reader>>(
    () => new DoublyLinkedList()
  );
  const [loansList, setLoansList] = useState<DoublyLinkedList<Loan>>(() => new DoublyLinkedList());

  // Lista ordenada de reservas (alimenta as Filas FIFO por livro nos Mapas O(1))
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [acquisitions, setAcquisitions] = useState<AcquisitionSuggestion[]>(
    initialPrefs.acquisitions
  );
  const [settings, setSettings] = useState<LibrarySettings>(initialPrefs.settings);

  // Estado de sincronização com o Supabase
  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(isSupabaseConfigured);
  const [dbError, setDbError] = useState<string | null>(
    isSupabaseConfigured
      ? null
      : 'Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no arquivo .env para conectar ao banco de dados Supabase.'
  );

  // Notificações dinâmicas derivadas do banco + eventos em sessão
  const [sessionNotifications, setSessionNotifications] = useState<LibraryNotification[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(() => new Set());

  // Materialização das Listas para renderização reativa + Mapas de Indexação O(1) e Filas FIFO por livro
  const books = useMemo(() => booksList.toArray(), [booksList]);
  const readers = useMemo(() => readersList.toArray(), [readersList]);
  const loans = useMemo(() => loansList.toArray(), [loansList]);
  const indexMaps = useMemo(
    () => buildLibraryIndexMaps(booksList, readersList, loansList, reservations),
    [booksList, readersList, loansList, reservations]
  );

  const notifications = useMemo<LibraryNotification[]>(() => {
    const list: LibraryNotification[] = [...sessionNotifications];
    const readyReservations = reservations.filter((r) => r.status === 'Aguardando Retirada');
    if (readyReservations.length > 0) {
      list.push({
        id: 'nt-retention',
        title: `${readyReservations.length} Reserva(s) aguardando retirada`,
        description: `Exemplares retidos no balcão em ordem FIFO até às ${settings.reservationExpiryHour}.`,
        timeAgo: 'Agora',
        type: 'warning',
        read: readNotifIds.has('nt-retention'),
        targetSection: 'dashboard',
      });
    }
    const overdue = loans.filter((l) => l.status === 'Atrasado');
    if (overdue.length > 0) {
      list.push({
        id: 'nt-overdue',
        title: `${overdue.length} Empréstimo(s) em atraso`,
        description: overdue
          .slice(0, 2)
          .map((l) => l.readerName)
          .join(', ')
          .concat(overdue.length > 2 ? ' e outros.' : ' ultrapassou(aram) o prazo limite.'),
        timeAgo: 'Hoje',
        type: 'warning',
        read: readNotifIds.has('nt-overdue'),
        targetSection: 'emprestimos',
      });
    }
    return list.map((n) => ({ ...n, read: n.read || readNotifIds.has(n.id) }));
  }, [sessionNotifications, reservations, loans, settings.reservationExpiryHour, readNotifIds]);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [loansFilter, setLoansFilter] = useState<LoansFilterTab>('Todos');
  const [timeRange, setTimeRange] = useState<TimeRange>('hoje');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals
  const [newLoanOpen, setNewLoanOpen] = useState(false);
  const [newLoanBookId, setNewLoanBookId] = useState<string | undefined>(undefined);
  const [newLoanReaderId, setNewLoanReaderId] = useState<string | undefined>(undefined);
  const [newReservationOpen, setNewReservationOpen] = useState(false);
  const [newReservationBookId, setNewReservationBookId] = useState<string | undefined>(undefined);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [retentionModalOpen, setRetentionModalOpen] = useState(false);
  const [acquisitionsModalOpen, setAcquisitionsModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Carregamento inicial e recarga a partir do Supabase
  const loadFromSupabase = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setIsLoadingDb(false);
      setDbError(
        'Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no arquivo .env para conectar ao Supabase.'
      );
      return;
    }

    setIsLoadingDb(true);
    setDbError(null);
    try {
      let alreadySeeded = false;
      try {
        alreadySeeded = localStorage.getItem(SEED_DONE_KEY) === 'done';
      } catch {
        alreadySeeded = false;
      }

      if (!alreadySeeded) {
        const seedResult = await seedInitialLibraryData();
        try {
          localStorage.setItem(SEED_DONE_KEY, 'done');
        } catch {
          // Ignore storage access errors
        }
        if (seedResult.insertedBooks > 0 || seedResult.insertedReaders > 0) {
          showToast(
            `Dados iniciais cadastrados no Supabase: ${seedResult.insertedBooks} livro(s) e ${seedResult.insertedReaders} leitor(es).`
          );
        }
      }

      const snapshot = await fetchLibrarySnapshot();
      setBooksList(DoublyLinkedList.fromArray(snapshot.books));
      setReadersList(DoublyLinkedList.fromArray(snapshot.readers));
      setLoansList(DoublyLinkedList.fromArray(snapshot.loans));
      setReservations(snapshot.reservations);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Não foi possível carregar os dados do Supabase.';
      setDbError(message);
      showToast(message, 'error');
    } finally {
      setIsLoadingDb(false);
    }
  }, [showToast]);

  const handleSeedInitialData = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setDbError(null);
    try {
      const result = await seedInitialLibraryData();
      try {
        localStorage.setItem(SEED_DONE_KEY, 'done');
      } catch {
        // Ignore storage access errors
      }
      const snapshot = await fetchLibrarySnapshot();
      setBooksList(DoublyLinkedList.fromArray(snapshot.books));
      setReadersList(DoublyLinkedList.fromArray(snapshot.readers));
      setLoansList(DoublyLinkedList.fromArray(snapshot.loans));
      setReservations(snapshot.reservations);

      if (result.insertedBooks === 0 && result.insertedReaders === 0) {
        showToast('Todos os livros e leitores iniciais já estavam cadastrados no Supabase.');
      } else {
        showToast(
          `Dados iniciais inseridos: ${result.insertedBooks} livro(s) e ${result.insertedReaders} leitor(es).`
        );
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Erro ao inserir dados iniciais no Supabase.';
      showToast(message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadFromSupabase();
  }, [loadFromSupabase]);

  // Persiste apenas preferências de interface localmente
  useEffect(() => {
    try {
      const payload: PersistedPrefs = { acquisitions, settings };
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [acquisitions, settings]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setNewLoanBookId(undefined);
        setNewLoanReaderId(undefined);
        setNewLoanOpen(true);
      } else if (e.altKey && ['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        e.preventDefault();
        const sections: NavSection[] = [
          'dashboard',
          'acervo',
          'emprestimos',
          'leitores',
          'relatorios',
          'configuracoes',
        ];
        setActiveSection(sections[Number(e.key) - 1]);
      } else if (e.key === 'Escape') {
        setSearchModalOpen(false);
        setNewLoanOpen(false);
        setNewReservationOpen(false);
        setRetentionModalOpen(false);
        setAcquisitionsModalOpen(false);
        setShortcutsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleNavigate = (section: NavSection, statusFilter?: LoansFilterTab) => {
    if (statusFilter) {
      setLoansFilter(statusFilter);
    }
    setActiveSection(section);
  };

  const handleOpenNewLoan = (bookId?: string, readerId?: string) => {
    setNewLoanBookId(bookId);
    setNewLoanReaderId(readerId);
    setNewLoanOpen(true);
  };

  const handleOpenNewReservation = (bookId?: string) => {
    setNewReservationBookId(bookId);
    setNewReservationOpen(true);
  };

  const handleConfirmLoan = async ({
    readerId,
    bookId,
    durationDays,
    terminal,
  }: {
    readerId: string;
    bookId: string;
    durationDays: number;
    terminal: string;
  }) => {
    // Consulta O(1) via Mapas
    const reader = indexMaps.readersById.get(readerId);
    const book = indexMaps.booksById.get(bookId);
    if (!reader || !book) return;
    if (book.availableCopies <= 0) {
      showToast(`Não há exemplares disponíveis de "${book.title}" para empréstimo.`, 'error');
      return;
    }

    const checkoutDate = formatBrDate(new Date());
    const dueDate = addDaysToBrDate(checkoutDate, durationDays);

    try {
      const { loan: createdLoan, updatedBook } = await createLoanInDb({
        reader,
        book,
        checkoutDateBr: checkoutDate,
        dueDateBr: dueDate,
        terminal,
      });

      const nextLoans = DoublyLinkedList.fromArray(loans);
      nextLoans.prepend(createdLoan);
      setLoansList(nextLoans);

      const nextBooks = DoublyLinkedList.fromArray(books);
      nextBooks.updateWhere(
        (b) => b.id === book.id,
        () => updatedBook
      );
      setBooksList(nextBooks);

      showToast(`Empréstimo registrado: "${book.title}" para ${reader.name}.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao registrar empréstimo no Supabase.',
        'error'
      );
    }
  };

  const handleEnqueueReservation = async ({
    readerId,
    bookId,
  }: {
    readerId: string;
    bookId: string;
  }) => {
    const reader = indexMaps.readersById.get(readerId);
    const book = indexMaps.booksById.get(bookId);
    if (!reader || !book) return;

    const bookQueue = indexMaps.reservationQueuesByBookId.get(bookId) || new FIFOQueue<Reservation>();
    if (bookQueue.find((r) => r.readerId === readerId)) {
      showToast(`${reader.name} já está na fila de reserva de "${book.title}".`);
      return;
    }

    const canHoldNow = book.availableCopies > 0 && bookQueue.isEmpty();
    const newPosition = bookQueue.size + 1;
    const expiryIso = buildTodayExpiryIso(settings.reservationExpiryHour);

    try {
      const { reservation: newReservation, updatedBook } = await createReservationInDb({
        reader,
        book,
        canHoldNow,
        newPosition,
        expiryIso,
      });

      bookQueue.enqueue(newReservation);
      setReservations((prev) => [...prev, newReservation]);

      if (updatedBook) {
        const nextBooks = DoublyLinkedList.fromArray(books);
        nextBooks.updateWhere(
          (b) => b.id === book.id,
          () => updatedBook
        );
        setBooksList(nextBooks);
      }

      if (canHoldNow) {
        showToast(
          `Exemplar retido no balcão para ${reader.name} (1º da fila FIFO de "${book.title}").`
        );
      } else {
        showToast(
          `${reader.name} entrou na posição #${newPosition} da fila FIFO para "${book.title}".`
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao gravar reserva FIFO no Supabase.',
        'error'
      );
    }
  };

  const handleReturnLoan = async (loanId: string) => {
    const target = loansList.find((l) => l.id === loanId);
    if (!target || target.status === 'Devolvido') return;

    const returnDate = formatBrDate(new Date());
    const book = indexMaps.booksById.get(target.bookId);
    const bookQueue = indexMaps.reservationQueuesByBookId.get(target.bookId);
    const nextInFifo = bookQueue?.toArray().find((r) => r.status === 'Na Fila (FIFO)');
    const expiryIso = buildTodayExpiryIso(settings.reservationExpiryHour);

    try {
      const { updatedLoan, updatedBook, promotedReservation } = await returnLoanInDb({
        loan: target,
        book,
        returnDateBr: returnDate,
        nextInFifo,
        expiryIso,
      });

      const nextLoans = DoublyLinkedList.fromArray(loans);
      nextLoans.updateWhere(
        (l) => l.id === loanId,
        () => updatedLoan
      );
      setLoansList(nextLoans);

      if (promotedReservation) {
        setReservations((prev) =>
          prev.map((r) => (r.id === promotedReservation.id ? promotedReservation : r))
        );
        setSessionNotifications((prev) => [
          {
            id: `nt-${Date.now()}`,
            title: `Reserva FIFO liberada: ${promotedReservation.bookTitle}`,
            description: `Exemplar devolvido foi retido automaticamente para ${promotedReservation.readerName} (1º da fila).`,
            timeAgo: 'Agora',
            type: 'success',
            read: false,
            targetSection: 'emprestimos',
          },
          ...prev,
        ]);
        showToast(
          `Devolução registrada! Exemplar retido automaticamente na fila FIFO para ${promotedReservation.readerName}.`
        );
      } else if (updatedBook) {
        const nextBooks = DoublyLinkedList.fromArray(books);
        nextBooks.updateWhere(
          (b) => b.id === target.bookId,
          () => updatedBook
        );
        setBooksList(nextBooks);
        showToast(`Devolução registrada: "${target.bookTitle}" retornou à estante.`);
      } else {
        showToast(`Devolução registrada para "${target.bookTitle}".`);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao registrar devolução no Supabase.',
        'error'
      );
    }
  };

  const handleRenewLoan = async (loanId: string) => {
    const target = loansList.find((l) => l.id === loanId);
    if (!target || target.status === 'Devolvido') return;
    if (target.renewalsCount >= settings.maxRenewals) {
      showToast(`Limite máximo de ${settings.maxRenewals} renovações atingido para esta obra.`);
      return;
    }

    // Impede renovação caso haja leitores esperando na fila FIFO desta obra
    const queue = indexMaps.reservationQueuesByBookId.get(target.bookId);
    if (queue && !queue.isEmpty()) {
      showToast(
        `Renovação bloqueada: há ${queue.size} leitor(es) aguardando na fila FIFO por esta obra.`
      );
      return;
    }

    const newDueDate = addDaysToBrDate(target.dueDate, 7);

    try {
      const updatedLoan = await renewLoanInDb({
        loan: target,
        newDueDateBr: newDueDate,
        renewalsCount: target.renewalsCount + 1,
      });

      const nextLoans = DoublyLinkedList.fromArray(loans);
      nextLoans.updateWhere(
        (l) => l.id === loanId,
        () => updatedLoan
      );
      setLoansList(nextLoans);
      showToast(`Prazo prorrogado até ${updatedLoan.dueDate} para ${target.readerName}.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao renovar empréstimo no Supabase.',
        'error'
      );
    }
  };

  const handleSendReminder = async (loanId: string) => {
    const target = loansList.find((l) => l.id === loanId);
    if (!target) return;

    try {
      await markLoanReminderInDb(loanId);
      const nextLoans = DoublyLinkedList.fromArray(loans);
      nextLoans.updateWhere(
        (l) => l.id === loanId,
        (l) => ({ ...l, reminderSent: true })
      );
      setLoansList(nextLoans);
      showToast(`Aviso de cobrança registrado para ${target.readerName}.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao atualizar aviso de cobrança no Supabase.',
        'error'
      );
    }
  };

  const handleAddBook = async (bookData: Omit<Book, 'id' | 'timesBorrowed'>): Promise<boolean> => {
    try {
      const createdBook = await createBookInDb(bookData);
      const nextBooks = DoublyLinkedList.fromArray(books);
      nextBooks.prepend(createdBook);
      setBooksList(nextBooks);
      showToast(`Obra "${createdBook.title}" cadastrada no Supabase.`);
      return true;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao cadastrar livro no Supabase.',
        'error'
      );
      return false;
    }
  };

  const handleUpdateBook = async (updated: Book): Promise<boolean> => {
    try {
      const savedBook = await updateBookInDb(updated);
      const nextBooks = DoublyLinkedList.fromArray(books);
      nextBooks.updateWhere(
        (b) => b.id === savedBook.id,
        () => savedBook
      );
      setBooksList(nextBooks);
      showToast(`Registro de "${savedBook.title}" atualizado no Supabase.`);
      return true;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao atualizar livro no Supabase.',
        'error'
      );
      return false;
    }
  };

  const handleDeleteBook = async (bookId: string): Promise<boolean> => {
    const target = indexMaps.booksById.get(bookId);
    if (!target) return false;

    const activeLoans = (indexMaps.loansByBookId.get(bookId) || []).filter(
      (l) => l.status !== 'Devolvido'
    );
    if (activeLoans.length > 0) {
      showToast(`Exclusão bloqueada: "${target.title}" possui empréstimos ativos.`, 'error');
      return false;
    }

    try {
      await deleteBookInDb(bookId);
      const nextBooks = DoublyLinkedList.fromArray(books);
      nextBooks.removeWhere((b) => b.id === bookId);
      setBooksList(nextBooks);
      setReservations((prev) => prev.filter((r) => r.bookId !== bookId));
      showToast(`Obra "${target.title}" excluída do banco de dados.`);
      return true;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao excluir livro no Supabase.',
        'error'
      );
      return false;
    }
  };

  const handleAddReader = async (readerData: Omit<Reader, 'id'>): Promise<boolean> => {
    try {
      const createdReader = await createReaderInDb(readerData);
      const nextReaders = DoublyLinkedList.fromArray(readers);
      nextReaders.prepend(createdReader);
      setReadersList(nextReaders);
      showToast(`Leitor ${createdReader.name} cadastrado no Supabase.`);
      return true;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao cadastrar leitor no Supabase.',
        'error'
      );
      return false;
    }
  };

  const handleConfirmReservationPickup = async (resId: string) => {
    const target = reservations.find((r) => r.id === resId);
    if (!target) return;

    const bookQueue = indexMaps.reservationQueuesByBookId.get(target.bookId);
    const front = bookQueue?.peek();
    // Garante estritamente a ordem FIFO (apenas o 1º elemento da fila pode retirar)
    if (!front || front.id !== target.id) {
      showToast('Respeite a ordem FIFO: apenas o primeiro leitor da fila pode retirar.', 'error');
      return;
    }

    const reader = indexMaps.readersById.get(target.readerId);
    const book = indexMaps.booksById.get(target.bookId);
    const checkoutDateBr = formatBrDate(new Date());
    const duration =
      reader?.category === 'Docente'
        ? settings.defaultLoanDaysFaculty
        : settings.defaultLoanDaysStudent;
    const dueDateBr = addDaysToBrDate(checkoutDateBr, duration);

    try {
      const { updatedReservation, createdLoan, updatedBook } = await confirmReservationPickupInDb({
        reservation: target,
        reader,
        book,
        checkoutDateBr,
        dueDateBr,
        terminal: settings.terminalId,
      });

      bookQueue?.dequeue();
      setReservations((prev) => prev.map((r) => (r.id === resId ? updatedReservation : r)));

      if (createdLoan) {
        const nextLoans = DoublyLinkedList.fromArray(loans);
        nextLoans.prepend(createdLoan);
        setLoansList(nextLoans);
      }

      if (updatedBook) {
        const nextBooks = DoublyLinkedList.fromArray(books);
        nextBooks.updateWhere(
          (b) => b.id === updatedBook.id,
          () => updatedBook
        );
        setBooksList(nextBooks);
      }

      showToast(
        reader
          ? `Retirada FIFO confirmada e empréstimo gerado para ${reader.name}.`
          : 'Retirada de reserva confirmada no balcão.'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao confirmar retirada FIFO no Supabase.',
        'error'
      );
    }
  };

  const handleReleaseReservation = async (resId: string) => {
    const target = reservations.find((r) => r.id === resId);
    if (!target) return;

    const wasHoldingCopy = target.status === 'Aguardando Retirada';
    const bookQueue = indexMaps.reservationQueuesByBookId.get(target.bookId);
    const queueItems = bookQueue ? bookQueue.toArray().filter((r) => r.id !== resId) : [];
    const nextInQueue = queueItems[0];
    const book = indexMaps.booksById.get(target.bookId);
    const expiryIso = buildTodayExpiryIso(settings.reservationExpiryHour);

    try {
      const { promotedReservation, updatedBook } = await releaseReservationInDb({
        reservation: target,
        wasHoldingCopy,
        nextInQueue,
        book,
        expiryIso,
      });

      bookQueue?.removeWhere((r) => r.id === resId);

      setReservations((prev) =>
        prev.map((r) => {
          if (r.id === resId) return { ...r, status: 'Expirada / Liberada' };
          if (promotedReservation && r.id === promotedReservation.id) {
            return promotedReservation;
          }
          return r;
        })
      );

      if (updatedBook) {
        const nextBooks = DoublyLinkedList.fromArray(books);
        nextBooks.updateWhere(
          (b) => b.id === updatedBook.id,
          () => updatedBook
        );
        setBooksList(nextBooks);
      }

      if (wasHoldingCopy && !nextInQueue) {
        showToast(`Reserva liberada. Exemplar de "${target.bookTitle}" retornou à estante.`);
      } else if (wasHoldingCopy && promotedReservation) {
        showToast(
          `Reserva liberada! Próximo da fila FIFO promovido: ${promotedReservation.readerName}.`
        );
      } else {
        showToast(`Reserva de ${target.readerName} removida da fila FIFO.`);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao liberar reserva no Supabase.',
        'error'
      );
    }
  };

  const handleToggleAcquisitionApproval = (acqId: string) => {
    setAcquisitions((prev) =>
      prev.map((a) =>
        a.id === acqId
          ? {
              ...a,
              status: a.status === 'Pendente' ? 'Aprovado para Compra' : 'Pendente',
            }
          : a
      )
    );
    showToast('Status da sugestão de aquisição atualizado.');
  };

  const handleAddAcquisition = (item: Omit<AcquisitionSuggestion, 'id' | 'status'>) => {
    setAcquisitions((prev) => [
      { ...item, id: `acq-${Date.now()}`, status: 'Pendente' },
      ...prev,
    ]);
    showToast(`Sugestão "${item.title}" adicionada à central de compras.`);
  };

  const handleExportDailyReport = () => {
    downloadCsvFile(
      'relatorio_diario_biblioteca_facil.csv',
      ['Leitor', 'Matrícula', 'Livro', 'Retirada', 'Prazo', 'Status'],
      loans.map((l) => [
        l.readerName,
        l.readerRegistration,
        l.bookTitle,
        l.checkoutDate,
        l.dueDate,
        l.status,
      ])
    );
    showToast('Relatório diário exportado em formato CSV.');
  };

  const handleSaveSettings = (updated: LibrarySettings) => {
    setSettings(updated);
    showToast('Configurações do sistema salvas.');
  };

  const overdueCount = loans.filter((l) => l.status === 'Atrasado').length;

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(section) => handleNavigate(section, 'Todos')}
        onOpenShortcuts={() => setShortcutsModalOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        overdueCount={overdueCount}
      />

      <div className="lg:pl-64 min-h-screen flex flex-col">
        <Header
          searchQuery={globalSearchQuery}
          onSearchClick={() => setSearchModalOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          notifications={notifications}
          onMarkAllRead={() =>
            setReadNotifIds((prev) => {
              const next = new Set(prev);
              notifications.forEach((n) => next.add(n.id));
              return next;
            })
          }
          onSelectNotification={(notif) => {
            setReadNotifIds((prev) => {
              const next = new Set(prev);
              next.add(notif.id);
              return next;
            });
            if (notif.id === 'nt-retention') {
              setRetentionModalOpen(true);
            } else if (notif.targetSection) {
              handleNavigate(notif.targetSection);
            }
          }}
          onNavigate={(section) => handleNavigate(section)}
          settings={settings}
        />

        <main className="w-full pt-20 pb-10 px-4 lg:px-6 flex-1">
          {dbError && (
            <div className="mb-4 p-3.5 rounded-xl bg-error-container text-on-error-container flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">database</span>
                <span>{dbError}</span>
              </div>
              {isSupabaseConfigured && (
                <button
                  type="button"
                  onClick={() => void loadFromSupabase()}
                  className="px-3 py-1.5 rounded-lg bg-error text-on-error text-[12px] font-semibold shrink-0 w-fit"
                >
                  Tentar Novamente
                </button>
              )}
            </div>
          )}

          {isLoadingDb && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-primary-fixed/50 text-on-primary-fixed flex items-center gap-2.5 text-[12px] font-medium">
              <span className="material-symbols-outlined text-[18px] animate-spin">sync</span>
              <span>Sincronizando acervo, leitores, empréstimos e filas FIFO com o Supabase...</span>
            </div>
          )}

          {activeSection === 'dashboard' && (
            <DashboardView
              books={books}
              loans={loans}
              reservations={reservations}
              acquisitions={acquisitions}
              settings={settings}
              timeRange={timeRange}
              onChangeTimeRange={setTimeRange}
              onOpenNewLoan={() => handleOpenNewLoan()}
              onExportDailyReport={handleExportDailyReport}
              onNavigate={handleNavigate}
              onReturnLoan={handleReturnLoan}
              onOpenRetentionModal={() => setRetentionModalOpen(true)}
              onOpenAcquisitionsModal={() => setAcquisitionsModalOpen(true)}
              onToggleAcquisitionApproval={handleToggleAcquisitionApproval}
            />
          )}

          {activeSection === 'acervo' && (
            <CatalogView
              books={books}
              bookByIsbn={indexMaps.bookByIsbn}
              loansByBookId={indexMaps.loansByBookId}
              reservationQueuesByBookId={indexMaps.reservationQueuesByBookId}
              onAddBook={handleAddBook}
              onUpdateBook={handleUpdateBook}
              onDeleteBook={handleDeleteBook}
              onQuickLoanBook={(bookId) => handleOpenNewLoan(bookId)}
              onQuickReserveBook={(bookId) => handleOpenNewReservation(bookId)}
            />
          )}

          {activeSection === 'emprestimos' && (
            <LoansView
              loans={loans}
              books={books}
              reservationQueuesByBookId={indexMaps.reservationQueuesByBookId}
              initialFilter={loansFilter}
              onOpenNewLoan={() => handleOpenNewLoan()}
              onOpenNewReservation={() => handleOpenNewReservation()}
              onReturnLoan={handleReturnLoan}
              onRenewLoan={handleRenewLoan}
              onSendReminder={handleSendReminder}
              onConfirmReservationPickup={handleConfirmReservationPickup}
              onReleaseReservation={handleReleaseReservation}
            />
          )}

          {activeSection === 'leitores' && (
            <ReadersView
              readers={readers}
              loans={loans}
              onAddReader={handleAddReader}
              onQuickLoanForReader={(readerId) => handleOpenNewLoan(undefined, readerId)}
            />
          )}

          {activeSection === 'relatorios' && (
            <ReportsView books={books} loans={loans} readers={readers} />
          )}

          {activeSection === 'configuracoes' && (
            <SettingsView
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onReloadFromDb={loadFromSupabase}
              onSeedInitialData={handleSeedInitialData}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <NewLoanModal
        open={newLoanOpen}
        onClose={() => setNewLoanOpen(false)}
        books={books}
        readers={readers}
        booksById={indexMaps.booksById}
        loansByReaderId={indexMaps.loansByReaderId}
        reservationQueuesByBookId={indexMaps.reservationQueuesByBookId}
        maxSimultaneousLoans={settings.maxSimultaneousLoans}
        initialBookId={newLoanBookId}
        initialReaderId={newLoanReaderId}
        terminalId={settings.terminalId}
        onConfirmLoan={handleConfirmLoan}
        onEnqueueReservation={handleEnqueueReservation}
      />

      <NewReservationModal
        open={newReservationOpen}
        onClose={() => setNewReservationOpen(false)}
        books={books}
        readers={readers}
        reservationQueuesByBookId={indexMaps.reservationQueuesByBookId}
        initialBookId={newReservationBookId}
        onEnqueueReservation={handleEnqueueReservation}
      />

      <GlobalSearchModal
        open={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        query={globalSearchQuery}
        onChangeQuery={setGlobalSearchQuery}
        books={books}
        readers={readers}
        loans={loans}
        onNavigate={(section) => handleNavigate(section)}
        onQuickLoanBook={(bookId) => handleOpenNewLoan(bookId)}
      />

      <RetentionModal
        open={retentionModalOpen}
        onClose={() => setRetentionModalOpen(false)}
        reservationQueuesByBookId={indexMaps.reservationQueuesByBookId}
        onConfirmPickup={handleConfirmReservationPickup}
        onReleaseReservation={handleReleaseReservation}
        onOpenNewReservation={() => handleOpenNewReservation()}
      />

      <AcquisitionsModal
        open={acquisitionsModalOpen}
        onClose={() => setAcquisitionsModalOpen(false)}
        acquisitions={acquisitions}
        onToggleApproval={handleToggleAcquisitionApproval}
        onAddSuggestion={handleAddAcquisition}
      />

      <ShortcutsModal open={shortcutsModalOpen} onClose={() => setShortcutsModalOpen(false)} />

      {/* Toast Banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl border flex items-center gap-2.5 text-[13px] font-medium max-w-md ${
            toast.type === 'error'
              ? 'bg-error text-on-error border-error-container/30'
              : 'bg-inverse-surface text-inverse-on-surface border-surface-variant/15'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[18px] shrink-0 ${
              toast.type === 'error' ? 'text-on-error' : 'text-secondary-fixed'
            }`}
          >
            {toast.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
