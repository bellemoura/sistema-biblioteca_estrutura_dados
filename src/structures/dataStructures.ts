import { Book, Loan, Reader, Reservation } from '../types/library';

/**
 * Nó de Lista Duplamente Encadeada (Doubly Linked List Node)
 */
class ListNode<T> {
  value: T;
  prev: ListNode<T> | null = null;
  next: ListNode<T> | null = null;

  constructor(value: T) {
    this.value = value;
  }
}

/**
 * Lista Duplamente Encadeada genérica para coleções ordenadas do sistema
 * (Catálogo de Livros, Histórico de Empréstimos e Diretório de Leitores).
 */
export class DoublyLinkedList<T> {
  private head: ListNode<T> | null = null;
  private tail: ListNode<T> | null = null;
  private length = 0;

  get size(): number {
    return this.length;
  }

  append(value: T): void {
    const node = new ListNode(value);
    if (!this.tail) {
      this.head = node;
      this.tail = node;
    } else {
      node.prev = this.tail;
      this.tail.next = node;
      this.tail = node;
    }
    this.length += 1;
  }

  prepend(value: T): void {
    const node = new ListNode(value);
    if (!this.head) {
      this.head = node;
      this.tail = node;
    } else {
      node.next = this.head;
      this.head.prev = node;
      this.head = node;
    }
    this.length += 1;
  }

  find(predicate: (item: T) => boolean): T | undefined {
    let curr = this.head;
    while (curr) {
      if (predicate(curr.value)) return curr.value;
      curr = curr.next;
    }
    return undefined;
  }

  updateWhere(predicate: (item: T) => boolean, updater: (item: T) => T): boolean {
    let curr = this.head;
    let updated = false;
    while (curr) {
      if (predicate(curr.value)) {
        curr.value = updater(curr.value);
        updated = true;
      }
      curr = curr.next;
    }
    return updated;
  }

  removeWhere(predicate: (item: T) => boolean): T | undefined {
    let curr = this.head;
    while (curr) {
      if (predicate(curr.value)) {
        const removed = curr.value;
        if (curr.prev) {
          curr.prev.next = curr.next;
        } else {
          this.head = curr.next;
        }
        if (curr.next) {
          curr.next.prev = curr.prev;
        } else {
          this.tail = curr.prev;
        }
        this.length -= 1;
        return removed;
      }
      curr = curr.next;
    }
    return undefined;
  }

  toArray(): T[] {
    const result: T[] = [];
    let curr = this.head;
    while (curr) {
      result.push(curr.value);
      curr = curr.next;
    }
    return result;
  }

  static fromArray<T>(items: T[]): DoublyLinkedList<T> {
    const list = new DoublyLinkedList<T>();
    for (const item of items) {
      list.append(item);
    }
    return list;
  }
}

/**
 * Fila FIFO (First-In, First-Out) para controle estrito de reservas por livro.
 * O primeiro leitor a entrar na fila tem prioridade absoluta na devolução do próximo exemplar.
 */
export class FIFOQueue<T> {
  private items: T[] = [];

  get size(): number {
    return this.items.length;
  }

  isEmpty(): boolean {
    return this.items.length === 0;
  }

  /** Insere ao final da fila (ordem de chegada) */
  enqueue(item: T): void {
    this.items.push(item);
  }

  /** Remove e retorna o primeiro elemento da fila (FIFO) */
  dequeue(): T | undefined {
    if (this.items.length === 0) return undefined;
    return this.items.shift();
  }

  /** Consulta o próximo da fila sem removê-lo */
  peek(): T | undefined {
    return this.items[0];
  }

  /** Atualiza o primeiro elemento da fila mantendo sua posição #1 */
  updateFront(updater: (item: T) => T): boolean {
    if (this.items.length === 0) return false;
    this.items[0] = updater(this.items[0]);
    return true;
  }

  /** Remove um elemento específico (cancelamento/expiração) preservando a ordem FIFO dos demais */
  removeWhere(predicate: (item: T) => boolean): T | undefined {
    const idx = this.items.findIndex(predicate);
    if (idx === -1) return undefined;
    const [removed] = this.items.splice(idx, 1);
    return removed;
  }

  find(predicate: (item: T) => boolean): T | undefined {
    return this.items.find(predicate);
  }

  indexOf(predicate: (item: T) => boolean): number {
    return this.items.findIndex(predicate);
  }

  toArray(): T[] {
    return [...this.items];
  }

  static fromArray<T>(items: T[]): FIFOQueue<T> {
    const queue = new FIFOQueue<T>();
    for (const item of items) {
      queue.enqueue(item);
    }
    return queue;
  }
}

/**
 * Índices baseados em Mapas (Hash Maps) para consultas O(1) por ID, ISBN e Matrícula,
 * além de agrupamento de empréstimos e filas FIFO por obra.
 */
export interface LibraryIndexMaps {
  booksById: Map<string, Book>;
  bookByIsbn: Map<string, Book>;
  readersById: Map<string, Reader>;
  readerByRegistration: Map<string, Reader>;
  loansByBookId: Map<string, Loan[]>;
  loansByReaderId: Map<string, Loan[]>;
  reservationQueuesByBookId: Map<string, FIFOQueue<Reservation>>;
}

export function normalizeIsbn(isbn: string): string {
  return isbn.replace(/[^0-9Xx]/g, '').toUpperCase();
}

export function buildLibraryIndexMaps(
  booksList: DoublyLinkedList<Book>,
  readersList: DoublyLinkedList<Reader>,
  loansList: DoublyLinkedList<Loan>,
  reservations: Reservation[]
): LibraryIndexMaps {
  const booksById = new Map<string, Book>();
  const bookByIsbn = new Map<string, Book>();
  for (const book of booksList.toArray()) {
    booksById.set(book.id, book);
    bookByIsbn.set(normalizeIsbn(book.isbn), book);
  }

  const readersById = new Map<string, Reader>();
  const readerByRegistration = new Map<string, Reader>();
  for (const reader of readersList.toArray()) {
    readersById.set(reader.id, reader);
    readerByRegistration.set(reader.registration.trim().toUpperCase(), reader);
  }

  const loansByBookId = new Map<string, Loan[]>();
  const loansByReaderId = new Map<string, Loan[]>();
  for (const loan of loansList.toArray()) {
    const bookLoans = loansByBookId.get(loan.bookId) || [];
    bookLoans.push(loan);
    loansByBookId.set(loan.bookId, bookLoans);

    const readerLoans = loansByReaderId.get(loan.readerId) || [];
    readerLoans.push(loan);
    loansByReaderId.set(loan.readerId, readerLoans);
  }

  // Constrói uma FIFOQueue dedicada por livro respeitando a ordem de chegada das reservas ativas
  const reservationQueuesByBookId = new Map<string, FIFOQueue<Reservation>>();
  for (const res of reservations) {
    if (res.status === 'Aguardando Retirada' || res.status === 'Na Fila (FIFO)') {
      const queue = reservationQueuesByBookId.get(res.bookId) || new FIFOQueue<Reservation>();
      queue.enqueue(res);
      reservationQueuesByBookId.set(res.bookId, queue);
    }
  }

  return {
    booksById,
    bookByIsbn,
    readersById,
    readerByRegistration,
    loansByBookId,
    loansByReaderId,
    reservationQueuesByBookId,
  };
}
