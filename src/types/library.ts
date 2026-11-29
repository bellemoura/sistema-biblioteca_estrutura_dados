export type NavSection =
  | 'dashboard'
  | 'acervo'
  | 'emprestimos'
  | 'leitores'
  | 'relatorios'
  | 'configuracoes';

export type TimeRange = 'hoje' | 'semana' | 'mes';

export type LoanStatus =
  | 'Retirado Hoje'
  | 'Devolução Próxima'
  | 'No Prazo'
  | 'Atrasado'
  | 'Devolvido';

export type LoansFilterTab = LoanStatus | 'Todos' | 'Reservas FIFO';

export type ReaderCategory = 'Estudante' | 'Docente' | 'Pesquisador' | 'Comunidade';

export type ReaderStatus = 'Regular' | 'Com Pendência' | 'Bloqueado';

export type BookCategory =
  | 'Ficção Científica'
  | 'Literatura Brasileira'
  | 'Tecnologia & TI'
  | 'História & Biografias'
  | 'Autoajuda & Gestão';

export interface Book {
  id: string;
  isbn: string;
  title: string;
  subtitle?: string;
  author: string;
  publisher: string;
  year: number;
  category: BookCategory;
  shelfLocation: string;
  totalCopies: number;
  availableCopies: number;
  timesBorrowed: number;
  rfidTag: string;
}

export interface Reader {
  id: string;
  registration: string;
  name: string;
  initials: string;
  initialsColorClass: string;
  avatarUrl?: string;
  avatarAlt?: string;
  email: string;
  phone: string;
  category: ReaderCategory;
  department: string;
  status: ReaderStatus;
  memberSince: string;
}

export interface Loan {
  id: string;
  readerId: string;
  readerName: string;
  readerRegistration: string;
  readerAvatarUrl?: string;
  readerAvatarAlt?: string;
  readerInitials: string;
  readerInitialsColorClass: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  checkoutDate: string; // DD/MM/YYYY
  dueDate: string; // DD/MM/YYYY
  returnDate?: string; // DD/MM/YYYY
  status: LoanStatus;
  terminal: string;
  renewalsCount: number;
  reminderSent?: boolean;
}

export type ReservationStatus =
  | 'Aguardando Retirada'
  | 'Na Fila (FIFO)'
  | 'Retirada Confirmada'
  | 'Expirada / Liberada';

export interface Reservation {
  id: string;
  bookId: string;
  readerId: string;
  readerName: string;
  readerRegistration: string;
  bookTitle: string;
  bookAuthor: string;
  shelfCode: string;
  createdAt: string;
  expiresAt: string;
  status: ReservationStatus;
}

export interface AcquisitionSuggestion {
  id: string;
  code: string;
  badgeColorClass: string;
  title: string;
  author: string;
  requestsCount: number;
  estimatedPrice: number;
  category: BookCategory;
  status: 'Pendente' | 'Aprovado para Compra' | 'Recebido no Acervo';
}

export interface LibraryNotification {
  id: string;
  title: string;
  description: string;
  timeAgo: string;
  type: 'warning' | 'info' | 'success';
  read: boolean;
  targetSection?: NavSection;
}

export interface LibrarySettings {
  libraryName: string;
  terminalId: string;
  operatorName: string;
  operatorRole: string;
  defaultLoanDaysStudent: number;
  defaultLoanDaysFaculty: number;
  maxRenewals: number;
  maxSimultaneousLoans: number;
  dailyFineAmount: number;
  reservationExpiryHour: string;
  rfidAutoScan: boolean;
  emailRemindersEnabled: boolean;
}

export interface ChartPoint {
  label: string;
  fullLabel: string;
  loans: number;
  returns: number;
  highlight?: boolean;
}
