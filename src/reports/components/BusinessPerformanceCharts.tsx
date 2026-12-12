import { useMemo, useState } from 'react';
import { formatInrDisplay, formatSignedInrDisplay } from '../../utils/inrPrice.ts';
import type { BusinessOverview, BusinessOverviewPoint } from '../types.ts';

export interface BusinessPerformanceChartsProps {
  overview: BusinessOverview;
}

type TrendSeriesKey = 'sales' | 'profit' | 'purchases' | 'expenses';
type ChartDisplayMode = 'line' | 'bar';

const SERIES_META: Record<
  TrendSeriesKey,
  { label: string; color: string; dotClass: string }
> = {
  sales: { label: 'Sales', color: '#2563eb', dotClass: 'chart-dot--sales' },
  profit: { label: 'Net Profit', color: '#10b981', dotClass: 'chart-dot--profit' },
  purchases: { label: 'Purchases', color: '#0ea5e9', dotClass: 'chart-dot--purchases' },
  expenses: { label: 'Expenses', color: '#f59e0b', dotClass: 'chart-dot--expenses' },
};

const EXPENSE_PALETTE = ['#f59e0b', '#fb7185', '#6366f1', '#0ea5e9', '#14b8a6', '#8b5cf6'];

function toNumber(raw: string | null | undefined): number {
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatCompactInr(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  }
  return `${sign}₹${Math.round(abs)}`;
}

function buildSmoothLinePath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(2);
    path += ` C ${cx} ${prev.y.toFixed(2)}, ${cx} ${curr.y.toFixed(2)}, ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`;
  }
  return path;
}

function buildSmoothAreaPath(points: { x: number; y: number }[], baselineY: number): string {
  if (points.length === 0) return '';
  const line = buildSmoothLinePath(points);
  const first = points[0];
  const last = points[points.length - 1];
  return `${line} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
}

function GrowthBadge({
  percent,
  invertPolarity = false,
  previousValue,
}: {
  percent: string | null;
  invertPolarity?: boolean;
  previousValue: string | null;
}) {
  if (percent === null) {
    return (
      <span className="report-growth-pill report-growth-pill--neutral">
        Prev: {previousValue !== null ? formatSignedInrDisplay(previousValue) : '—'}
      </span>
    );
  }
  const num = Number(percent);
  const isUp = num > 0;
  const isDown = num < 0;
  const isPositiveOutcome = invertPolarity ? isDown : isUp;
  const isNegativeOutcome = invertPolarity ? isUp : isDown;

  const tone = isPositiveOutcome
    ? 'report-growth-pill--positive'
    : isNegativeOutcome
      ? 'report-growth-pill--negative'
      : 'report-growth-pill--neutral';
  const arrow = isUp ? '▲' : isDown ? '▼' : '•';

  return (
    <span className={`report-growth-pill ${tone}`}>
      <span aria-hidden="true">{arrow}</span>{' '}
      {num > 0 ? `+${percent}%` : `${percent}%`} vs prev (
      {previousValue !== null ? formatSignedInrDisplay(previousValue) : '—'})
    </span>
  );
}

export function BusinessPerformanceCharts({ overview }: BusinessPerformanceChartsProps) {
  const [chartMode, setChartMode] = useState<ChartDisplayMode>('line');
  const [visibleSeries, setVisibleSeries] = useState<Record<TrendSeriesKey, boolean>>({
    sales: true,
    profit: true,
    purchases: true,
    expenses: true,
  });
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const toggleSeries = (key: TrendSeriesKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) {
        return prev;
      }
      return next;
    });
  };

  const trend = overview.trend;
  const chartStats = useMemo(() => {
    const enabledKeys = (Object.keys(SERIES_META) as TrendSeriesKey[]).filter(
      (k) => visibleSeries[k],
    );
    let minVal = 0;
    let maxVal = 0;

    for (const pt of trend) {
      const values: Record<TrendSeriesKey, number> = {
        sales: toNumber(pt.sales),
        profit: toNumber(pt.profit),
        purchases: toNumber(pt.purchases),
        expenses: toNumber(pt.expenses),
      };
      for (const key of enabledKeys) {
        if (values[key] > maxVal) maxVal = values[key];
        if (values[key] < minVal) minVal = values[key];
      }
    }

    if (maxVal === 0 && minVal === 0) {
      maxVal = 1000;
    } else {
      maxVal = Math.ceil(maxVal * 1.15);
      minVal = minVal < 0 ? Math.floor(minVal * 1.15) : 0;
    }

    return { enabledKeys, minVal, maxVal };
  }, [trend, visibleSeries]);

  const highlightedPoint: BusinessOverviewPoint | null = useMemo(() => {
    if (trend.length === 0) return null;
    if (activeIndex !== null && trend[activeIndex]) {
      return trend[activeIndex];
    }
    return trend[trend.length - 1];
  }, [activeIndex, trend]);

  const svgWidth = Math.max(620, trend.length * 46 + 90);
  const svgHeight = 285;
  const padLeft = 66;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 42;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;
  const valueSpan = Math.max(1, chartStats.maxVal - chartStats.minVal);
  const yFor = (val: number) =>
    padTop + ((chartStats.maxVal - val) / valueSpan) * plotHeight;
  const zeroY = yFor(0);

  const cashNum = Math.max(0, toNumber(overview.cashNetCollected));
  const upiNum = Math.max(0, toNumber(overview.upiNetCollected));
  const totalCollectedNum = cashNum + upiNum;
  const cashShare = totalCollectedNum > 0 ? Math.round((cashNum / totalCollectedNum) * 100) : 0;
  const upiShare = totalCollectedNum > 0 ? 100 - cashShare : 0;

  const salesNum = Math.max(0, toNumber(overview.totalSales));
  const cogsNum = Math.max(0, toNumber(overview.totalCogs));
  const purchasesNum = Math.max(0, toNumber(overview.totalPurchases));
  const expNum = Math.max(0, toNumber(overview.totalExpenses));
  const grossProfitNum = toNumber(overview.grossProfit);
  const netProfitNum = toNumber(overview.netProfit);
  const positiveProfitNum = Math.max(0, netProfitNum);
  const mixDenominator = overview.costComplete
    ? Math.max(1, cogsNum + expNum + positiveProfitNum)
    : Math.max(1, salesNum + expNum);

  const summaryBars = useMemo(() => {
    const items = [
      { label: 'Sales', value: salesNum, color: '#2563eb' },
      { label: 'Purchases', value: purchasesNum, color: '#0ea5e9' },
      { label: 'Gross Profit', value: Math.max(0, grossProfitNum), color: '#6366f1' },
      { label: 'Expenses', value: expNum, color: '#f59e0b' },
      {
        label: 'Net Profit',
        value: netProfitNum,
        color: netProfitNum >= 0 ? '#10b981' : '#ef4444',
      },
    ];
    const peak = Math.max(1, ...items.map((entry) => Math.abs(entry.value)));
    return items.map((entry) => ({
      ...entry,
      heightPct: Math.min(
        100,
        Math.max(entry.value !== 0 ? 8 : 3, (Math.abs(entry.value) / peak) * 100),
      ),
    }));
  }, [expNum, grossProfitNum, netProfitNum, purchasesNum, salesNum]);

  const donutRadius = 54;
  const donutCircumference = 2 * Math.PI * donutRadius;

  const mixSegments = useMemo(() => {
    if (!overview.costComplete) {
      const salesFrac = salesNum / mixDenominator;
      const expFrac = expNum / mixDenominator;
      return [
        { label: 'Net Sales', value: overview.totalSales, color: '#2563eb', frac: salesFrac },
        { label: 'Shop Expenses', value: overview.totalExpenses, color: '#f59e0b', frac: expFrac },
      ];
    }
    return [
      {
        label: 'Net Profit',
        value: overview.netProfit ?? '0.00',
        color: netProfitNum >= 0 ? '#10b981' : '#ef4444',
        frac: positiveProfitNum / mixDenominator,
      },
      {
        label: 'COGS (Stock Cost)',
        value: overview.totalCogs ?? '0.00',
        color: '#2563eb',
        frac: cogsNum / mixDenominator,
      },
      {
        label: 'Shop Expenses',
        value: overview.totalExpenses,
        color: '#f59e0b',
        frac: expNum / mixDenominator,
      },
    ];
  }, [
    cogsNum,
    expNum,
    mixDenominator,
    netProfitNum,
    overview.costComplete,
    overview.netProfit,
    overview.totalCogs,
    overview.totalExpenses,
    overview.totalSales,
    positiveProfitNum,
    salesNum,
  ]);

  const maxProductSales = useMemo(
    () => Math.max(1, ...overview.topProducts.map((p) => Math.max(0, toNumber(p.netSales)))),
    [overview.topProducts],
  );

  return (
    <section
      className="reports-analytics-shell"
      aria-label="Business performance and growth analytics"
    >
      <div className="report-growth-kpi-grid">
        <article className="report-kpi-card report-kpi-card--accent">
          <span className="report-kpi-card__label">Total Sales (Growth)</span>
          <span className="report-kpi-card__value">{formatSignedInrDisplay(overview.totalSales)}</span>
          <GrowthBadge percent={overview.salesGrowthPercent} previousValue={overview.previousSales} />
          <span className="report-kpi-card__note">
            {overview.billsCount} bill{overview.billsCount === 1 ? '' : 's'} · Avg bill{' '}
            {formatInrDisplay(overview.averageBillValue)} · {overview.netUnitsSold} pcs
          </span>
        </article>

        <article className="report-kpi-card report-kpi-card--success">
          <span className="report-kpi-card__label">Net Profit</span>
          <span
            className={`report-kpi-card__value${
              !overview.costComplete || overview.netProfit === null ? ' report-unavailable-value' : ''
            }`}
          >
            {overview.costComplete && overview.netProfit !== null
              ? formatSignedInrDisplay(overview.netProfit)
              : 'Margin incomplete'}
          </span>
          <GrowthBadge
            percent={overview.costComplete ? overview.profitGrowthPercent : null}
            previousValue={overview.previousProfit}
          />
          <span className="report-kpi-card__note">
            {overview.netMarginPercent !== null
              ? `Net margin ${overview.netMarginPercent}% · Gross ${overview.grossMarginPercent ?? '—'}%`
              : 'Gross profit minus shop expenses'}
          </span>
        </article>

        <article className="report-kpi-card">
          <span className="report-kpi-card__label">Purchases (Stock Received)</span>
          <span className="report-kpi-card__value">{formatInrDisplay(overview.totalPurchases)}</span>
          <GrowthBadge
            percent={overview.purchasesGrowthPercent}
            previousValue={overview.previousPurchases}
          />
          <span className="report-kpi-card__note">
            Stock purchase spend ({overview.from} to {overview.to})
          </span>
        </article>

        <article className="report-kpi-card report-kpi-card--warning">
          <span className="report-kpi-card__label">Period Expenses</span>
          <span className="report-kpi-card__value">{formatInrDisplay(overview.totalExpenses)}</span>
          <GrowthBadge
            percent={overview.expensesGrowthPercent}
            invertPolarity
            previousValue={overview.previousExpenses}
          />
          <span className="report-kpi-card__note">
            {salesNum > 0
              ? `${((expNum / salesNum) * 100).toFixed(1)}% of net sales`
              : 'Daily shop, tea & staff expenses'}
          </span>
        </article>
      </div>

      <figure className="surface-card report-chart-card">
        <div className="report-chart-header">
          <div>
            <h2>Sales, Profit, Purchase &amp; Expense Graph</h2>
            <p className="products-header__subtitle">
              Comparing {overview.from} to {overview.to} (previous window: {overview.previousFrom} to{' '}
              {overview.previousTo})
            </p>
          </div>
          <div className="report-chart-controls">
            <div className="report-chart-mode-group" role="group" aria-label="Chart display mode">
              <button
                type="button"
                aria-pressed={chartMode === 'line'}
                className={`report-legend-toggle${chartMode === 'line' ? ' report-legend-toggle--active' : ''}`}
                onClick={() => setChartMode('line')}
              >
                Line Graph
              </button>
              <button
                type="button"
                aria-pressed={chartMode === 'bar'}
                className={`report-legend-toggle${chartMode === 'bar' ? ' report-legend-toggle--active' : ''}`}
                onClick={() => setChartMode('bar')}
              >
                Bar Graph
              </button>
            </div>
            <div className="report-chart-legend" role="group" aria-label="Toggle chart metrics">
              {(Object.keys(SERIES_META) as TrendSeriesKey[]).map((key) => {
                const meta = SERIES_META[key];
                const active = visibleSeries[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    className={`report-legend-toggle${active ? ' report-legend-toggle--active' : ''}`}
                    onClick={() => toggleSeries(key)}
                  >
                    <span className={`chart-dot ${meta.dotClass}`} aria-hidden="true" />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {highlightedPoint ? (
          <div className="report-chart-readout" aria-live="polite">
            <strong>{highlightedPoint.label}</strong>
            <span>Sales: {formatSignedInrDisplay(highlightedPoint.sales)}</span>
            <span>
              Net Profit:{' '}
              {highlightedPoint.costComplete && highlightedPoint.profit !== null
                ? formatSignedInrDisplay(highlightedPoint.profit)
                : 'Unavailable'}
            </span>
            <span>Purchases: {formatInrDisplay(highlightedPoint.purchases)}</span>
            <span>Expenses: {formatInrDisplay(highlightedPoint.expenses)}</span>
          </div>
        ) : null}

        {trend.length === 0 ? (
          <div className="catalog-empty-state">
            <p>No time-series buckets for the selected date range.</p>
          </div>
        ) : (
          <div className="report-chart-scroll">
            <svg
              className="report-trend-svg"
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              role="img"
              aria-label="Graph showing Sales, Net Profit, Purchases, and Expenses trend over the selected period"
            >
              <defs>
                <linearGradient id="areaSalesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="areaProfitGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="areaPurchaseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="areaExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const tickVal = chartStats.minVal + t * valueSpan;
                const y = yFor(tickVal);
                return (
                  <g key={t}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="#dbe4f0"
                      strokeDasharray={t === 0 ? undefined : '4 4'}
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="#475569"
                      fontSize="11"
                      fontWeight="600"
                    >
                      {formatCompactInr(tickVal)}
                    </text>
                  </g>
                );
              })}

              <line
                x1={padLeft}
                y1={zeroY}
                x2={svgWidth - padRight}
                y2={zeroY}
                stroke="#64748b"
                strokeWidth="1.25"
              />

              {chartMode === 'line' ? (
                <>
                  {chartStats.enabledKeys.map((key) => {
                    const groupWidth = plotWidth / trend.length;
                    const pts = trend.map((pt, idx) => {
                      const val =
                        key === 'sales'
                          ? toNumber(pt.sales)
                          : key === 'profit'
                            ? toNumber(pt.profit)
                            : key === 'purchases'
                              ? toNumber(pt.purchases)
                              : toNumber(pt.expenses);
                      return {
                        x: groupWidth / 2 + padLeft + idx * groupWidth,
                        y: yFor(val),
                      };
                    });
                    const gradId =
                      key === 'sales'
                        ? 'url(#areaSalesGrad)'
                        : key === 'profit'
                          ? 'url(#areaProfitGrad)'
                          : key === 'purchases'
                            ? 'url(#areaPurchaseGrad)'
                            : 'url(#areaExpenseGrad)';
                    return (
                      <g key={key}>
                        {pts.length >= 2 ? (
                          <path d={buildSmoothAreaPath(pts, zeroY)} fill={gradId} />
                        ) : null}
                        <path
                          d={buildSmoothLinePath(pts)}
                          fill="none"
                          stroke={SERIES_META[key].color}
                          strokeWidth="2.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {pts.map((coord, idx) => (
                          <circle
                            key={`${key}-${idx}`}
                            cx={coord.x}
                            cy={coord.y}
                            r={activeIndex === idx ? 6 : 4}
                            fill="#ffffff"
                            stroke={SERIES_META[key].color}
                            strokeWidth="2.5"
                          />
                        ))}
                      </g>
                    );
                  })}

                  {trend.map((pt, idx) => {
                    const groupWidth = plotWidth / trend.length;
                    const groupX = padLeft + idx * groupWidth;
                    const centerX = groupX + groupWidth / 2;
                    const labelStep = trend.length > 16 ? Math.ceil(trend.length / 10) : 1;
                    const showLabel = idx % labelStep === 0 || idx === trend.length - 1;
                    const isHovered = activeIndex === idx;
                    return (
                      <g
                        key={pt.bucketKey}
                        className="report-chart-group"
                        tabIndex={0}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onFocus={() => setActiveIndex(idx)}
                        onMouseLeave={() => setActiveIndex(null)}
                      >
                        {isHovered ? (
                          <line
                            x1={centerX}
                            y1={padTop}
                            x2={centerX}
                            y2={padTop + plotHeight}
                            stroke="#93c5fd"
                            strokeDasharray="3 3"
                            strokeWidth="1.5"
                          />
                        ) : null}
                        <rect
                          x={groupX}
                          y={padTop}
                          width={groupWidth}
                          height={plotHeight}
                          fill={isHovered ? 'rgb(37 99 235 / 0.05)' : 'transparent'}
                        >
                          <title>
                            {pt.label} · Sales: {formatSignedInrDisplay(pt.sales)} · Net Profit:{' '}
                            {pt.costComplete && pt.profit !== null
                              ? formatSignedInrDisplay(pt.profit)
                              : 'Unavailable'}{' '}
                            · Purchases: {formatInrDisplay(pt.purchases)} · Expenses:{' '}
                            {formatInrDisplay(pt.expenses)}
                          </title>
                        </rect>
                        {showLabel ? (
                          <text
                            x={centerX}
                            y={svgHeight - 16}
                            textAnchor="middle"
                            fill={isHovered ? '#0f172a' : '#475569'}
                            fontSize="11"
                            fontWeight={isHovered ? '700' : '500'}
                          >
                            {pt.label}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </>
              ) : (
                <>
                  {trend.map((pt, idx) => {
                    const groupWidth = plotWidth / trend.length;
                    const groupX = padLeft + idx * groupWidth;
                    const innerWidth = Math.max(14, groupWidth * 0.72);
                    const startBarX = groupX + (groupWidth - innerWidth) / 2;
                    const seriesKeys = chartStats.enabledKeys;
                    const barWidth = Math.max(4, innerWidth / Math.max(1, seriesKeys.length) - 2);
                    const labelStep = trend.length > 16 ? Math.ceil(trend.length / 10) : 1;
                    const showLabel = idx % labelStep === 0 || idx === trend.length - 1;
                    const isHovered = activeIndex === idx;

                    const values: Record<TrendSeriesKey, number> = {
                      sales: toNumber(pt.sales),
                      profit: toNumber(pt.profit),
                      purchases: toNumber(pt.purchases),
                      expenses: toNumber(pt.expenses),
                    };

                    return (
                      <g
                        key={pt.bucketKey}
                        className="report-chart-group"
                        tabIndex={0}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onFocus={() => setActiveIndex(idx)}
                        onMouseLeave={() => setActiveIndex(null)}
                      >
                        <rect
                          x={groupX}
                          y={padTop}
                          width={groupWidth}
                          height={plotHeight}
                          fill={isHovered ? 'rgb(37 99 235 / 0.08)' : 'transparent'}
                          rx="4"
                        />
                        {seriesKeys.map((key, sIdx) => {
                          const val = values[key];
                          const barTop = val >= 0 ? yFor(val) : zeroY;
                          const barHeight = Math.max(
                            val === 0 ? 1.5 : 3,
                            Math.abs(yFor(val) - zeroY),
                          );
                          const x = startBarX + sIdx * (barWidth + 2);
                          const fillColor =
                            key === 'profit' && val < 0 ? '#ef4444' : SERIES_META[key].color;
                          return (
                            <rect
                              key={key}
                              x={x}
                              y={barTop}
                              width={barWidth}
                              height={barHeight}
                              rx="2.5"
                              fill={fillColor}
                            >
                              <title>
                                {pt.label} · {SERIES_META[key].label}:{' '}
                                {formatSignedInrDisplay(val.toFixed(2))}
                              </title>
                            </rect>
                          );
                        })}
                        {showLabel ? (
                          <text
                            x={groupX + groupWidth / 2}
                            y={svgHeight - 16}
                            textAnchor="middle"
                            fill={isHovered ? '#0f172a' : '#475569'}
                            fontSize="11"
                            fontWeight={isHovered ? '700' : '500'}
                          >
                            {pt.label}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </>
              )}
            </svg>
          </div>
        )}
        <figcaption className="visually-hidden">
          Total Sales {overview.totalSales}, Net Profit {overview.netProfit ?? 'Unavailable'},
          Purchases {overview.totalPurchases}, Expenses {overview.totalExpenses}.
        </figcaption>
      </figure>

      <div className="report-visuals-grid">
        <section className="surface-card report-visual-panel" aria-label="Period totals bar comparison">
          <h2>Sales, Purchase, Profit &amp; Expense Summary</h2>
          <div
            className="report-column-chart"
            role="img"
            aria-label="Column comparison of Sales, Purchases, Gross Profit, Expenses, and Net Profit"
          >
            {summaryBars.map((bar) => (
              <div key={bar.label} className="report-column-chart__col">
                <span className="report-column-chart__val">{formatCompactInr(bar.value)}</span>
                <div className="report-column-chart__track">
                  <div
                    className="report-column-chart__bar"
                    style={{
                      blockSize: `${bar.heightPct}%`,
                      backgroundColor: bar.color,
                    }}
                    title={`${bar.label}: ${formatSignedInrDisplay(bar.value.toFixed(2))}`}
                  />
                </div>
                <span className="report-column-chart__label">{bar.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="surface-card report-visual-panel" aria-label="Profitability and collection mix">
          <h2>Profitability &amp; Collection Mix</h2>
          <div className="report-donut-row">
            <svg
              className="report-donut-svg"
              viewBox="0 0 140 140"
              role="img"
              aria-label="Revenue cost and net profit breakdown"
            >
              <circle
                cx="70"
                cy="70"
                r={donutRadius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="18"
              />
              {(() => {
                let offset = 0;
                return mixSegments.map((seg) => {
                  const len = seg.frac * donutCircumference;
                  const dashArray = `${len} ${donutCircumference - len}`;
                  const dashOffset = -offset;
                  offset += len;
                  return (
                    <circle
                      key={seg.label}
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 70 70)"
                    />
                  );
                });
              })()}
              <text x="70" y="66" textAnchor="middle" fill="#475569" fontSize="11" fontWeight="600">
                Net Margin
              </text>
              <text x="70" y="84" textAnchor="middle" fill="#0f172a" fontSize="15" fontWeight="800">
                {overview.netMarginPercent !== null ? `${overview.netMarginPercent}%` : '—'}
              </text>
            </svg>

            <div className="report-mix-legend">
              {mixSegments.map((seg) => (
                <div key={seg.label} className="report-mix-row">
                  <span className="report-mix-row__label">
                    <span
                      className="chart-dot"
                      style={{ backgroundColor: seg.color }}
                      aria-hidden="true"
                    />
                    {seg.label}
                  </span>
                  <strong>{formatSignedInrDisplay(seg.value)}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="report-collection-bar-box">
            <div className="report-collection-bar-box__labels">
              <span>
                Cash Collected: {formatSignedInrDisplay(overview.cashNetCollected)} ({cashShare}%)
              </span>
              <span>
                UPI Collected: {formatSignedInrDisplay(overview.upiNetCollected)} ({upiShare}%)
              </span>
            </div>
            <div className="report-stacked-bar" aria-hidden="true">
              <div
                className="report-stacked-bar__cash"
                style={{ inlineSize: `${cashShare}%` }}
              />
              <div
                className="report-stacked-bar__upi"
                style={{ inlineSize: `${upiShare}%` }}
              />
            </div>
          </div>
        </section>

        <section className="surface-card report-visual-panel" aria-label="Expense category breakdown">
          <h2>Expense Breakdown by Category</h2>
          {overview.expenseBreakdown.length === 0 ? (
            <div className="catalog-empty-state">
              <p>
                No operating expenses recorded in {overview.from} to {overview.to}.
              </p>
            </div>
          ) : (
            <div className="report-bar-list">
              {overview.expenseBreakdown.map((item, idx) => {
                const color = EXPENSE_PALETTE[idx % EXPENSE_PALETTE.length];
                return (
                  <div key={item.category} className="report-bar-item">
                    <div className="report-bar-item__top">
                      <span>{item.category}</span>
                      <span>
                        <strong>{formatInrDisplay(item.amount)}</strong> ({item.sharePercent}%)
                      </span>
                    </div>
                    <div className="report-progress-track">
                      <div
                        className="report-progress-fill"
                        style={{
                          inlineSize: `${Math.min(100, Math.max(2, Number(item.sharePercent)))}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section
          className="surface-card report-visual-panel report-visual-panel--wide"
          aria-label="Top selling products"
        >
          <h2>Top Performing Products (Sales vs Gross Profit)</h2>
          {overview.topProducts.length === 0 ? (
            <div className="catalog-empty-state">
              <p>No product sales recorded in this period.</p>
            </div>
          ) : (
            <div className="report-bar-list">
              {overview.topProducts.map((item) => {
                const salesPct = Math.min(
                  100,
                  Math.max(2, (Math.max(0, toNumber(item.netSales)) / maxProductSales) * 100),
                );
                const profitPct =
                  item.costComplete && item.grossProfit !== null
                    ? Math.min(
                        100,
                        Math.max(0, (Math.max(0, toNumber(item.grossProfit)) / maxProductSales) * 100),
                      )
                    : 0;
                return (
                  <div key={item.skuId} className="report-bar-item">
                    <div className="report-bar-item__top">
                      <span>
                        <strong>{item.productName}</strong>{' '}
                        <span className="catalog-field-hint">
                          ({item.skuCode}
                          {item.size ? ` · ${item.size}` : ''} · {item.unitsSold} pcs)
                        </span>
                      </span>
                      <span>
                        Sales: <strong>{formatSignedInrDisplay(item.netSales)}</strong> · Profit:{' '}
                        <strong>
                          {item.costComplete && item.grossProfit !== null
                            ? formatSignedInrDisplay(item.grossProfit)
                            : 'Unavailable'}
                        </strong>
                      </span>
                    </div>
                    <div className="report-dual-track">
                      <div
                        className="report-dual-track__sales"
                        style={{ inlineSize: `${salesPct}%` }}
                        title={`Net Sales: ${formatSignedInrDisplay(item.netSales)}`}
                      />
                      {profitPct > 0 ? (
                        <div
                          className="report-dual-track__profit"
                          style={{ inlineSize: `${profitPct}%` }}
                          title={`Gross Profit: ${formatSignedInrDisplay(item.grossProfit ?? '0.00')}`}
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
