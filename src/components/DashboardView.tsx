import React, { useMemo, useState } from 'react';
import {
  AcquisitionSuggestion,
  Book,
  BookCategory,
  LibrarySettings,
  Loan,
  LoansFilterTab,
  LoanStatus,
  NavSection,
  Reservation,
  TimeRange,
} from '../types/library';
import { formatNumberPtBr, parseBrDate } from '../utils/libraryUtils';
import { AvatarImage } from './SmartImage';

interface DashboardViewProps {
  books: Book[];
  loans: Loan[];
  reservations: Reservation[];
  acquisitions: AcquisitionSuggestion[];
  settings: LibrarySettings;
  timeRange: TimeRange;
  onChangeTimeRange: (range: TimeRange) => void;
  onOpenNewLoan: () => void;
  onExportDailyReport: () => void;
  onNavigate: (section: NavSection, statusFilter?: LoansFilterTab) => void;
  onReturnLoan: (loanId: string) => void;
  onOpenRetentionModal: () => void;
  onOpenAcquisitionsModal: () => void;
  onToggleAcquisitionApproval: (acqId: string) => void;
}

const GENRE_META: { name: BookCategory; dotColorClass: string; barColorClass: string }[] = [
  { name: 'Ficção Científica', dotColorClass: 'bg-primary', barColorClass: 'bg-primary' },
  { name: 'Literatura Brasileira', dotColorClass: 'bg-secondary-container', barColorClass: 'bg-secondary-container' },
  { name: 'Tecnologia & TI', dotColorClass: 'bg-secondary', barColorClass: 'bg-secondary' },
  { name: 'História & Biografias', dotColorClass: 'bg-tertiary', barColorClass: 'bg-tertiary' },
  { name: 'Autoajuda & Gestão', dotColorClass: 'bg-outline', barColorClass: 'bg-outline' },
];

const WEEKDAYS = [
  { short: 'SEG', full: 'Segunda-feira', jsDay: 1 },
  { short: 'TER', full: 'Terça-feira', jsDay: 2 },
  { short: 'QUA', full: 'Quarta-feira', jsDay: 3 },
  { short: 'QUI', full: 'Quinta-feira', jsDay: 4 },
  { short: 'SEX', full: 'Sexta-feira', jsDay: 5 },
  { short: 'SÁB', full: 'Sábado', jsDay: 6 },
  { short: 'DOM', full: 'Domingo', jsDay: 0 },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  books,
  loans,
  reservations,
  acquisitions,
  settings,
  timeRange,
  onChangeTimeRange,
  onOpenNewLoan,
  onExportDailyReport,
  onNavigate,
  onReturnLoan,
  onOpenRetentionModal,
  onOpenAcquisitionsModal,
  onToggleAcquisitionApproval,
}) => {
  const [tableFilter, setTableFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);
  const [rfidAuditDone, setRfidAuditDone] = useState(false);

  // KPIs calculados diretamente a partir dos registros reais do Supabase
  const kpiStats = useMemo(() => {
    const totalBooks = books.reduce((acc, b) => acc + b.totalCopies, 0);
    const availableBooks = books.reduce((acc, b) => acc + b.availableCopies, 0);
    const activeLoans = loans.filter((l) => l.status !== 'Devolvido').length;
    const overdueLoans = loans.filter((l) => l.status === 'Atrasado').length;
    const availablePct = totalBooks > 0 ? ((availableBooks / totalBooks) * 100).toFixed(1) : '0.0';
    const onTimePct =
      activeLoans > 0 ? Math.round(((activeLoans - overdueLoans) / activeLoans) * 100) : 100;

    return {
      totalBooks,
      totalTitles: books.length,
      availableBooks,
      availablePct,
      activeLoans,
      onTimePct,
      overdueLoans,
    };
  }, [books, loans]);

  // Gráfico semanal calculado a partir das datas reais de retirada e devolução dos empréstimos
  const chartConfig = useMemo(() => {
    const now = new Date();
    const daysWindow = timeRange === 'hoje' ? 7 : timeRange === 'semana' ? 7 : 30;
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - daysWindow);

    const counts = new Map<number, { loans: number; returns: number }>();
    WEEKDAYS.forEach((w) => counts.set(w.jsDay, { loans: 0, returns: 0 }));

    loans.forEach((loan) => {
      if (loan.checkoutDate && loan.checkoutDate !== '-') {
        const d = parseBrDate(loan.checkoutDate);
        if (!Number.isNaN(d.getTime()) && (timeRange === 'mes' || d >= cutoff || loans.length <= 30)) {
          const entry = counts.get(d.getDay());
          if (entry) entry.loans += 1;
        }
      }
      if (loan.returnDate && loan.returnDate !== '-') {
        const r = parseBrDate(loan.returnDate);
        if (!Number.isNaN(r.getTime()) && (timeRange === 'mes' || r >= cutoff || loans.length <= 30)) {
          const entry = counts.get(r.getDay());
          if (entry) entry.returns += 1;
        }
      }
    });

    const points = WEEKDAYS.map((w) => {
      const val = counts.get(w.jsDay) || { loans: 0, returns: 0 };
      return {
        label: w.short,
        fullLabel: w.full,
        loans: val.loans,
        returns: val.returns,
        highlight: false,
      };
    });

    let maxIdx = 0;
    points.forEach((p, idx) => {
      if (p.loans > points[maxIdx].loans) maxIdx = idx;
    });
    if (points[maxIdx]) points[maxIdx].highlight = true;

    const totalOps = points.reduce((acc, p) => acc + p.loans + p.returns, 0);
    const avgPerDay = Math.round(totalOps / 7);
    const peak = points[maxIdx];

    return {
      subtitle:
        timeRange === 'hoje'
          ? 'Distribuição das movimentações registradas por dia da semana'
          : timeRange === 'semana'
          ? 'Consolidado semanal de retiradas e devoluções no banco de dados'
          : 'Movimentação acumulada nos últimos 30 dias no acervo',
      peakLabel: `${peak.fullLabel} (${peak.loans} retiradas)`,
      averageLabel: `${avgPerDay} operações / dia`,
      points,
    };
  }, [loans, timeRange]);

  // Constrói o SVG escalado dinamicamente ao volume real
  const svgChart = useMemo(() => {
    const xPositions = [78, 173, 268, 363, 458, 553, 648];
    const peakVal = Math.max(
      4,
      ...chartConfig.points.map((p) => Math.max(p.loans, p.returns))
    );
    const maxVal = Math.ceil(peakVal * 1.25);
    const baselineY = 170;
    const topY = 20;
    const heightSpan = baselineY - topY;

    const coords = chartConfig.points.map((pt, idx) => {
      const loanHeight = pt.loans > 0 ? Math.max(8, (pt.loans / maxVal) * heightSpan) : 2;
      const returnHeight = pt.returns > 0 ? Math.max(6, (pt.returns / maxVal) * heightSpan) : 2;
      return {
        ...pt,
        xCenter: xPositions[idx],
        loanX: xPositions[idx] - 8,
        returnX: xPositions[idx] + 10,
        loanY: baselineY - loanHeight,
        loanH: loanHeight,
        returnY: baselineY - returnHeight,
        returnH: returnHeight,
      };
    });

    let pathD = '';
    coords.forEach((pt, idx) => {
      if (idx === 0) {
        pathD += `M ${pt.xCenter} ${pt.loanY.toFixed(1)}`;
      } else {
        const prev = coords[idx - 1];
        const midX = (prev.xCenter + pt.xCenter) / 2;
        pathD += ` C ${midX.toFixed(1)} ${prev.loanY.toFixed(1)}, ${midX.toFixed(1)} ${pt.loanY.toFixed(1)}, ${pt.xCenter} ${pt.loanY.toFixed(1)}`;
      }
    });

    const highlightPoint = coords.find((c) => c.highlight) || coords[0];
    const yTicks = [maxVal, Math.round(maxVal * 0.66), Math.round(maxVal * 0.33), 0];

    return { coords, pathD, highlightPoint, yTicks };
  }, [chartConfig]);

  // Gêneros calculados a partir dos livros reais e histórico de empréstimos
  const genreStats = useMemo(() => {
    const totals = new Map<BookCategory, number>();
    GENRE_META.forEach((g) => totals.set(g.name, 0));

    books.forEach((b) => {
      const score = b.timesBorrowed > 0 ? b.timesBorrowed : b.totalCopies;
      totals.set(b.category, (totals.get(b.category) || 0) + score);
    });

    const grandTotal = Array.from(totals.values()).reduce((acc, v) => acc + v, 0);
    const items = GENRE_META.map((meta) => {
      const searches = totals.get(meta.name) || 0;
      const percentage = grandTotal > 0 ? Math.round((searches / grandTotal) * 100) : 0;
      return {
        ...meta,
        searches,
        percentage,
      };
    }).sort((a, b) => b.searches - a.searches);

    return { items, totalSearches: grandTotal };
  }, [books]);

  const filteredLoans = useMemo(() => {
    const q = tableFilter.trim().toLowerCase();
    const activeFirst = loans.filter((l) => l.status !== 'Devolvido' || q.length > 0);
    if (!q) return activeFirst;
    return loans.filter(
      (l) =>
        l.readerName.toLowerCase().includes(q) ||
        l.readerRegistration.toLowerCase().includes(q) ||
        l.bookTitle.toLowerCase().includes(q) ||
        l.bookAuthor.toLowerCase().includes(q) ||
        l.status.toLowerCase().includes(q)
    );
  }, [loans, tableFilter]);

  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(filteredLoans.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedLoans = filteredLoans.slice((safePage - 1) * pageSize, safePage * pageSize);

  const pendingReservationsCount = reservations.filter(
    (r) => r.status === 'Aguardando Retirada' || r.status === 'Na Fila (FIFO)'
  ).length;

  const getStatusBadgeClass = (status: LoanStatus) => {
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

  return (
    <div className="flex flex-col w-full gap-6">
      {/* Top Bar / Page Header Context */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-mono text-[11px] font-semibold tracking-wider uppercase">
              Visão Operacional
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-variant">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Sistema Ativo • {settings.terminalId}
            </span>
          </div>
          <h1 className="text-[28px] sm:text-[30px] leading-[38px] text-on-surface font-bold tracking-tight">
            Dashboard Geral
          </h1>
          <p className="text-[14px] text-on-surface-variant mt-0.5">
            Bem-vindo de volta, {settings.operatorName.split(' ')[0]}. Aqui está o resumo das atividades da biblioteca hoje.
          </p>
        </div>

        {/* Quick Actions & Date Filter */}
        <div className="flex items-center flex-wrap gap-2">
          <div
            className="inline-flex p-1 rounded-xl bg-surface-container-high shadow-inner"
            role="tablist"
            aria-label="Período de visualização"
          >
            {(
              [
                { id: 'hoje', label: 'Hoje' },
                { id: 'semana', label: 'Esta Semana' },
                { id: 'mes', label: 'Este Mês' },
              ] as const
            ).map((tab) => {
              const active = timeRange === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeTimeRange(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-[13px] transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-surface-container-lowest text-primary font-semibold shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface font-medium'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenNewLoan}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-on-primary text-[13px] font-medium hover:bg-primary-container shadow-md transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>Novo Empréstimo</span>
          </button>

          <button
            type="button"
            onClick={onExportDailyReport}
            className="p-2 rounded-xl bg-surface-container-lowest text-on-surface-variant hover:text-on-surface hover:bg-surface-container shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            title="Exportar Relatório Diário (CSV)"
            aria-label="Exportar Relatório Diário"
          >
            <span className="material-symbols-outlined text-[18px]">file_download</span>
          </button>
        </div>
      </div>

      {/* KPI Metric Grid (4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total de Livros */}
        <button
          type="button"
          onClick={() => onNavigate('acervo')}
          className="text-left relative overflow-hidden p-4 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col justify-between group hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <div className="flex items-start justify-between w-full">
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Total de Livros
              </span>
              <span className="text-[30px] leading-[38px] font-bold text-on-surface mt-1 tabular-nums">
                {formatNumberPtBr(kpiStats.totalBooks)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-surface-container-high text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">menu_book</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 w-full">
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md tabular-nums">
              <span className="material-symbols-outlined text-[13px]">library_books</span>
              <span>{formatNumberPtBr(kpiStats.totalTitles)} títulos</span>
            </div>
            <span className="text-[12px] text-outline">Exemplares físicos</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-secondary-container to-primary-fixed" />
        </button>

        {/* Card 2: Livros Disponíveis */}
        <button
          type="button"
          onClick={() => onNavigate('acervo')}
          className="text-left relative overflow-hidden p-4 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col justify-between group hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <div className="flex items-start justify-between w-full">
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Livros Disponíveis
              </span>
              <span className="text-[30px] leading-[38px] font-bold text-on-surface mt-1 tabular-nums">
                {formatNumberPtBr(kpiStats.availableBooks)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-secondary-fixed text-secondary flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 w-full">
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-secondary bg-secondary-fixed/50 px-2 py-0.5 rounded-md tabular-nums">
              <span className="material-symbols-outlined text-[13px]">percent</span>
              <span>{kpiStats.availablePct}% do acervo</span>
            </div>
            <span className="text-[12px] text-outline">Prontos p/ empréstimo</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-secondary to-secondary-fixed-dim" />
        </button>

        {/* Card 3: Empréstimos Ativos */}
        <button
          type="button"
          onClick={() => onNavigate('emprestimos', 'Todos')}
          className="text-left relative overflow-hidden p-4 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col justify-between group hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <div className="flex items-start justify-between w-full">
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Empréstimos Ativos
              </span>
              <span className="text-[30px] leading-[38px] font-bold text-on-surface mt-1 tabular-nums">
                {formatNumberPtBr(kpiStats.activeLoans)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-primary-fixed text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">sync_alt</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 w-full">
            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-primary bg-primary-fixed/60 px-2 py-0.5 rounded-md tabular-nums">
              <span className="material-symbols-outlined text-[13px]">done_all</span>
              <span>{kpiStats.onTimePct}% dentro do prazo</span>
            </div>
            <span className="text-[12px] text-outline">Circulação viva</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-primary-container to-primary" />
        </button>

        {/* Card 4: Devoluções Pendentes / Atrasadas */}
        <button
          type="button"
          onClick={() => onNavigate('emprestimos', 'Atrasado')}
          className="text-left relative overflow-hidden p-4 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col justify-between group hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/30"
        >
          <div className="flex items-start justify-between w-full">
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-error">
                Atrasos &amp; Pendências
              </span>
              <span className="text-[30px] leading-[38px] font-bold text-error mt-1 tabular-nums">
                {formatNumberPtBr(kpiStats.overdueLoans)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-error-container text-on-error-container flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">warning</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 w-full">
            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-error bg-error-container/60 px-2 py-0.5 rounded-md">
              <span className="material-symbols-outlined text-[13px]">schedule</span>
              <span>Exigem cobrança</span>
            </div>
            <span className="text-[12px] text-outline">Esta semana</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-error to-error-container" />
        </button>
      </div>

      {/* Middle Section: Activity Chart (8 cols) + Popular Genres (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Weekly Movement */}
        <div className="lg:col-span-8 p-5 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-primary text-[18px]">monitoring</span>
                <h2 className="text-[16px] text-on-surface font-semibold">
                  Movimentação Semanal de Empréstimos e Devoluções
                </h2>
              </div>
              <p className="text-[12px] text-on-surface-variant mt-0.5">{chartConfig.subtitle}</p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-semibold">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-primary" />
                <span className="text-on-surface-variant">Empréstimos</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-secondary-container" />
                <span className="text-on-surface-variant">Devoluções</span>
              </div>
            </div>
          </div>

          {/* Interactive SVG Chart */}
          <div className="relative w-full h-64 pt-2 flex flex-col justify-end">
            {hoveredBarIndex !== null && (
              <div className="absolute top-0 right-2 z-10 px-3 py-1.5 rounded-lg bg-inverse-surface text-inverse-on-surface text-[12px] shadow-md pointer-events-none flex items-center gap-3">
                <span className="font-semibold">
                  {svgChart.coords[hoveredBarIndex].fullLabel}
                </span>
                <span className="font-mono tabular-nums text-primary-fixed">
                  Emp: {svgChart.coords[hoveredBarIndex].loans}
                </span>
                <span className="font-mono tabular-nums text-secondary-fixed">
                  Dev: {svgChart.coords[hoveredBarIndex].returns}
                </span>
              </div>
            )}

            <svg
              className="w-full h-full overflow-visible"
              preserveAspectRatio="none"
              viewBox="0 0 700 215"
              role="img"
              aria-label="Gráfico de movimentação semanal de empréstimos e devoluções"
            >
              {/* Horizontal Reference Grid Lines */}
              <line stroke="#eaedff" strokeDasharray="4 4" strokeWidth="1" x1="40" x2="690" y1="20" y2="20" />
              <line stroke="#eaedff" strokeDasharray="4 4" strokeWidth="1" x1="40" x2="690" y1="70" y2="70" />
              <line stroke="#eaedff" strokeDasharray="4 4" strokeWidth="1" x1="40" x2="690" y1="120" y2="120" />
              <line stroke="#eaedff" strokeWidth="1" x1="40" x2="690" y1="170" y2="170" />

              {/* Y Axis Labels */}
              <text fill="#747686" fontSize="10" textAnchor="end" x="30" y="24">{svgChart.yTicks[0]}</text>
              <text fill="#747686" fontSize="10" textAnchor="end" x="30" y="74">{svgChart.yTicks[1]}</text>
              <text fill="#747686" fontSize="10" textAnchor="end" x="30" y="124">{svgChart.yTicks[2]}</text>
              <text fill="#747686" fontSize="10" textAnchor="end" x="30" y="174">{svgChart.yTicks[3]}</text>

              {/* Grouped Bars */}
              {svgChart.coords.map((pt, idx) => {
                const isDimmed = idx === 6 && timeRange === 'hoje';
                const isHovered = hoveredBarIndex === idx;
                return (
                  <g
                    key={pt.label}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredBarIndex(idx)}
                    onMouseLeave={() => setHoveredBarIndex(null)}
                  >
                    <rect
                      x={pt.loanX - 8}
                      y={16}
                      width={52}
                      height={186}
                      fill={isHovered ? '#f2f3ff' : 'transparent'}
                      rx="6"
                    />
                    <rect
                      fill="#0037b0"
                      height={pt.loanH}
                      opacity={isDimmed ? 0.45 : 1}
                      rx="3"
                      width="16"
                      x={pt.loanX}
                      y={pt.loanY}
                    />
                    <rect
                      fill="#5bb8fe"
                      height={pt.returnH}
                      opacity={isDimmed ? 0.45 : 1}
                      rx="3"
                      width="16"
                      x={pt.returnX}
                      y={pt.returnY}
                    />
                    <text
                      fill={pt.highlight ? '#0037b0' : isDimmed ? '#747686' : '#434655'}
                      fontSize="11"
                      fontWeight={pt.highlight ? '700' : '500'}
                      textAnchor="middle"
                      x={pt.xCenter + 9}
                      y="196"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}

              {/* Trend Spline Line */}
              <path
                d={svgChart.pathD}
                fill="none"
                opacity="0.75"
                stroke="#001d31"
                strokeLinecap="round"
                strokeWidth="2.5"
                pointerEvents="none"
              />

              {/* Peak Marker */}
              <circle
                cx={svgChart.highlightPoint.xCenter}
                cy={svgChart.highlightPoint.loanY}
                fill="#ffffff"
                r="4.5"
                stroke="#0037b0"
                strokeWidth="2.5"
                pointerEvents="none"
              />
            </svg>
          </div>

          {/* Quick Metrics Footer Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 bg-surface-container-low rounded-lg p-3">
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-surface-container-highest text-primary flex items-center">
                <span className="material-symbols-outlined text-[16px]">calendar_today</span>
              </span>
              <div>
                <div className="text-[11px] font-semibold text-on-surface-variant">Pico Semanal</div>
                <div className="text-[13px] font-semibold text-on-surface tabular-nums">
                  {chartConfig.peakLabel}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-surface-container-highest text-secondary flex items-center">
                <span className="material-symbols-outlined text-[16px]">avg_pace</span>
              </span>
              <div>
                <div className="text-[11px] font-semibold text-on-surface-variant">Média Diária</div>
                <div className="text-[13px] font-semibold text-on-surface tabular-nums">
                  {chartConfig.averageLabel}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('relatorios')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <span>Relatório analítico completo</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </button>
          </div>
        </div>

        {/* Right: Most Searched Genres */}
        <div className="lg:col-span-4 p-5 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-secondary text-[18px]">pie_chart</span>
                <h2 className="text-[16px] text-on-surface font-semibold">Gêneros Mais Procurados</h2>
              </div>
              <span className="px-2 py-0.5 rounded bg-surface-container-high text-[11px] font-semibold text-on-surface-variant">
                Top 5
              </span>
            </div>
            <p className="text-[12px] text-on-surface-variant mb-4">
              Distribuição por interesse dos leitores cadastrados
            </p>

            <div className="flex flex-col gap-3">
              {genreStats.items.map((genre) => (
                <div key={genre.name}>
                  <div className="flex justify-between items-center mb-1 gap-2">
                    <span className="text-[13px] text-on-surface font-medium flex items-center gap-1.5 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${genre.dotColorClass}`} />
                      <span className="truncate">{genre.name}</span>
                    </span>
                    <span className="font-mono text-[12px] font-semibold text-on-surface tabular-nums shrink-0">
                      {formatNumberPtBr(genre.searches)} ({genre.percentage}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                    <div
                      className={`h-full rounded-full ${genre.barColorClass} transition-all duration-300`}
                      style={{ width: `${genre.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 p-3 bg-surface-container rounded-xl flex items-center justify-between">
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold text-on-surface-variant">
                Volume acumulado por gênero
              </span>
              <span className="text-[16px] font-bold text-primary tabular-nums">
                {formatNumberPtBr(genreStats.totalSearches)} registros
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('acervo')}
              className="p-2 rounded-lg bg-surface-container-lowest text-primary hover:bg-primary hover:text-on-primary shadow-sm transition-all"
              title="Explorar acervo por gênero"
              aria-label="Explorar acervo por gênero"
            >
              <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Section: Latest Loans Table (8 cols) + Quick Alerts & Acquisitions (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Main Table: Últimos Empréstimos */}
        <div className="lg:col-span-8 p-5 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[18px]">table_rows</span>
                <div>
                  <h2 className="text-[16px] text-on-surface font-semibold">
                    Últimos Empréstimos Realizados
                  </h2>
                  <p className="text-[12px] text-on-surface-variant">
                    Registro das transações mais recentes no balcão e totens
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[15px]">
                    search
                  </span>
                  <input
                    type="text"
                    value={tableFilter}
                    onChange={(e) => {
                      setTableFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Filtrar nesta lista..."
                    aria-label="Filtrar últimos empréstimos"
                    className="w-44 h-8 pl-8 pr-2.5 rounded-lg bg-surface-container text-[12px] text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('emprestimos', 'Todos')}
                  className="px-3 py-1.5 rounded-lg bg-surface-container text-on-surface text-[11px] font-semibold hover:bg-surface-container-high transition-colors whitespace-nowrap shrink-0"
                >
                  Ver Todos
                </button>
              </div>
            </div>

            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-on-surface-variant text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3 rounded-l-lg font-semibold">Leitor / Matrícula</th>
                    <th className="py-2.5 px-3 font-semibold">Título do Livro</th>
                    <th className="py-2.5 px-3 font-semibold">Data Retirada</th>
                    <th className="py-2.5 px-3 font-semibold">Data Limite</th>
                    <th className="py-2.5 px-3 font-semibold text-center rounded-r-lg">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {paginatedLoans.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[13px] text-on-surface-variant">
                        Nenhum empréstimo encontrado para o filtro aplicado.
                      </td>
                    </tr>
                  ) : (
                    paginatedLoans.map((loan) => {
                      const isUrgentDate =
                        loan.status === 'Devolução Próxima' || loan.status === 'Atrasado';
                      return (
                        <tr
                          key={loan.id}
                          className="hover:bg-surface-container-low/60 transition-colors group"
                        >
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <AvatarImage
                                src={loan.readerAvatarUrl}
                                alt={loan.readerAvatarAlt || loan.readerName}
                                initials={loan.readerInitials}
                                fallbackClassName={loan.readerInitialsColorClass}
                                className="w-8 h-8 rounded-full"
                              />
                              <div className="flex flex-col min-w-0">
                                <span className="text-[13px] font-semibold text-on-surface truncate">
                                  {loan.readerName}
                                </span>
                                <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                                  {loan.readerRegistration}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-col min-w-0">
                              <span className="text-[14px] text-on-surface font-medium truncate max-w-[260px]">
                                {loan.bookTitle}
                              </span>
                              <span className="text-[12px] text-outline truncate max-w-[260px]">
                                {loan.bookAuthor}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                            {loan.checkoutDate}
                          </td>
                          <td
                            className={`py-3 px-3 font-mono text-[12px] font-semibold tabular-nums whitespace-nowrap ${
                              isUrgentDate ? 'text-error' : 'text-on-surface'
                            }`}
                          >
                            {loan.dueDate}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${getStatusBadgeClass(
                                  loan.status
                                )}`}
                              >
                                {loan.status}
                              </span>
                              {loan.status !== 'Devolvido' && (
                                <button
                                  type="button"
                                  onClick={() => onReturnLoan(loan.id)}
                                  title="Registrar devolução rápida"
                                  aria-label={`Registrar devolução de ${loan.bookTitle}`}
                                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md bg-surface-container text-primary hover:bg-primary hover:text-on-primary transition-all"
                                >
                                  <span className="material-symbols-outlined text-[15px]">
                                    assignment_return
                                  </span>
                                </button>
                              )}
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

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-center justify-between pt-3 border-t border-surface-container mt-3 gap-2">
            <span className="text-[12px] text-on-surface-variant tabular-nums">
              Exibindo {paginatedLoans.length} de {filteredLoans.length} operações registradas no ciclo diário
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1 rounded bg-surface-container text-on-surface-variant hover:text-on-surface disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Página anterior"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
              </button>
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums transition-colors ${
                    safePage === page
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 rounded bg-surface-container text-on-surface-variant hover:text-on-surface disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Próxima página"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Quick Alerts & Recommendations */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Card: Avisos Operacionais */}
          <div className="p-5 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col">
            <div className="flex items-center justify-between pb-2.5 border-b border-surface-container">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-error text-[18px]">
                  notifications_active
                </span>
                <h3 className="text-[16px] text-on-surface font-semibold">Avisos Operacionais</h3>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-mono text-[11px] font-bold tabular-nums">
                {pendingReservationsCount} Urgentes
              </span>
            </div>

            <div className="flex flex-col gap-3 mt-3">
              <div className="p-3 rounded-xl bg-amber-50/80 flex items-start gap-2.5">
                <span className="material-symbols-outlined text-amber-700 text-[18px] mt-0.5">
                  event_busy
                </span>
                <div className="flex flex-col">
                  <span className="text-[13px] font-semibold text-amber-950">
                    {pendingReservationsCount} Reservas a expirar hoje
                  </span>
                  <p className="text-[12px] text-amber-800 mt-0.5 leading-snug">
                    Exemplares no balcão de espera serão liberados às {settings.reservationExpiryHour} caso não retirados.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenRetentionModal}
                    className="text-left text-[11px] text-amber-900 font-semibold underline mt-1.5 w-fit hover:text-amber-950"
                  >
                    Ver lista de retenção →
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setRfidAuditDone((prev) => !prev)}
                className="text-left p-3 rounded-xl bg-surface-container hover:bg-surface-container-high/80 transition-colors flex items-start gap-2.5"
              >
                <span
                  className={`material-symbols-outlined text-[18px] mt-0.5 ${
                    rfidAuditDone ? 'text-emerald-600' : 'text-primary'
                  }`}
                >
                  {rfidAuditDone ? 'task_alt' : 'contactless'}
                </span>
                <div className="flex flex-col">
                  <span className="text-[13px] font-semibold text-on-surface">
                    Inventário de RFID do Setor 02
                  </span>
                  <p className="text-[12px] text-on-surface-variant mt-0.5 leading-snug">
                    {rfidAuditDone
                      ? 'Checklist de auditoria iniciado pelo operador neste terminal.'
                      : 'Auditoria programada para às 16h30 com leitor portátil.'}
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Card: Sugestões de Aquisição */}
          <div className="p-5 rounded-xl bg-surface-container-lowest shadow-sm flex flex-col justify-between flex-1">
            <div>
              <div className="flex items-center justify-between pb-2.5 border-b border-surface-container">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-secondary text-[18px]">
                    library_add
                  </span>
                  <h3 className="text-[16px] text-on-surface font-semibold">Sugestões de Aquisição</h3>
                </div>
                <span className="text-[11px] text-on-surface-variant font-medium">Alta Demanda</span>
              </div>

              <div className="flex flex-col gap-2 mt-3">
                {acquisitions.slice(0, 3).map((item) => {
                  const approved = item.status !== 'Pendente';
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-2 rounded-lg hover:bg-surface-container transition-colors gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-12 rounded flex items-center justify-center text-[11px] font-bold shadow-xs shrink-0 ${item.badgeColorClass}`}
                        >
                          {item.code}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-[13px] font-semibold text-on-surface truncate">
                            {item.title}
                          </span>
                          <span className="text-[12px] text-outline truncate">
                            {item.author} • {item.requestsCount} pedidos
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleAcquisitionApproval(item.id)}
                        title={approved ? 'Pedido aprovado — clique para desfazer' : 'Aprovar Pedido'}
                        aria-label={`Aprovar pedido de aquisição para ${item.title}`}
                        className={`p-1.5 rounded-lg transition-all shrink-0 ${
                          approved
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-surface-container text-primary hover:bg-primary hover:text-on-primary'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {approved ? 'check' : 'shopping_cart'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenAcquisitionsModal}
              className="w-full mt-4 py-2.5 px-3 rounded-xl bg-surface-container hover:bg-surface-container-high text-primary text-[13px] font-semibold transition-colors flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">receipt_long</span>
              <span>Central de Compras &amp; Doações</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
