import type { PostgrestError } from '@supabase/supabase-js';
import { SEED_BOOKS, SEED_READERS } from '../data/seedData';
import { normalizeIsbn } from '../structures/dataStructures';
import {
  Book,
  BookCategory,
  Loan,
  LoanStatus,
  Reader,
  ReaderCategory,
  ReaderStatus,
  Reservation,
  ReservationStatus,
} from '../types/library';
import { getInitials, toBrDate, toBrDateTime, toIsoDate } from '../utils/libraryUtils';
import { supabase } from '../utils/supabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbRow = Record<string, any>;

const INITIALS_PALETTES = [
  'bg-primary-fixed text-primary',
  'bg-secondary-fixed text-secondary',
  'bg-tertiary-fixed text-tertiary',
  'bg-surface-container-highest text-primary',
  'bg-secondary-fixed-dim text-on-secondary-fixed',
];

function pickColorClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return INITIALS_PALETTES[hash % INITIALS_PALETTES.length];
}

function normalizeBookCategory(val?: string): BookCategory {
  const valid: BookCategory[] = [
    'Ficção Científica',
    'Literatura Brasileira',
    'Tecnologia & TI',
    'História & Biografias',
    'Autoajuda & Gestão',
  ];
  if (val && valid.includes(val as BookCategory)) {
    return val as BookCategory;
  }
  return 'Tecnologia & TI';
}

function normalizeReaderCategory(val?: string): ReaderCategory {
  const valid: ReaderCategory[] = ['Estudante', 'Docente', 'Pesquisador', 'Comunidade'];
  if (val && valid.includes(val as ReaderCategory)) {
    return val as ReaderCategory;
  }
  return 'Estudante';
}

function normalizeReaderStatus(val?: string): ReaderStatus {
  const valid: ReaderStatus[] = ['Regular', 'Com Pendência', 'Bloqueado'];
  if (val && valid.includes(val as ReaderStatus)) {
    return val as ReaderStatus;
  }
  return 'Regular';
}

function normalizeLoanStatus(val?: string, dueDateBr?: string, returnDateBr?: string): LoanStatus {
  if (returnDateBr && returnDateBr !== '-') return 'Devolvido';
  const lower = (val || '').trim().toLowerCase();
  if (lower === 'devolvido' || lower === 'returned') return 'Devolvido';

  if (dueDateBr && dueDateBr !== '-') {
    const [d, m, y] = dueDateBr.split('/').map(Number);
    if (d && m && y) {
      const due = new Date(y, m - 1, d);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (due < today) return 'Atrasado';
    }
  }

  const valid: LoanStatus[] = [
    'Retirado Hoje',
    'Devolução Próxima',
    'No Prazo',
    'Atrasado',
    'Devolvido',
  ];
  if (val && valid.includes(val as LoanStatus)) {
    return val as LoanStatus;
  }
  if (lower === 'overdue' || lower === 'atrasado') return 'Atrasado';
  return 'No Prazo';
}

function normalizeReservationStatus(val?: string): ReservationStatus {
  const valid: ReservationStatus[] = [
    'Aguardando Retirada',
    'Na Fila (FIFO)',
    'Retirada Confirmada',
    'Expirada / Liberada',
  ];
  if (val && valid.includes(val as ReservationStatus)) {
    return val as ReservationStatus;
  }
  if (val === 'ready' || val === 'holding') return 'Aguardando Retirada';
  if (val === 'fulfilled' || val === 'completed') return 'Retirada Confirmada';
  if (val === 'cancelled' || val === 'expired') return 'Expirada / Liberada';
  return 'Na Fila (FIFO)';
}

export function mapBookRow(row: DbRow): Book {
  const rawQuantity = row.quantity ?? row.total_copies ?? row.totalCopies ?? row.copies;
  const totalCopies =
    rawQuantity !== undefined && rawQuantity !== null ? Number(rawQuantity) : 0;
  const rawAvailable = row.available ?? row.available_copies ?? row.availableCopies;
  const availableCopies =
    rawAvailable !== undefined && rawAvailable !== null ? Number(rawAvailable) : totalCopies;
  return {
    id: String(row.id),
    isbn: String(row.isbn ?? ''),
    title: String(row.title ?? 'Sem título'),
    subtitle: row.subtitle ? String(row.subtitle) : undefined,
    author: String(row.author ?? 'Autor desconhecido'),
    publisher: String(row.publisher ?? 'Editora não informada'),
    year: Number(row.year ?? row.publication_year ?? 2024),
    category: normalizeBookCategory(row.category),
    shelfLocation: String(row.shelf_location ?? row.shelfLocation ?? row.location ?? 'Acervo Geral'),
    totalCopies: Math.max(0, totalCopies),
    availableCopies: Math.max(0, availableCopies),
    timesBorrowed: Number(row.times_borrowed ?? row.timesBorrowed ?? 0),
    rfidTag: String(row.rfid_tag ?? row.rfidTag ?? `RFID-${String(row.id).slice(0, 6)}`),
  };
}

export function mapReaderRow(row: DbRow): Reader {
  const name = String(row.name ?? 'Leitor');
  return {
    id: String(row.id),
    registration: String(row.registration ?? row.matricula ?? `REG-${String(row.id).slice(0, 6)}`),
    name,
    initials: String(row.initials ?? getInitials(name)),
    initialsColorClass: String(
      row.initials_color_class ?? row.initialsColorClass ?? pickColorClass(name)
    ),
    avatarUrl: row.avatar_url ?? row.avatarUrl ?? undefined,
    avatarAlt: row.avatar_alt ?? row.avatarAlt ?? name,
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    category: normalizeReaderCategory(row.category ?? row.type),
    department: String(row.department ?? 'Geral'),
    status: normalizeReaderStatus(row.status),
    memberSince: String(
      row.member_since ??
        row.memberSince ??
        (row.created_at ? toBrDate(row.created_at).slice(3) : '-')
    ),
  };
}

export function mapLoanRow(
  row: DbRow,
  booksById: Map<string, Book>,
  readersById: Map<string, Reader>
): Loan {
  const bookId = String(row.book_id ?? row.bookId ?? '');
  const readerId = String(row.reader_id ?? row.readerId ?? '');
  const book = booksById.get(bookId);
  const reader = readersById.get(readerId);

  const readerName = String(row.reader_name ?? row.readerName ?? reader?.name ?? 'Leitor');
  const checkoutDate = toBrDate(row.loan_date ?? row.checkout_date ?? row.checkoutDate);
  const dueDate = toBrDate(row.due_date ?? row.dueDate);
  const rawReturn = row.return_date ?? row.returnDate;
  const returnDate = rawReturn ? toBrDate(rawReturn) : undefined;

  return {
    id: String(row.id),
    readerId,
    readerName,
    readerRegistration: String(
      row.reader_registration ?? row.readerRegistration ?? reader?.registration ?? ''
    ),
    readerAvatarUrl: row.reader_avatar_url ?? row.readerAvatarUrl ?? reader?.avatarUrl,
    readerAvatarAlt: reader?.avatarAlt ?? readerName,
    readerInitials: reader?.initials ?? getInitials(readerName),
    readerInitialsColorClass: reader?.initialsColorClass ?? pickColorClass(readerName),
    bookId,
    bookTitle: String(row.book_title ?? row.bookTitle ?? book?.title ?? 'Obra do Acervo'),
    bookAuthor: String(row.book_author ?? row.bookAuthor ?? book?.author ?? ''),
    checkoutDate,
    dueDate,
    returnDate,
    status: normalizeLoanStatus(row.status, dueDate, returnDate),
    terminal: String(row.terminal ?? 'Balcão Central'),
    renewalsCount: Number(row.renewals_count ?? row.renewalsCount ?? 0),
    reminderSent: Boolean(row.reminder_sent ?? row.reminderSent ?? false),
  };
}

export function mapReservationRow(
  row: DbRow,
  booksById: Map<string, Book>,
  readersById: Map<string, Reader>
): Reservation {
  const bookId = String(row.book_id ?? row.bookId ?? '');
  const readerId = String(row.reader_id ?? row.readerId ?? '');
  const book = booksById.get(bookId);
  const reader = readersById.get(readerId);

  const status = normalizeReservationStatus(row.status);
  const rawCreated = row.created_at ?? row.reserved_at ?? row.reservation_date ?? row.createdAt;
  const rawExpires = row.expires_at ?? row.expiresAt;

  return {
    id: String(row.id),
    bookId,
    readerId,
    readerName: String(row.reader_name ?? row.readerName ?? reader?.name ?? 'Leitor'),
    readerRegistration: String(
      row.reader_registration ?? row.readerRegistration ?? reader?.registration ?? ''
    ),
    bookTitle: String(row.book_title ?? row.bookTitle ?? book?.title ?? 'Obra do Acervo'),
    bookAuthor: String(row.book_author ?? row.bookAuthor ?? book?.author ?? ''),
    shelfCode: String(
      row.shelf_code ??
        row.shelfCode ??
        (status === 'Aguardando Retirada' ? 'Balcão Espera' : 'Fila de Espera (FIFO)')
    ),
    createdAt: rawCreated ? toBrDateTime(rawCreated) : '-',
    expiresAt: rawExpires
      ? toBrDateTime(rawExpires)
      : status === 'Aguardando Retirada'
      ? 'Hoje, 18:00'
      : 'Após devolução',
    status,
  };
}

function extractMissingColumn(error: PostgrestError | null): string | null {
  if (!error?.message) return null;
  const pgMatch = error.message.match(/Could not find the '([^']+)' column/i);
  if (pgMatch) return pgMatch[1];
  const sqlRelationMatch = error.message.match(/column "([^"]+)" of relation/i);
  if (sqlRelationMatch) return sqlRelationMatch[1];
  const sqlDoesNotExistMatch = error.message.match(
    /column\s+(?:[a-z0-9_"]+\.)?"?([a-z0-9_]+)"?\s+does not exist/i
  );
  if (sqlDoesNotExistMatch) return sqlDoesNotExistMatch[1];
  return null;
}

async function selectAllOrdered(
  table: string,
  orderColumns: string[],
  ascending: boolean
): Promise<DbRow[]> {
  if (!supabase) throw new Error('Supabase não configurado.');

  for (const col of orderColumns) {
    const res = await supabase.from(table).select('*').order(col, { ascending });
    if (!res.error) return res.data || [];
    if (!extractMissingColumn(res.error)) {
      throw new Error(`Erro ao carregar ${table}: ${res.error.message}`);
    }
  }

  const fallback = await supabase.from(table).select('*');
  if (fallback.error) {
    throw new Error(`Erro ao carregar ${table}: ${fallback.error.message}`);
  }
  return fallback.data || [];
}

async function insertRowResilient(
  table: string,
  initialPayload: DbRow,
  fallbackRow?: DbRow
): Promise<DbRow> {
  if (!supabase) throw new Error('Supabase não configurado.');
  const payload = { ...initialPayload };
  const maxAttempts = Object.keys(initialPayload).length + 2;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (Object.keys(payload).length === 0) break;

    const { data, error } = await supabase.from(table).insert(payload).select('*');
    if (!error) {
      if (Array.isArray(data) && data.length > 0) {
        return data[0];
      }
      // Caso o INSERT tenha sido aceito mas a política/retorno não devolva representação
      return { ...(fallbackRow || {}), ...payload };
    }

    const missingCol = extractMissingColumn(error);
    if (missingCol && missingCol in payload) {
      delete payload[missingCol];
      continue;
    }

    throw new Error(error.message || `Erro ao inserir em ${table}.`);
  }
  throw new Error(`Falha de esquema ao inserir em ${table}.`);
}

async function updateRowResilient(
  table: string,
  id: string,
  initialPayload: DbRow,
  fallbackRow?: DbRow
): Promise<DbRow> {
  if (!supabase) throw new Error('Supabase não configurado.');
  const payload = { ...initialPayload };
  const maxAttempts = Object.keys(initialPayload).length + 2;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (Object.keys(payload).length === 0) {
      return { ...(fallbackRow || {}), id };
    }

    const { data, error } = await supabase
      .from(table)
      .update(payload)
      .eq('id', id)
      .select('*');

    if (!error) {
      if (Array.isArray(data) && data.length > 0) {
        return data[0];
      }
      // Verifica se o registro existe quando o UPDATE retorna array vazio (sem .single())
      const verifyRes = await supabase.from(table).select('*').eq('id', id).limit(1);
      if (!verifyRes.error && Array.isArray(verifyRes.data) && verifyRes.data.length > 0) {
        return { ...verifyRes.data[0], ...payload };
      }
      if (fallbackRow) {
        return { ...fallbackRow, ...payload, id };
      }
      throw new Error(`Nenhum registro encontrado em ${table} para atualização (id: ${id}).`);
    }

    const missingCol = extractMissingColumn(error);
    if (missingCol && missingCol in payload) {
      delete payload[missingCol];
      continue;
    }
    throw new Error(error.message || `Erro ao atualizar ${table}.`);
  }
  throw new Error(`Falha de esquema ao atualizar ${table}.`);
}

export interface LibrarySnapshot {
  books: Book[];
  readers: Reader[];
  loans: Loan[];
  reservations: Reservation[];
}

export async function fetchLibrarySnapshot(): Promise<LibrarySnapshot> {
  if (!supabase) {
    throw new Error(
      'Cliente Supabase não inicializado. Verifique as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
  }

  const [booksRows, readersRows, loansRows, reservationsRows] = await Promise.all([
    selectAllOrdered('books', ['title', 'id'], true),
    selectAllOrdered('readers', ['name', 'id'], true),
    // Tabela loans registra a data do empréstimo na coluna loan_date
    selectAllOrdered('loans', ['loan_date', 'id'], false),
    // Fila de reservas em ordem estrita FIFO (mais antigas primeiro)
    selectAllOrdered('reservations', ['created_at', 'reserved_at', 'reservation_date', 'id'], true),
  ]);

  const books = booksRows.map(mapBookRow);
  const readers = readersRows.map(mapReaderRow);

  const booksById = new Map<string, Book>();
  books.forEach((b) => booksById.set(b.id, b));
  const readersById = new Map<string, Reader>();
  readers.forEach((r) => readersById.set(r.id, r));

  const loans = loansRows.map((row) => mapLoanRow(row, booksById, readersById));
  const reservations = reservationsRows.map((row) =>
    mapReservationRow(row, booksById, readersById)
  );

  return { books, readers, loans, reservations };
}

export async function createBookInDb(book: Omit<Book, 'id' | 'timesBorrowed'>): Promise<Book> {
  const quantity = Math.max(1, book.totalCopies);
  const available = Math.max(0, Math.min(quantity, book.availableCopies));
  const row = await insertRowResilient('books', {
    isbn: book.isbn,
    title: book.title,
    subtitle: book.subtitle ?? null,
    author: book.author,
    publisher: book.publisher,
    year: book.year,
    category: book.category,
    shelf_location: book.shelfLocation,
    quantity,
    available,
    times_borrowed: 0,
    rfid_tag: book.rfidTag,
  });
  return mapBookRow(row);
}

export async function updateBookInDb(book: Book): Promise<Book> {
  const quantity = Math.max(1, book.totalCopies);
  const available = Math.max(0, Math.min(quantity, book.availableCopies));
  const payload = {
    isbn: book.isbn,
    title: book.title,
    subtitle: book.subtitle ?? null,
    author: book.author,
    publisher: book.publisher,
    year: book.year,
    category: book.category,
    shelf_location: book.shelfLocation,
    quantity,
    available,
    times_borrowed: book.timesBorrowed,
    rfid_tag: book.rfidTag,
  };
  const row = await updateRowResilient('books', book.id, payload, {
    id: book.id,
    ...payload,
  });
  return mapBookRow(row);
}

export async function deleteBookInDb(bookId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase não configurado.');
  // Remove histórico de reservas vinculadas antes de excluir o livro caso haja FK sem cascade
  await supabase.from('reservations').delete().eq('book_id', bookId);
  const { error } = await supabase.from('books').delete().eq('id', bookId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function createReaderInDb(reader: Omit<Reader, 'id'>): Promise<Reader> {
  const row = await insertRowResilient('readers', {
    registration: reader.registration,
    name: reader.name,
    initials: reader.initials,
    initials_color_class: reader.initialsColorClass,
    email: reader.email,
    phone: reader.phone,
    category: reader.category,
    department: reader.department,
    status: reader.status,
    member_since: reader.memberSince,
  });
  return mapReaderRow(row);
}

export async function createLoanInDb(params: {
  reader: Reader;
  book: Book;
  checkoutDateBr: string;
  dueDateBr: string;
  terminal: string;
}): Promise<{ loan: Loan; updatedBook: Book }> {
  if (!supabase) throw new Error('Supabase não configurado.');
  const { reader, book, checkoutDateBr, dueDateBr, terminal } = params;

  // Confirma a disponibilidade atual do livro no Supabase sem usar .single()
  const { data: freshBookRows, error: freshBookError } = await supabase
    .from('books')
    .select('*')
    .eq('id', book.id)
    .limit(1);

  if (freshBookError) {
    throw new Error(`Erro ao consultar livro no Supabase: ${freshBookError.message}`);
  }

  const freshBook =
    Array.isArray(freshBookRows) && freshBookRows.length > 0 ? mapBookRow(freshBookRows[0]) : book;

  if (freshBook.availableCopies <= 0) {
    throw new Error(`Não há exemplares disponíveis de "${freshBook.title}" no momento.`);
  }

  const loanPayload = {
    reader_id: reader.id,
    reader_name: reader.name,
    reader_registration: reader.registration,
    book_id: freshBook.id,
    book_title: freshBook.title,
    book_author: freshBook.subtitle ? `${freshBook.author} • ${freshBook.subtitle}` : freshBook.author,
    loan_date: toIsoDate(checkoutDateBr),
    due_date: toIsoDate(dueDateBr),
    status: 'Retirado Hoje',
    terminal,
    renewals_count: 0,
    reminder_sent: false,
  };

  const loanRow = await insertRowResilient('loans', loanPayload, {
    id: `temp-${Date.now()}`,
    ...loanPayload,
  });

  let bookRow: DbRow;
  try {
    bookRow = await updateRowResilient(
      'books',
      freshBook.id,
      {
        available: Math.max(0, freshBook.availableCopies - 1),
        times_borrowed: freshBook.timesBorrowed + 1,
      },
      {
        id: freshBook.id,
        isbn: freshBook.isbn,
        title: freshBook.title,
        subtitle: freshBook.subtitle ?? null,
        author: freshBook.author,
        publisher: freshBook.publisher,
        year: freshBook.year,
        category: freshBook.category,
        shelf_location: freshBook.shelfLocation,
        quantity: freshBook.totalCopies,
        rfid_tag: freshBook.rfidTag,
      }
    );
  } catch (err) {
    // Tenta desfazer o empréstimo inserido se falhar ao atualizar a disponibilidade do livro
    if (loanRow.id && !String(loanRow.id).startsWith('temp-')) {
      await supabase.from('loans').delete().eq('id', loanRow.id);
    }
    throw err;
  }

  const updatedBook = mapBookRow(bookRow);
  const booksById = new Map<string, Book>([[updatedBook.id, updatedBook]]);
  const readersById = new Map<string, Reader>([[reader.id, reader]]);

  return {
    loan: mapLoanRow(loanRow, booksById, readersById),
    updatedBook,
  };
}

export async function returnLoanInDb(params: {
  loan: Loan;
  book: Book | undefined;
  returnDateBr: string;
  nextInFifo: Reservation | undefined;
  expiryIso: string;
}): Promise<{
  updatedLoan: Loan;
  updatedBook?: Book;
  promotedReservation?: Reservation;
}> {
  const { loan, book, returnDateBr, nextInFifo, expiryIso } = params;

  const loanRow = await updateRowResilient('loans', loan.id, {
    status: 'Devolvido',
    return_date: toIsoDate(returnDateBr),
  });

  let updatedBook: Book | undefined;
  let promotedReservation: Reservation | undefined;

  const booksById = new Map<string, Book>();
  if (book) booksById.set(book.id, book);
  const readersById = new Map<string, Reader>();

  if (nextInFifo) {
    const resRow = await updateRowResilient('reservations', nextInFifo.id, {
      status: 'Aguardando Retirada',
      shelf_code: 'Balcão Espera • Prioridade FIFO',
      expires_at: expiryIso,
    });
    promotedReservation = {
      ...nextInFifo,
      ...mapReservationRow(resRow, booksById, readersById),
      readerName: nextInFifo.readerName,
      readerRegistration: nextInFifo.readerRegistration,
      bookTitle: nextInFifo.bookTitle,
      bookAuthor: nextInFifo.bookAuthor,
    };
  } else if (book) {
    let currentBook = book;
    if (supabase) {
      const { data: freshRows } = await supabase
        .from('books')
        .select('*')
        .eq('id', book.id)
        .limit(1);
      if (Array.isArray(freshRows) && freshRows.length > 0) {
        currentBook = mapBookRow(freshRows[0]);
      }
    }
    const nextAvailable = Math.min(currentBook.totalCopies, currentBook.availableCopies + 1);
    const bookRow = await updateRowResilient(
      'books',
      currentBook.id,
      {
        available: nextAvailable,
      },
      {
        id: currentBook.id,
        isbn: currentBook.isbn,
        title: currentBook.title,
        subtitle: currentBook.subtitle ?? null,
        author: currentBook.author,
        publisher: currentBook.publisher,
        year: currentBook.year,
        category: currentBook.category,
        shelf_location: currentBook.shelfLocation,
        quantity: currentBook.totalCopies,
        times_borrowed: currentBook.timesBorrowed,
        rfid_tag: currentBook.rfidTag,
      }
    );
    updatedBook = mapBookRow(bookRow);
    booksById.set(updatedBook.id, updatedBook);
  }

  return {
    updatedLoan: {
      ...loan,
      ...mapLoanRow(loanRow, booksById, readersById),
      readerName: loan.readerName,
      readerRegistration: loan.readerRegistration,
      readerAvatarUrl: loan.readerAvatarUrl,
      readerInitials: loan.readerInitials,
      readerInitialsColorClass: loan.readerInitialsColorClass,
      bookTitle: loan.bookTitle,
      bookAuthor: loan.bookAuthor,
    },
    updatedBook,
    promotedReservation,
  };
}

export async function renewLoanInDb(params: {
  loan: Loan;
  newDueDateBr: string;
  renewalsCount: number;
}): Promise<Loan> {
  const { loan, newDueDateBr, renewalsCount } = params;
  const loanRow = await updateRowResilient('loans', loan.id, {
    due_date: toIsoDate(newDueDateBr),
    status: 'No Prazo',
    renewals_count: renewalsCount,
  });
  return {
    ...loan,
    dueDate: toBrDate(loanRow.due_date ?? newDueDateBr),
    status: 'No Prazo',
    renewalsCount,
  };
}

export async function markLoanReminderInDb(loanId: string): Promise<void> {
  await updateRowResilient('loans', loanId, {
    reminder_sent: true,
  });
}

export async function createReservationInDb(params: {
  reader: Reader;
  book: Book;
  canHoldNow: boolean;
  newPosition: number;
  expiryIso: string;
}): Promise<{ reservation: Reservation; updatedBook?: Book }> {
  const { reader, book, canHoldNow, newPosition, expiryIso } = params;

  const status: ReservationStatus = canHoldNow ? 'Aguardando Retirada' : 'Na Fila (FIFO)';
  const shelfCode = canHoldNow ? 'Balcão Espera • #1' : `Fila de Espera • #${newPosition}`;

  const resRow = await insertRowResilient('reservations', {
    book_id: book.id,
    reader_id: reader.id,
    reader_name: reader.name,
    reader_registration: reader.registration,
    book_title: book.title,
    book_author: book.author,
    shelf_code: shelfCode,
    expires_at: canHoldNow ? expiryIso : null,
    status,
  });

  let updatedBook: Book | undefined;
  if (canHoldNow) {
    const bookRow = await updateRowResilient(
      'books',
      book.id,
      {
        available: Math.max(0, book.availableCopies - 1),
      },
      {
        id: book.id,
        isbn: book.isbn,
        title: book.title,
        subtitle: book.subtitle ?? null,
        author: book.author,
        publisher: book.publisher,
        year: book.year,
        category: book.category,
        shelf_location: book.shelfLocation,
        quantity: book.totalCopies,
        times_borrowed: book.timesBorrowed,
        rfid_tag: book.rfidTag,
      }
    );
    updatedBook = mapBookRow(bookRow);
  }

  const booksById = new Map<string, Book>([[book.id, updatedBook || book]]);
  const readersById = new Map<string, Reader>([[reader.id, reader]]);

  return {
    reservation: mapReservationRow(resRow, booksById, readersById),
    updatedBook,
  };
}

export async function confirmReservationPickupInDb(params: {
  reservation: Reservation;
  reader: Reader | undefined;
  book: Book | undefined;
  checkoutDateBr: string;
  dueDateBr: string;
  terminal: string;
}): Promise<{
  updatedReservation: Reservation;
  createdLoan?: Loan;
  updatedBook?: Book;
}> {
  const { reservation, reader, book, checkoutDateBr, dueDateBr, terminal } = params;

  const resRow = await updateRowResilient('reservations', reservation.id, {
    status: 'Retirada Confirmada',
  });

  let createdLoan: Loan | undefined;
  let updatedBook: Book | undefined;

  const booksById = new Map<string, Book>();
  if (book) booksById.set(book.id, book);
  const readersById = new Map<string, Reader>();
  if (reader) readersById.set(reader.id, reader);

  if (reader && book) {
    const loanRow = await insertRowResilient('loans', {
      reader_id: reader.id,
      reader_name: reader.name,
      reader_registration: reader.registration,
      book_id: book.id,
      book_title: book.title,
      book_author: book.subtitle ? `${book.author} • ${book.subtitle}` : book.author,
      loan_date: toIsoDate(checkoutDateBr),
      due_date: toIsoDate(dueDateBr),
      status: 'Retirado Hoje',
      terminal,
      renewals_count: 0,
      reminder_sent: false,
    });

    const bookRow = await updateRowResilient(
      'books',
      book.id,
      {
        times_borrowed: book.timesBorrowed + 1,
      },
      {
        id: book.id,
        isbn: book.isbn,
        title: book.title,
        subtitle: book.subtitle ?? null,
        author: book.author,
        publisher: book.publisher,
        year: book.year,
        category: book.category,
        shelf_location: book.shelfLocation,
        quantity: book.totalCopies,
        available: book.availableCopies,
        rfid_tag: book.rfidTag,
      }
    );
    updatedBook = mapBookRow(bookRow);
    booksById.set(updatedBook.id, updatedBook);
    createdLoan = mapLoanRow(loanRow, booksById, readersById);
  }

  return {
    updatedReservation: {
      ...reservation,
      ...mapReservationRow(resRow, booksById, readersById),
      status: 'Retirada Confirmada',
    },
    createdLoan,
    updatedBook,
  };
}

export async function releaseReservationInDb(params: {
  reservation: Reservation;
  wasHoldingCopy: boolean;
  nextInQueue: Reservation | undefined;
  book: Book | undefined;
  expiryIso: string;
}): Promise<{
  promotedReservation?: Reservation;
  updatedBook?: Book;
}> {
  const { reservation, wasHoldingCopy, nextInQueue, book, expiryIso } = params;

  await updateRowResilient('reservations', reservation.id, {
    status: 'Expirada / Liberada',
  });

  let promotedReservation: Reservation | undefined;
  let updatedBook: Book | undefined;

  const booksById = new Map<string, Book>();
  if (book) booksById.set(book.id, book);
  const readersById = new Map<string, Reader>();

  if (wasHoldingCopy && nextInQueue) {
    const resRow = await updateRowResilient('reservations', nextInQueue.id, {
      status: 'Aguardando Retirada',
      shelf_code: 'Balcão Espera • Prioridade FIFO',
      expires_at: expiryIso,
    });
    promotedReservation = {
      ...nextInQueue,
      ...mapReservationRow(resRow, booksById, readersById),
      readerName: nextInQueue.readerName,
      readerRegistration: nextInQueue.readerRegistration,
      bookTitle: nextInQueue.bookTitle,
      bookAuthor: nextInQueue.bookAuthor,
    };
  } else if (wasHoldingCopy && !nextInQueue && book) {
    let currentBook = book;
    if (supabase) {
      const { data: freshRows } = await supabase
        .from('books')
        .select('*')
        .eq('id', book.id)
        .limit(1);
      if (Array.isArray(freshRows) && freshRows.length > 0) {
        currentBook = mapBookRow(freshRows[0]);
      }
    }
    const bookRow = await updateRowResilient(
      'books',
      currentBook.id,
      {
        available: Math.min(currentBook.totalCopies, currentBook.availableCopies + 1),
      },
      {
        id: currentBook.id,
        isbn: currentBook.isbn,
        title: currentBook.title,
        subtitle: currentBook.subtitle ?? null,
        author: currentBook.author,
        publisher: currentBook.publisher,
        year: currentBook.year,
        category: currentBook.category,
        shelf_location: currentBook.shelfLocation,
        quantity: currentBook.totalCopies,
        times_borrowed: currentBook.timesBorrowed,
        rfid_tag: currentBook.rfidTag,
      }
    );
    updatedBook = mapBookRow(bookRow);
  }

  return { promotedReservation, updatedBook };
}

export interface SeedResult {
  insertedBooks: number;
  insertedReaders: number;
}

let inFlightSeedPromise: Promise<SeedResult> | null = null;

export async function seedInitialLibraryData(): Promise<SeedResult> {
  if (!supabase) {
    throw new Error(
      'Cliente Supabase não inicializado. Verifique as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
  }

  if (inFlightSeedPromise) {
    return inFlightSeedPromise;
  }

  inFlightSeedPromise = (async () => {
    const [existingBooksRows, existingReadersRows] = await Promise.all([
      selectAllOrdered('books', ['title', 'id'], true),
      selectAllOrdered('readers', ['name', 'id'], true),
    ]);

    const existingBooks = existingBooksRows.map(mapBookRow);
    const existingReaders = existingReadersRows.map(mapReaderRow);

    const existingIsbns = new Set(
      existingBooks.map((b) => normalizeIsbn(b.isbn)).filter((v) => v.length > 0)
    );
    const existingBookKeys = new Set(
      existingBooks.map((b) => `${b.title.trim().toLowerCase()}::${b.author.trim().toLowerCase()}`)
    );

    const existingRegistrations = new Set(
      existingReaders.map((r) => r.registration.trim().toUpperCase()).filter(Boolean)
    );
    const existingEmails = new Set(
      existingReaders.map((r) => r.email.trim().toLowerCase()).filter(Boolean)
    );

    let insertedBooks = 0;
    for (const seedBook of SEED_BOOKS) {
      const normIsbn = normalizeIsbn(seedBook.isbn);
      const bookKey = `${seedBook.title.trim().toLowerCase()}::${seedBook.author
        .trim()
        .toLowerCase()}`;

      if ((normIsbn && existingIsbns.has(normIsbn)) || existingBookKeys.has(bookKey)) {
        continue;
      }

      const safeTotal = Math.max(1, seedBook.totalCopies);
      await createBookInDb({
        isbn: seedBook.isbn,
        title: seedBook.title,
        subtitle: seedBook.subtitle,
        author: seedBook.author,
        publisher: seedBook.publisher,
        year: seedBook.year,
        category: seedBook.category,
        shelfLocation: seedBook.shelfLocation,
        totalCopies: safeTotal,
        availableCopies: safeTotal,
        rfidTag: seedBook.rfidTag,
      });

      if (normIsbn) existingIsbns.add(normIsbn);
      existingBookKeys.add(bookKey);
      insertedBooks += 1;
    }

    let insertedReaders = 0;
    for (const seedReader of SEED_READERS) {
      const normReg = seedReader.registration.trim().toUpperCase();
      const normEmail = seedReader.email.trim().toLowerCase();

      if (
        (normReg && existingRegistrations.has(normReg)) ||
        (normEmail && existingEmails.has(normEmail))
      ) {
        continue;
      }

      await createReaderInDb(seedReader);

      if (normReg) existingRegistrations.add(normReg);
      if (normEmail) existingEmails.add(normEmail);
      insertedReaders += 1;
    }

    return { insertedBooks, insertedReaders };
  })();

  try {
    return await inFlightSeedPromise;
  } finally {
    inFlightSeedPromise = null;
  }
}
