import React, { useMemo, useState } from 'react';
import { Book, Loan, Reader } from '../types/library';
import { downloadCsvFile, formatNumberPtBr, parseBrDate } from '../utils/libraryUtils';

interface ReportsViewProps {
  books: Book[];
  loans: Loan[];
  readers: Reader[];
}

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export const ReportsView: React.FC<ReportsViewProps> = ({ books, loans, readers }) => {
  const [period, setPeriod] = useState<'7d' | '30d' | 'semestre'>('30d');

  const topBorrowedBooks = useMemo(() => {
    return [...books].sort((a, b) => b.timesBorrowed - a.timesBorrowed).slice(0, 6);
  }, [books]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, { titles: number; copies: number; borrowed: number }>();
    books.forEach((b) => {
      const current = counts.get(b.category) || { titles: 0, copies: 0, borrowed: 0 };
      current.titles += 1;
      current.copies += b.totalCopies;
      current.borrowed += b.timesBorrowed;
      counts.set(b.category, current);
    });
    const totalBorrowed = Array.from(counts.values()).reduce((acc, v) => acc + v.borrowed, 0) || 1;
    return Array.from(counts.entries())
      .map(([name, val]) => ({
        name,
        ...val,
        share: Math.round((val.borrowed / totalBorrowed) * 100),
      }))
      .sort((a, b) => b.borrowed - a.borrowed);
  }, [books]);

  const complianceRate = useMemo(() => {
    if (loans.length === 0) return '100.0';
    const overdue = loans.filter((l) => l.status === 'Atrasado').length;
    return (((loans.length - overdue) / loans.length) * 100).toFixed(1);
  }, [loans]);

  const turnoverRate = useMemo(() => {
    const totalCopies = books.reduce((acc, b) => acc + b.totalCopies, 0);
    if (totalCopies === 0) return '0.00';
    const totalBorrowed = books.reduce((acc, b) => acc + b.timesBorrowed, 0);
    return (totalBorrowed / totalCopies).toFixed(2);
  }, [books]);

  const monthlySeries = useMemo(() => {
    const now = new Date();
    const buckets: { label: string; key: string; loans: number; returns: number }[] = [];

    if (period === '7d') {
      for (let i = 5; i >= 0; i -= 1) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
        const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
        buckets.push({ label, key, loans: 0, returns: 0 });
      }
      loans.forEach((l) => {
        if (l.checkoutDate && l.checkoutDate !== '-') {
          const cd = parseBrDate(l.checkoutDate);
          const cKey = `${cd.getFullYear()}-${cd.getMonth()}-${cd.getDate()}`;
          const b = buckets.find((x) => x.key === cKey);
          if (b) b.loans += 1;
        }
        if (l.returnDate && l.returnDate !== '-') {
          const rd = parseBrDate(l.returnDate);
          const rKey = `${rd.getFullYear()}-${rd.getMonth()}-${rd.getDate()}`;
          const b = buckets.find((x) => x.key === rKey);
          if (b) b.returns += 1;
        }
      });
      return buckets;
    }

    const monthsBack = period === '30d' ? 4 : 6;
    for (let i = monthsBack - 1; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      buckets.push({ label: MONTH_LABELS[d.getMonth()], key, loans: 0, returns: 0 });
    }

    loans.forEach((l) => {
      if (l.checkoutDate && l.checkoutDate !== '-') {
        const cd = parseBrDate(l.checkoutDate);
        const cKey = `${cd.getFullYear()}-${cd.getMonth()}`;
        const b = buckets.find((x) => x.key === cKey);
        if (b) b.loans += 1;
      }
      if (l.returnDate && l.returnDate !== '-') {
        const rd = parseBrDate(l.returnDate);
        const rKey = `${rd.getFullYear()}-${rd.getMonth()}`;
        const b = buckets.find((x) => x.key === rKey);
        if (b) b.returns += 1;
      }
    });

    return buckets;
  }, [loans, period]);

  const handleExportReport = () => {
    downloadCsvFile(
      `relatorio_gerencial_${period}.csv`,
      ['Obra', 'Autor', 'Categoria', 'Empréstimos Acumulados', 'Disponíveis', 'Total'],
      topBorrowedBooks.map((b) => [
        b.title,
        b.author,
        b.category,
        b.timesBorrowed,
        b.availableCopies,
        b.totalCopies,
      ])
    );
  };

  return (
    <div className="flex flex-col w-full gap-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-mono text-[11px] font-semibold tracking-wider uppercase">
            Inteligência &amp; Métricas
          </span>
          <h1 className="text-[28px] leading-[36px] font-bold text-on-surface tracking-tight mt-1">
            Relatórios Analíticos
          </h1>
          <p className="text-[14px] text-on-surface-variant">
            Indicadores de circulação, taxa de devolução no prazo e obras com maior demanda.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex p-1 rounded-xl bg-surface-container-high shadow-inner">
            {(
              [
                { id: '7d', label: '7 Dias' },
                { id: '30d', label: '30 Dias' },
                { id: 'semestre', label: 'Semestre' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-[12px] transition-all ${
                  period === opt.id
                    ? 'bg-surface-container-lowest text-primary font-semibold shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface font-medium'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-medium hover:bg-primary-container shadow-md transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">file_download</span>
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Adimplência de Devoluções
          </span>
          <div className="text-[28px] font-bold text-emerald-700 mt-1 tabular-nums">
            {complianceRate}%
          </div>
          <p className="text-[12px] text-outline mt-1">Entregas realizadas dentro da data limite</p>
        </div>
        <div className="p-5 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Leitores Cadastrados
          </span>
          <div className="text-[28px] font-bold text-primary mt-1 tabular-nums">
            {formatNumberPtBr(readers.length)}
          </div>
          <p className="text-[12px] text-outline mt-1">Matrículas ativas registradas no banco</p>
        </div>
        <div className="p-5 rounded-xl bg-surface-container-lowest shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Índice de Giro do Acervo
          </span>
          <div className="text-[28px] font-bold text-secondary mt-1 tabular-nums">
            {turnoverRate}x
          </div>
          <p className="text-[12px] text-outline mt-1">Empréstimos acumulados por exemplar</p>
        </div>
      </div>

      {/* Charts & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Monthly Evolution SVG */}
        <div className="lg:col-span-7 p-5 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-on-surface">
              Evolução Mensal de Circulação
            </h2>
            <p className="text-[12px] text-on-surface-variant mt-0.5">
              Volume comparado entre retiradas e baixas por devolução
            </p>
          </div>

          <div className="w-full h-64 pt-6">
            <svg className="w-full h-full overflow-visible" viewBox="0 0 600 200" preserveAspectRatio="none">
              <line stroke="#eaedff" strokeDasharray="4 4" strokeWidth="1" x1="30" x2="580" y1="20" y2="20" />
              <line stroke="#eaedff" strokeDasharray="4 4" strokeWidth="1" x1="30" x2="580" y1="70" y2="70" />
              <line stroke="#eaedff" strokeDasharray="4 4" strokeWidth="1" x1="30" x2="580" y1="120" y2="120" />
              <line stroke="#eaedff" strokeWidth="1" x1="30" x2="580" y1="170" y2="170" />

              {monthlySeries.map((pt, idx) => {
                const maxVal = Math.max(1, ...monthlySeries.map((s) => Math.max(s.loans, s.returns))) * 1.15;
                const step = monthlySeries.length > 1 ? 470 / (monthlySeries.length - 1) : 0;
                const x = monthlySeries.length === 1 ? 280 : 55 + idx * step;
                const hLoans = (pt.loans / maxVal) * 145;
                const hRet = (pt.returns / maxVal) * 145;
                return (
                  <g key={pt.label}>
                    <rect
                      x={x}
                      y={170 - hLoans}
                      width="20"
                      height={hLoans}
                      rx="4"
                      fill="#0037b0"
                    />
                    <rect
                      x={x + 24}
                      y={170 - hRet}
                      width="20"
                      height={hRet}
                      rx="4"
                      fill="#5bb8fe"
                    />
                    <text
                      x={x + 22}
                      y="192"
                      textAnchor="middle"
                      fill="#434655"
                      fontSize="11"
                      fontWeight="600"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Category Distribution */}
        <div className="lg:col-span-5 p-5 rounded-xl bg-surface-container-lowest shadow-sm">
          <h2 className="text-[16px] font-semibold text-on-surface">
            Participação por Área Temática
          </h2>
          <p className="text-[12px] text-on-surface-variant mt-0.5 mb-4">
            Acumulado histórico de empréstimos por categoria
          </p>

          <div className="flex flex-col gap-3.5">
            {categoryBreakdown.map((cat) => (
              <div key={cat.name}>
                <div className="flex items-center justify-between text-[13px] mb-1">
                  <span className="font-medium text-on-surface">{cat.name}</span>
                  <span className="font-mono text-[12px] text-on-surface-variant tabular-nums">
                    {formatNumberPtBr(cat.borrowed)} ({cat.share}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${cat.share}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Borrowed Ranking */}
      <div className="p-5 rounded-xl bg-surface-container-lowest shadow-sm">
        <h2 className="text-[16px] font-semibold text-on-surface mb-1">
          Obras Mais Emprestadas do Acervo
        </h2>
        <p className="text-[12px] text-on-surface-variant mb-4">
          Ranking útil para planejamento de reposição e aquisição de novos exemplares
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3 rounded-l-lg font-semibold">Posição</th>
                <th className="py-2.5 px-3 font-semibold">Título / Autor</th>
                <th className="py-2.5 px-3 font-semibold">Categoria</th>
                <th className="py-2.5 px-3 font-semibold text-right">Disponibilidade</th>
                <th className="py-2.5 px-3 font-semibold text-right rounded-r-lg">Total Empréstimos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {topBorrowedBooks.map((book, idx) => (
                <tr key={book.id} className="hover:bg-surface-container-low/60">
                  <td className="py-3 px-3 font-mono text-[12px] font-bold text-primary tabular-nums">
                    #{String(idx + 1).padStart(2, '0')}
                  </td>
                  <td className="py-3 px-3">
                    <div className="text-[14px] font-medium text-on-surface">{book.title}</div>
                    <div className="text-[12px] text-outline">{book.author}</div>
                  </td>
                  <td className="py-3 px-3 text-[12px] text-on-surface-variant">{book.category}</td>
                  <td className="py-3 px-3 text-right font-mono text-[12px] tabular-nums">
                    {book.availableCopies}/{book.totalCopies}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[13px] font-bold text-on-surface tabular-nums">
                    {formatNumberPtBr(book.timesBorrowed)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
