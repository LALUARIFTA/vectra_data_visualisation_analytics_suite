import Chart from 'chart.js/auto';
import nadya from './assets/avatars/nadya.jpg';
import raka from './assets/avatars/raka.jpg';
import clara from './assets/avatars/clara.jpg';
import { SIDEBAR_BASE_CATEGORIES, TIMELINE_MULTIPLIERS } from './data/demo-data.js';
import { cloneDefault, loadWorkspace, saveWorkspace } from './data/workspace.js';
import { refreshIcons } from './ui/icons.js';

const AVATARS = { nadya, raka, clara };

// Table UI states per tab
const tableStates = {
  overview: { search: '', filter: 'ALL', status: 'ALL', sortKey: 'amount', sortDir: 'desc', page: 1, pageSize: 5, selectedIds: new Set() },
  statistics: { search: '', filter: 'ALL', status: 'ALL', sortKey: 'actual', sortDir: 'desc', page: 1, pageSize: 5, selectedIds: new Set() },
  dashboard: { search: '', filter: 'ALL', status: 'ALL', sortKey: 'budget', sortDir: 'desc', page: 1, pageSize: 5, selectedIds: new Set() },
  analytics: { search: '', filter: 'ALL', status: 'ALL', sortKey: 'revenue', sortDir: 'desc', page: 1, pageSize: 5, selectedIds: new Set() }
};

let state = loadWorkspace();
const chartRegistry = {};
let pendingDelete = null; // { scope, ids: [] }
let activeDrawerRecord = null; // { scope, id }

// ==================== UTILITIES ====================
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtCurrency(num) {
  const val = Number(num) || 0;
  return '$' + Math.round(val).toLocaleString('en-US');
}

function fmtNumber(num) {
  const val = Number(num) || 0;
  return Math.round(val).toLocaleString('en-US');
}

function animateCountUp(el, targetValue, formatter, duration) {
  if (!el) return;
  const dur = duration || 480;
  const startText = el.getAttribute('data-current-val');
  const startVal = startText !== null ? Number(startText) : 0;
  const endVal = Number(targetValue) || 0;
  el.setAttribute('data-current-val', String(endVal));
  if (startVal === endVal) {
    el.textContent = formatter(endVal);
    return;
  }
  const startTime = performance.now();
  function step(now) {
    const progress = Math.min((now - startTime) / dur, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = startVal + (endVal - startVal) * eased;
    el.textContent = formatter(current);
    if (progress < 1) requestAnimationFrame(step);
    else el.textContent = formatter(endVal);
  }
  requestAnimationFrame(step);
}

function showToast(message, type) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const palette = type === 'error'
    ? 'bg-rose-600 text-white'
    : type === 'warning'
      ? 'bg-accent-500 text-white'
      : 'bg-ink-900 text-white';
  const iconName = type === 'error' ? 'alert-circle' : type === 'warning' ? 'info' : 'check-circle-2';
  const toast = document.createElement('div');
  toast.className = 'pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-xl text-[12.5px] font-medium ' + palette + ' animate-fade-up';
  toast.innerHTML = '<i data-lucide="' + iconName + '" class="w-4 h-4 shrink-0"></i><span>' + escapeHtml(message) + '</span>';
  container.appendChild(toast);
  refreshIcons();
  setTimeout(function () {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'all 0.25s ease';
    setTimeout(function () { toast.remove(); }, 260);
  }, 2800);
}

function destroyChart(key) {
  if (chartRegistry[key]) {
    try { chartRegistry[key].destroy(); } catch (e) {}
    delete chartRegistry[key];
  }
}

function statusBadgeHtml(status, scope, id) {
  const map = {
    Active: 'bg-emerald-50 text-brand-700 border-emerald-200 hover:bg-emerald-100',
    Review: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100',
    Pending: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
  };
  const cls = map[status] || map.Pending;
  const dot = status === 'Active' ? 'bg-brand-500' : status === 'Review' ? 'bg-accent-500' : 'bg-slate-400';
  return '<button type="button" data-quick-status="' + escapeHtml(scope) + '" data-id="' + escapeHtml(id) + '" title="Click to cycle status" class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ' + cls + '"><span class="w-1.5 h-1.5 rounded-full ' + dot + '"></span>' + escapeHtml(status) + '</button>';
}

// ==================== COMPUTED METRICS FROM LIVE CRUD STATE ====================
function getTimelineConfig() {
  return TIMELINE_MULTIPLIERS[state.timeline] || TIMELINE_MULTIPLIERS['3M'];
}

function computeSankeyData() {
  const mult = getTimelineConfig().factor;
  const gDelta = getTimelineConfig().growthDelta;

  const midTotals = { Sales: 0, Investments: 0, Startup: 0 };
  const rightTotals = { 'Main projects': 0, Development: 0, Outsourcing: 0 };
  const pairTotals = {};

  state.flows.forEach(function (f) {
    const amt = (Number(f.amount) || 0) * mult;
    if (midTotals[f.source] !== undefined) midTotals[f.source] += amt;
    if (rightTotals[f.target] !== undefined) rightTotals[f.target] += amt;
    const key = f.source + '->' + f.target;
    pairTotals[key] = (pairTotals[key] || 0) + amt;
  });

  // Preserve baseline screenshot richness if user deletes everything
  const totalAll = midTotals.Sales + midTotals.Investments + midTotals.Startup;
  const totalEarning = Math.round(totalAll * 0.1045) || 0;
  const growthPct = Math.max(1, 10 + gDelta);
  const completionPct = Math.min(99, Math.max(12, Math.round(68 + (state.flows.filter(function (f) { return f.status === 'Active'; }).length / Math.max(1, state.flows.length)) * 28)));

  return {
    mult: mult,
    totalAll: totalAll,
    totalEarning: totalEarning,
    growthPct: growthPct,
    completionPct: completionPct,
    midNodes: [
      { id: 'Sales', label: 'Sales', amount: midTotals.Sales, growth: 25 + gDelta, y: 18 },
      { id: 'Investments', label: 'Investments', amount: midTotals.Investments, growth: 10 + gDelta, y: 132 },
      { id: 'Startup', label: 'Startup', amount: midTotals.Startup, growth: 10 + gDelta, y: 246 }
    ],
    rightNodes: [
      { id: 'Main projects', label: 'Main projects', amount: rightTotals['Main projects'], growth: 2 + Math.max(0, gDelta), y: 18 },
      { id: 'Development', label: 'Development', amount: rightTotals.Development, growth: 5 + Math.max(0, gDelta), y: 132 },
      { id: 'Outsourcing', label: 'Outsourcing', amount: rightTotals.Outsourcing, growth: 12 + Math.max(0, gDelta), y: 246 }
    ],
    pairTotals: pairTotals,
    trendGoods: Math.round((196 + state.flows.length) * (0.65 + 0.35 * mult)),
    shoppingViews: Math.round((65540 + (state.flows.length - 8) * 1420) * (0.45 + 0.55 * mult)),
    storeDynamics: Math.round((316 + state.flows.length) * (0.65 + 0.35 * mult))
  };
}

// ==================== RENDER LEFT SIDEBAR ====================
function renderSidebar() {
  const data = computeSankeyData();

  animateCountUp(document.getElementById('sidebarTotalEarning1'), data.totalEarning, fmtCurrency, 420);
  animateCountUp(document.getElementById('sidebarTotalEarning2'), data.totalEarning, fmtCurrency, 420);
  animateCountUp(document.getElementById('sidebarPercentVal'), data.completionPct, function (v) { return Math.round(v) + '%'; }, 420);

  const gHtml = '<span class="text-[8px]">▲</span> ' + data.growthPct + '%';
  const g1 = document.getElementById('sidebarGrowth1');
  const g2 = document.getElementById('sidebarGrowth2');
  if (g1) g1.innerHTML = gHtml;
  if (g2) g2.innerHTML = gHtml;

  const compareEl = document.getElementById('sidebarCompareText');
  if (compareEl) {
    compareEl.textContent = 'Compared to ' + fmtCurrency(Math.round(data.totalEarning * 1.66)) + ' last year';
  }

  // 1. Sidebar Donut Gauge (Chart.js)
  destroyChart('sidebarDonut');
  const donutCanvas = document.getElementById('sidebarDonutCanvas');
  if (donutCanvas) {
    const ctx = donutCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 72, 72);
    grad.addColorStop(0, '#059669');
    grad.addColorStop(0.55, '#14B8A6');
    grad.addColorStop(1, '#F59E0B');

    chartRegistry.sidebarDonut = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Achieved', 'Remaining'],
        datasets: [{
          data: [data.completionPct, Math.max(0, 100 - data.completionPct)],
          backgroundColor: [grad, '#E5ECEA'],
          borderWidth: 0,
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '76%',
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            backgroundColor: '#132A24',
            padding: 8,
            callbacks: {
              label: function (c) { return c.label + ': ' + c.parsed + '%'; }
            }
          }
        }
      }
    });
  }

  // 2. Sidebar Featured Dual Smooth Sparkline (Chart.js)
  destroyChart('sidebarSparkline');
  const sparkCanvas = document.getElementById('sidebarSparklineCanvas');
  if (sparkCanvas) {
    const m = data.mult;
    const s1 = [22, 34, 48, 41, 62, 54, 43, 47].map(function (v) { return Math.round(v * (0.8 + 0.2 * m)); });
    const s2 = [18, 28, 39, 51, 46, 38, 45, 40].map(function (v) { return Math.round(v * (0.8 + 0.2 * m)); });
    chartRegistry.sidebarSparkline = new Chart(sparkCanvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'],
        datasets: [
          {
            label: 'Revenue Stream',
            data: s1,
            borderColor: '#FBBF24',
            borderWidth: 2.2,
            tension: 0.46,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBackgroundColor: '#FBBF24',
            fill: false
          },
          {
            label: 'Baseline',
            data: s2,
            borderColor: '#99F6E4',
            borderWidth: 1.8,
            tension: 0.46,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBackgroundColor: '#99F6E4',
            fill: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#132A24',
            titleFont: { size: 11 },
            bodyFont: { size: 11 },
            padding: 8
          }
        },
        scales: {
          x: { display: false },
          y: { display: false, min: 0 }
        }
      }
    });
  }

  // 3. Featured Card 3 Mini Progress Bars
  const miniBarsEl = document.getElementById('sidebarMiniBars');
  if (miniBarsEl) {
    const total = Math.max(1, data.totalAll);
    const bars = [
      { label: 'Sales', pct: Math.min(95, Math.max(18, Math.round((data.midNodes[0].amount / total) * 180 + 38))), color: 'bg-white' },
      { label: 'Product', pct: Math.min(95, Math.max(22, Math.round((data.midNodes[1].amount / total) * 100 + 18))), color: 'bg-accent-400' },
      { label: 'Startup', pct: Math.min(95, Math.max(20, Math.round((data.midNodes[2].amount / total) * 140 + 28))), color: 'bg-emerald-200' }
    ];
    miniBarsEl.innerHTML = bars.map(function (b) {
      return '<div class="flex items-center justify-between gap-3 cursor-pointer group" data-mini-filter="' + escapeHtml(b.label) + '">' +
        '<div class="flex items-center gap-2 min-w-[68px]">' +
          '<span class="w-2 h-2 rounded-full border border-white/80 group-hover:bg-white transition-colors"></span>' +
          '<span class="text-white/90 group-hover:text-white font-medium">' + escapeHtml(b.label) + '</span>' +
        '</div>' +
        '<div class="flex-1 h-1.5 bg-white/20 rounded-full overflow-hidden">' +
          '<div class="h-full rounded-full ' + b.color + ' transition-all duration-500" style="width:' + b.pct + '%"></div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  // 4. Category Breakdown List (10 Rows)
  const catListEl = document.getElementById('sidebarCategoryList');
  const clearCatBtn = document.getElementById('clearSidebarCatBtn');
  if (clearCatBtn) {
    clearCatBtn.classList.toggle('hidden', !state.selectedSidebarCategory);
  }
  if (catListEl) {
    const flowCounts = {};
    state.flows.forEach(function (f) {
      flowCounts[f.category] = (flowCounts[f.category] || 0) + Math.round((Number(f.amount) || 0) / 80);
    });
    catListEl.innerHTML = SIDEBAR_BASE_CATEGORIES.map(function (c) {
      const extra = flowCounts[c.name] || 0;
      const primaryVal = Math.round((c.val + extra) * (0.75 + 0.25 * data.mult));
      const subVal = Math.round(c.sub * (0.75 + 0.25 * data.mult));
      const isSelected = state.selectedSidebarCategory === c.name;
      return '<li>' +
        '<button type="button" data-sidebar-cat="' + escapeHtml(c.name) + '" class="w-full flex items-center justify-between px-2 py-1 rounded-lg transition-colors ' + (isSelected ? 'bg-brand-50 text-brand-800 font-semibold' : 'hover:bg-slate-50 text-ink-700') + '">' +
          '<span class="flex items-center gap-2 min-w-0">' +
            '<span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:' + c.color + '"></span>' +
            '<span class="truncate">' + escapeHtml(c.name) + '</span>' +
          '</span>' +
          '<span class="flex items-center gap-3 shrink-0 tabular-nums">' +
            '<span class="text-ink-400 text-[11px]">' + fmtNumber(subVal) + '</span>' +
            '<span class="font-semibold text-ink-900 min-w-[38px] text-right">' + fmtNumber(primaryVal) + '</span>' +
          '</span>' +
        '</button>' +
      '</li>';
    }).join('');
  }
}

// ==================== RENDER OVERVIEW SANKEY DIAGRAM ====================
function renderSankey() {
  const data = computeSankeyData();
  const ribbonsGroup = document.getElementById('sankeyRibbonsGroup');
  const labelsGroup = document.getElementById('sankeyLabelsGroup');
  const nodesLayer = document.getElementById('sankeyNodesLayer');
  const zoomWrapper = document.getElementById('sankeyZoomWrapper');

  if (!ribbonsGroup || !nodesLayer) return;

  if (zoomWrapper) {
    zoomWrapper.style.transform = 'scale(' + state.sankeyZoom + ')';
  }

  // Update Timeline Pills UI
  document.querySelectorAll('.timeline-btn').forEach(function (btn) {
    const isAct = btn.getAttribute('data-range') === state.timeline;
    btn.className = isAct
      ? 'timeline-btn active px-3.5 py-1 rounded-full text-[11.5px] font-semibold bg-brand-600 text-white shadow-sm transition-all'
      : 'timeline-btn px-3.5 py-1 rounded-full text-[11.5px] font-semibold text-ink-500 hover:text-ink-900 transition-all';
  });

  // Update Bottom 3 KPI Counters
  animateCountUp(document.getElementById('kpiTrendGoods'), data.trendGoods, fmtNumber, 460);
  animateCountUp(document.getElementById('kpiShoppingViews'), data.shoppingViews, fmtNumber, 460);
  animateCountUp(document.getElementById('kpiStoreDynamics'), data.storeDynamics, fmtNumber, 460);

  // Update Cross-Filter Banner
  const banner = document.getElementById('sankeyFilterBanner');
  const filterName = document.getElementById('sankeyFilterName');
  if (banner && filterName) {
    if (state.selectedSankeyNode) {
      banner.classList.remove('hidden');
      filterName.textContent = state.selectedSankeyNode;
    } else {
      banner.classList.add('hidden');
    }
  }

  // Ribbon geometry coordinates (viewBox 0 0 920 360)
  // Left source card right edge: x=178, centerY=180
  // Mid cards: x=352..512 (width 160), centers Y = 64, 178, 292
  // Right cards: x=712..880 (width 168), centers Y = 64, 178, 292
  const strokeScale = state.thickRibbons ? 1 : 0.62;
  const leftLinks = [
    { id: 'Finance->Sales', from: 'Finance', to: 'Sales', y1: 162, y2: 64, amount: data.midNodes[0].amount, grad: 'url(#gradCyanAmber1)', width: Math.round(28 * strokeScale) },
    { id: 'Finance->Investments', from: 'Finance', to: 'Investments', y1: 180, y2: 178, amount: data.midNodes[1].amount, grad: 'url(#gradCyanAmber2)', width: Math.round(32 * strokeScale) },
    { id: 'Finance->Startup', from: 'Finance', to: 'Startup', y1: 198, y2: 292, amount: data.midNodes[2].amount, grad: 'url(#gradCyanAmber1)', width: Math.round(26 * strokeScale) }
  ];

  const rightLinks = [
    { id: 'Sales->Main projects', from: 'Sales', to: 'Main projects', y1: 52, y2: 52, amount: data.pairTotals['Sales->Main projects'] || 5873 * data.mult, grad: 'url(#gradAmberEmerald1)', width: Math.round(22 * strokeScale) },
    { id: 'Sales->Development', from: 'Sales', to: 'Development', y1: 76, y2: 274, amount: data.pairTotals['Sales->Development'] || 7557 * data.mult, grad: 'url(#gradAmberEmerald2)', width: Math.round(18 * strokeScale) },
    { id: 'Investments->Main projects', from: 'Investments', to: 'Main projects', y1: 164, y2: 76, amount: data.pairTotals['Investments->Main projects'] || 42300 * data.mult, grad: 'url(#gradAmberEmerald1)', width: Math.round(26 * strokeScale) },
    { id: 'Investments->Outsourcing', from: 'Investments', to: 'Outsourcing', y1: 192, y2: 294, amount: data.pairTotals['Investments->Outsourcing'] || 36355 * data.mult, grad: 'url(#gradAmberEmerald2)', width: Math.round(20 * strokeScale) },
    { id: 'Startup->Development', from: 'Startup', to: 'Development', y1: 280, y2: 178, amount: data.pairTotals['Startup->Development'] || 18540 * data.mult, grad: 'url(#gradAmberEmerald2)', width: Math.round(24 * strokeScale) },
    { id: 'Startup->Outsourcing', from: 'Startup', to: 'Outsourcing', y1: 304, y2: 304, amount: data.pairTotals['Startup->Outsourcing'] || 5447 * data.mult, grad: 'url(#gradAmberEmerald1)', width: Math.round(16 * strokeScale) }
  ];

  function bezierPath(x1, y1, x2, y2) {
    const cx = (x1 + x2) / 2;
    return 'M ' + x1 + ' ' + y1 + ' C ' + cx + ' ' + y1 + ', ' + cx + ' ' + y2 + ', ' + x2 + ' ' + y2;
  }

  let svgPaths = '';
  let svgLabels = '';
  const totalAll = Math.max(1, data.totalAll);

  leftLinks.forEach(function (l) {
    const pct = Math.round((l.amount / totalAll) * 100);
    svgPaths += '<path class="sankey-ribbon" data-from="' + escapeHtml(l.from) + '" data-to="' + escapeHtml(l.to) + '" data-amount="' + Math.round(l.amount) + '" data-pct="' + pct + '" d="' + bezierPath(172, l.y1, 356, l.y2) + '" stroke="' + l.grad + '" stroke-width="' + l.width + '" fill="none" stroke-linecap="butt" opacity="0.72" />';
    const lx = 264;
    const ly = (l.y1 + l.y2) / 2;
    svgLabels += '<g class="pointer-events-none"><rect x="' + (lx - 20) + '" y="' + (ly - 10) + '" width="40" height="20" rx="10" fill="#132A24" opacity="0.88" /><text x="' + lx + '" y="' + (ly + 3.5) + '" text-anchor="middle" fill="#FFFFFF" font-size="10" font-weight="600">' + pct + '%</text></g>';
  });

  rightLinks.forEach(function (l) {
    const pct = Math.round((l.amount / totalAll) * 100);
    svgPaths += '<path class="sankey-ribbon" data-from="' + escapeHtml(l.from) + '" data-to="' + escapeHtml(l.to) + '" data-amount="' + Math.round(l.amount) + '" data-pct="' + pct + '" d="' + bezierPath(512, l.y1, 718, l.y2) + '" stroke="' + l.grad + '" stroke-width="' + l.width + '" fill="none" stroke-linecap="butt" opacity="0.68" />';
    const lx = 615;
    const ly = (l.y1 + l.y2) / 2;
    svgLabels += '<g class="pointer-events-none"><rect x="' + (lx - 20) + '" y="' + (ly - 10) + '" width="40" height="20" rx="10" fill="#132A24" opacity="0.88" /><text x="' + lx + '" y="' + (ly + 3.5) + '" text-anchor="middle" fill="#FFFFFF" font-size="10" font-weight="600">' + pct + '%</text></g>';
  });

  ribbonsGroup.innerHTML = svgPaths;
  if (labelsGroup) {
    labelsGroup.innerHTML = svgLabels;
    labelsGroup.classList.toggle('hidden', !state.showFlowLabels);
  }

  // Render HTML Node Cards (positioned via exact % matching 920x360 viewBox)
  const sel = state.selectedSankeyNode;
  let nodesHtml = '';

  // Left Source Node: Finance
  nodesHtml += '<div data-node-id="Finance" data-node-amount="' + Math.round(data.totalAll) + '" data-node-growth="200" class="sankey-node node-source-card pointer-events-auto cursor-pointer absolute rounded-2xl shadow-card border border-slate-100/90 p-5 flex flex-col justify-between ' + (sel === 'Finance' ? 'active-selected' : '') + '" style="left:1.5%; top:33%; width:17.5%; height:34%;">' +
    '<div class="text-ink-900"><i data-lucide="crown" class="w-4 h-4 text-brand-600"></i></div>' +
    '<div>' +
      '<p class="text-[14.5px] font-bold text-ink-900 leading-tight">Finance</p>' +
      '<p class="text-[10.5px] text-ink-400 mt-1">Increased by 200%</p>' +
    '</div>' +
  '</div>';

  // Middle 3 Amber-Coral Nodes
  data.midNodes.forEach(function (n, idx) {
    const topPct = idx === 0 ? 5 : idx === 1 ? 36.5 : 68;
    nodesHtml += '<div data-node-id="' + escapeHtml(n.id) + '" data-node-amount="' + Math.round(n.amount) + '" data-node-growth="' + n.growth + '" class="sankey-node node-mid-card pointer-events-auto cursor-pointer absolute rounded-2xl shadow-amber-glow px-5 py-4 text-white flex flex-col justify-center ' + (sel === n.id ? 'active-selected' : '') + '" style="left:38.2%; top:' + topPct + '%; width:18.2%; height:26.5%;">' +
      '<p class="text-[11.5px] font-medium text-white/90 leading-tight">' + escapeHtml(n.label) + '</p>' +
      '<p class="text-[18px] font-bold tracking-tight mt-0.5 leading-snug">' + fmtCurrency(n.amount) + '</p>' +
      '<p class="text-[9.5px] text-white/80 mt-0.5">' + n.growth + '% more than last year</p>' +
    '</div>';
  });

  // Right 3 Deep Emerald-Teal Nodes
  data.rightNodes.forEach(function (n, idx) {
    const topPct = idx === 0 ? 5 : idx === 1 ? 36.5 : 68;
    nodesHtml += '<div data-node-id="' + escapeHtml(n.id) + '" data-node-amount="' + Math.round(n.amount) + '" data-node-growth="' + n.growth + '" class="sankey-node node-right-card pointer-events-auto cursor-pointer absolute rounded-2xl shadow-emerald-glow px-5 py-4 text-white flex flex-col justify-center ' + (sel === n.id ? 'active-selected' : '') + '" style="left:77.5%; top:' + topPct + '%; width:19%; height:26.5%;">' +
      '<p class="text-[11.5px] font-medium text-white/90 leading-tight">' + escapeHtml(n.label) + '</p>' +
      '<p class="text-[18px] font-bold tracking-tight mt-0.5 leading-snug">' + fmtCurrency(n.amount) + '</p>' +
      '<p class="text-[9.5px] text-white/80 mt-0.5">' + n.growth + '% more than last year</p>' +
    '</div>';
  });

  nodesLayer.innerHTML = nodesHtml;
  refreshIcons();
  bindSankeyInteractions();
}

function bindSankeyInteractions() {
  const tooltip = document.getElementById('sankeyTooltip');
  const stTitle = document.getElementById('stTitle');
  const stValue = document.getElementById('stValue');
  const stMeta = document.getElementById('stMeta');

  const ribbons = document.querySelectorAll('.sankey-ribbon');
  const nodes = document.querySelectorAll('.sankey-node');

  function moveTooltip(e) {
    if (!tooltip) return;
    const x = Math.min(window.innerWidth - 245, e.clientX + 14);
    const y = Math.min(window.innerHeight - 95, e.clientY + 14);
    tooltip.style.left = x + 'px';
    tooltip.style.top = y + 'px';
  }

  function resetHighlight() {
    ribbons.forEach(function (r) { r.classList.remove('dimmed', 'highlighted'); });
    nodes.forEach(function (n) { n.classList.remove('dimmed'); });
    if (tooltip) tooltip.classList.add('hidden');
  }

  ribbons.forEach(function (r) {
    r.addEventListener('mouseenter', function (e) {
      const from = r.getAttribute('data-from');
      const to = r.getAttribute('data-to');
      const amt = Number(r.getAttribute('data-amount')) || 0;
      const pct = r.getAttribute('data-pct');

      ribbons.forEach(function (other) {
        if (other === r) other.classList.add('highlighted');
        else other.classList.add('dimmed');
      });
      nodes.forEach(function (n) {
        const nid = n.getAttribute('data-node-id');
        if (nid !== from && nid !== to) n.classList.add('dimmed');
      });
      if (tooltip && stTitle && stValue && stMeta) {
        stTitle.textContent = from + ' → ' + to;
        stValue.textContent = fmtCurrency(amt);
        stMeta.textContent = pct + '% of total capital flow (' + state.timeline + ')';
        tooltip.classList.remove('hidden');
        moveTooltip(e);
      }
    });
    r.addEventListener('mousemove', moveTooltip);
    r.addEventListener('mouseleave', resetHighlight);
    r.addEventListener('click', function () {
      const target = r.getAttribute('data-to');
      toggleSankeyNodeFilter(target);
    });
  });

  nodes.forEach(function (n) {
    n.addEventListener('mouseenter', function (e) {
      const nid = n.getAttribute('data-node-id');
      const amt = Number(n.getAttribute('data-node-amount')) || 0;
      const gr = n.getAttribute('data-node-growth');

      ribbons.forEach(function (r) {
        if (r.getAttribute('data-from') === nid || r.getAttribute('data-to') === nid) {
          r.classList.add('highlighted');
        } else {
          r.classList.add('dimmed');
        }
      });
      if (tooltip && stTitle && stValue && stMeta) {
        stTitle.textContent = nid + ' Node';
        stValue.textContent = fmtCurrency(amt);
        stMeta.textContent = '+' + gr + '% vs last year • Click to filter ledger';
        tooltip.classList.remove('hidden');
        moveTooltip(e);
      }
    });
    n.addEventListener('mousemove', moveTooltip);
    n.addEventListener('mouseleave', resetHighlight);
    n.addEventListener('click', function () {
      const nid = n.getAttribute('data-node-id');
      if (nid === 'Finance') {
        state.selectedSankeyNode = null;
        tableStates.overview.filter = 'ALL';
        tableStates.overview.page = 1;
        renderSankey();
        renderTable('overview');
        showToast('Showing all Finance flows');
      } else {
        toggleSankeyNodeFilter(nid);
      }
    });
  });
}

function toggleSankeyNodeFilter(nodeId) {
  if (state.selectedSankeyNode === nodeId) {
    state.selectedSankeyNode = null;
  } else {
    state.selectedSankeyNode = nodeId;
    showToast('Filtered ledger by ' + nodeId);
  }
  tableStates.overview.page = 1;
  renderSankey();
  renderTable('overview');
}

// ==================== RENDER SECONDARY VIEWS (STATISTICS, DASHBOARD, ANALYTICS) ====================
function renderStatisticsView() {
  const kpiRow = document.getElementById('statsKpiRow');
  const totalActual = state.benchmarks.reduce(function (s, b) { return s + (Number(b.actual) || 0); }, 0);
  const totalTarget = state.benchmarks.reduce(function (s, b) { return s + (Number(b.target) || 0); }, 0);
  const avgVar = state.benchmarks.length ? (state.benchmarks.reduce(function (s, b) { return s + (Number(b.variance) || 0); }, 0) / state.benchmarks.length).toFixed(1) : '0.0';
  const activeCount = state.benchmarks.filter(function (b) { return b.status === 'Active'; }).length;

  if (kpiRow) {
    kpiRow.innerHTML = [
      { label: 'Total Actual Volume', val: fmtCurrency(totalActual), badge: '+12.4%', icon: 'trending-up', color: 'text-brand-600 bg-brand-50' },
      { label: 'Target Allocation', val: fmtCurrency(totalTarget), badge: 'On Track', icon: 'target', color: 'text-teal-600 bg-teal-50' },
      { label: 'Avg Variance', val: (Number(avgVar) >= 0 ? '+' : '') + avgVar + '%', badge: 'Net Positive', icon: 'activity', color: 'text-accent-600 bg-amber-50' },
      { label: 'Active Benchmarks', val: activeCount + ' / ' + state.benchmarks.length, badge: 'Monitored', icon: 'check-circle-2', color: 'text-brand-700 bg-emerald-50' }
    ].map(function (k) {
      return '<div class="bg-white rounded-2xl p-4 shadow-card border border-slate-100 flex items-center justify-between">' +
        '<div>' +
          '<p class="text-[11px] font-medium text-ink-400">' + k.label + '</p>' +
          '<p class="text-[22px] font-bold text-ink-900 mt-1">' + k.val + '</p>' +
          '<span class="inline-block mt-1 text-[10.5px] font-semibold text-brand-600">' + k.badge + '</span>' +
        '</div>' +
        '<div class="w-10 h-10 rounded-xl flex items-center justify-center ' + k.color + '"><i data-lucide="' + k.icon + '" class="w-5 h-5"></i></div>' +
      '</div>';
    }).join('');
  }

  // Range button styles
  document.querySelectorAll('.stat-range-btn').forEach(function (btn) {
    const isAct = btn.getAttribute('data-stat-range') === state.statRange;
    btn.className = isAct
      ? 'stat-range-btn active px-3 py-1 rounded-full text-xs font-semibold bg-brand-600 text-white'
      : 'stat-range-btn px-3 py-1 rounded-full text-xs font-semibold text-ink-500 hover:text-ink-900';
  });

  // Area Chart
  destroyChart('statsArea');
  const areaCanvas = document.getElementById('statsAreaChart');
  if (areaCanvas) {
    const ctx = areaCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 260);
    grad.addColorStop(0, 'rgba(5, 150, 105, 0.28)');
    grad.addColorStop(1, 'rgba(5, 150, 105, 0.0)');

    const datasetsByRange = {
      '7D': { labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], rev: [12400, 14800, 13900, 16200, 18400, 17100, 19800], margin: [8200, 9600, 9100, 10900, 12600, 11800, 13400] },
      '30D': { labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6'], rev: [42000, 48500, 46200, 54900, 61200, 68400], margin: [27500, 31900, 30400, 36800, 41200, 46100] },
      '1Y': { labels: ['Q1', 'Q2', 'Q3', 'Q4'], rev: [148000, 179000, 204000, 246000], margin: [98000, 119000, 138000, 169000] }
    };
    const d = datasetsByRange[state.statRange] || datasetsByRange['30D'];
    const boost = Math.round(totalActual * 0.05);

    chartRegistry.statsArea = new Chart(ctx, {
      type: 'line',
      data: {
        labels: d.labels,
        datasets: [
          {
            label: 'Gross Revenue',
            data: d.rev.map(function (v) { return v + boost; }),
            borderColor: '#059669',
            backgroundColor: grad,
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 3.5,
            pointBackgroundColor: '#FFFFFF',
            pointBorderColor: '#059669',
            pointBorderWidth: 2
          },
          {
            label: 'Net Margin',
            data: d.margin,
            borderColor: '#F59E0B',
            backgroundColor: 'transparent',
            fill: false,
            tension: 0.4,
            borderWidth: 2.2,
            borderDash: [5, 4],
            pointRadius: 3,
            pointBackgroundColor: '#F59E0B'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 10, usePointStyle: true, font: { size: 11 } } },
          tooltip: {
            backgroundColor: '#132A24',
            padding: 10,
            callbacks: { label: function (c) { return c.dataset.label + ': ' + fmtCurrency(c.parsed.y); } }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#647D76', font: { size: 11 } } },
          y: { grid: { color: '#EEF2F1', borderDash: [4, 4] }, ticks: { color: '#647D76', font: { size: 11 }, callback: function (v) { return '$' + (v / 1000) + 'k'; } } }
        }
      }
    });
  }

  // Bar Chart (Click bar to filter statistics table)
  destroyChart('statsBar');
  const barCanvas = document.getElementById('statsBarChart');
  if (barCanvas) {
    const labels = state.benchmarks.slice(0, 6).map(function (b) { return b.category; });
    const values = state.benchmarks.slice(0, 6).map(function (b) { return Number(b.actual) || 0; });
    chartRegistry.statsBar = new Chart(barCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'Actual Volume',
          data: values,
          backgroundColor: ['#059669', '#0D9488', '#14B8A6', '#F59E0B', '#F97316', '#047857'],
          borderRadius: 8,
          maxBarThickness: 28
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: function (_evt, elements) {
          if (elements.length > 0) {
            const cat = labels[elements[0].index];
            tableStates.statistics.filter = tableStates.statistics.filter === cat ? 'ALL' : cat;
            tableStates.statistics.page = 1;
            renderTable('statistics');
            showToast(tableStates.statistics.filter === 'ALL' ? 'Cleared category filter' : 'Filtered benchmarks by ' + cat);
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#132A24',
            padding: 10,
            callbacks: { label: function (c) { return fmtCurrency(c.parsed.y); } }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#647D76', font: { size: 10.5 } } },
          y: { grid: { color: '#EEF2F1' }, ticks: { color: '#647D76', font: { size: 10.5 }, callback: function (v) { return '$' + (v / 1000) + 'k'; } } }
        }
      }
    });
  }

  renderTable('statistics');
  refreshIcons();
}

function renderDashboardView() {
  const kpiRow = document.getElementById('dashKpiRow');
  const totalBudget = state.projects.reduce(function (s, p) { return s + (Number(p.budget) || 0); }, 0);
  const avgProg = state.projects.length ? Math.round(state.projects.reduce(function (s, p) { return s + (Number(p.progress) || 0); }, 0) / state.projects.length) : 0;
  const activeProj = state.projects.filter(function (p) { return p.status === 'Active'; }).length;

  if (kpiRow) {
    kpiRow.innerHTML = [
      { label: 'Total Project Budget', val: fmtCurrency(totalBudget), badge: 'FY 2026', icon: 'wallet', color: 'text-brand-600 bg-brand-50' },
      { label: 'Avg Milestone Progress', val: avgProg + '%', badge: '+6% this month', icon: 'gauge', color: 'text-teal-600 bg-teal-50' },
      { label: 'Active Initiatives', val: String(activeProj), badge: 'On Schedule', icon: 'layers', color: 'text-accent-600 bg-amber-50' },
      { label: 'Portfolio Health', val: '94 / 100', badge: 'Optimal', icon: 'shield-check', color: 'text-brand-700 bg-emerald-50' }
    ].map(function (k) {
      return '<div class="bg-white rounded-2xl p-4 shadow-card border border-slate-100 flex items-center justify-between">' +
        '<div>' +
          '<p class="text-[11px] font-medium text-ink-400">' + k.label + '</p>' +
          '<p class="text-[22px] font-bold text-ink-900 mt-1">' + k.val + '</p>' +
          '<span class="inline-block mt-1 text-[10.5px] font-semibold text-brand-600">' + k.badge + '</span>' +
        '</div>' +
        '<div class="w-10 h-10 rounded-xl flex items-center justify-center ' + k.color + '"><i data-lucide="' + k.icon + '" class="w-5 h-5"></i></div>' +
      '</div>';
    }).join('');
  }

  // Stacked Bar Chart
  destroyChart('dashStacked');
  const stackedCanvas = document.getElementById('dashStackedChart');
  if (stackedCanvas) {
    chartRegistry.dashStacked = new Chart(stackedCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: ['Q1', 'Q2', 'Q3', 'Q4'],
        datasets: [
          { label: 'Main projects', data: [42, 49, 54, 62], backgroundColor: '#059669', borderRadius: 6 },
          { label: 'Development', data: [34, 38, 44, 51], backgroundColor: '#14B8A6', borderRadius: 6 },
          { label: 'Outsourcing', data: [14, 18, 16, 21], backgroundColor: '#F59E0B', borderRadius: 6 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } },
          tooltip: { backgroundColor: '#132A24', padding: 10, callbacks: { label: function (c) { return c.dataset.label + ': $' + c.parsed.y + 'k'; } } }
        },
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: { stacked: true, grid: { color: '#EEF2F1' }, ticks: { callback: function (v) { return '$' + v + 'k'; } } }
        }
      }
    });
  }

  // Donut Chart (Click slice to filter Projects table)
  destroyChart('dashDonut');
  const donutCanvas = document.getElementById('dashDonutChart');
  if (donutCanvas) {
    const deptMap = {};
    state.projects.forEach(function (p) {
      deptMap[p.department] = (deptMap[p.department] || 0) + (Number(p.budget) || 0);
    });
    const labels = Object.keys(deptMap);
    const vals = labels.map(function (l) { return deptMap[l]; });

    chartRegistry.dashDonut = new Chart(donutCanvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: vals,
          backgroundColor: ['#059669', '#0D9488', '#F59E0B', '#EA580C'],
          borderWidth: 3,
          borderColor: '#FFFFFF'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        onClick: function (_evt, els) {
          if (els.length > 0) {
            const dept = labels[els[0].index];
            tableStates.dashboard.filter = tableStates.dashboard.filter === dept ? 'ALL' : dept;
            tableStates.dashboard.page = 1;
            renderTable('dashboard');
            showToast(tableStates.dashboard.filter === 'ALL' ? 'Showing all departments' : 'Filtered projects by ' + dept);
          }
        },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, padding: 14, font: { size: 11 } } },
          tooltip: { backgroundColor: '#132A24', padding: 10, callbacks: { label: function (c) { return c.label + ': ' + fmtCurrency(c.parsed); } } }
        }
      }
    });
  }

  renderTable('dashboard');
  refreshIcons();
}

function renderAnalyticsView() {
  const kpiRow = document.getElementById('analyticsKpiRow');
  const totalSessions = state.channels.reduce(function (s, c) { return s + (Number(c.sessions) || 0); }, 0);
  const totalConv = state.channels.reduce(function (s, c) { return s + (Number(c.conversions) || 0); }, 0);
  const totalRev = state.channels.reduce(function (s, c) { return s + (Number(c.revenue) || 0); }, 0);
  const cvr = totalSessions > 0 ? ((totalConv / totalSessions) * 100).toFixed(2) : '0.00';

  if (kpiRow) {
    kpiRow.innerHTML = [
      { label: 'Total Sessions', val: fmtNumber(totalSessions), badge: '+18.2%', icon: 'users', color: 'text-brand-600 bg-brand-50' },
      { label: 'Total Conversions', val: fmtNumber(totalConv), badge: '+9.4%', icon: 'zap', color: 'text-accent-600 bg-amber-50' },
      { label: 'Conversion Rate', val: cvr + '%', badge: 'Above Avg', icon: 'percent', color: 'text-teal-600 bg-teal-50' },
      { label: 'Attributed Revenue', val: fmtCurrency(totalRev), badge: 'Verified', icon: 'dollar-sign', color: 'text-brand-700 bg-emerald-50' }
    ].map(function (k) {
      return '<div class="bg-white rounded-2xl p-4 shadow-card border border-slate-100 flex items-center justify-between">' +
        '<div>' +
          '<p class="text-[11px] font-medium text-ink-400">' + k.label + '</p>' +
          '<p class="text-[22px] font-bold text-ink-900 mt-1">' + k.val + '</p>' +
          '<span class="inline-block mt-1 text-[10.5px] font-semibold text-brand-600">' + k.badge + '</span>' +
        '</div>' +
        '<div class="w-10 h-10 rounded-xl flex items-center justify-center ' + k.color + '"><i data-lucide="' + k.icon + '" class="w-5 h-5"></i></div>' +
      '</div>';
    }).join('');
  }

  document.querySelectorAll('.analytics-metric-btn').forEach(function (btn) {
    const isAct = btn.getAttribute('data-analytics-metric') === state.analyticsMetric;
    btn.className = isAct
      ? 'analytics-metric-btn active px-3 py-1 rounded-full text-xs font-semibold bg-brand-600 text-white'
      : 'analytics-metric-btn px-3 py-1 rounded-full text-xs font-semibold text-ink-500 hover:text-ink-900';
  });

  // Mixed Chart
  destroyChart('analyticsMixed');
  const mixedCanvas = document.getElementById('analyticsMixedChart');
  if (mixedCanvas) {
    const labels = state.channels.map(function (c) { return c.channel.split(' ')[0]; });
    const metricKey = state.analyticsMetric;
    const barVals = state.channels.map(function (c) { return Number(c[metricKey]) || 0; });
    const cvrVals = state.channels.map(function (c) {
      const s = Number(c.sessions) || 1;
      return Number(((Number(c.conversions) / s) * 100).toFixed(1));
    });

    chartRegistry.analyticsMixed = new Chart(mixedCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          {
            type: 'bar',
            label: metricKey.charAt(0).toUpperCase() + metricKey.slice(1),
            data: barVals,
            backgroundColor: 'rgba(13, 148, 136, 0.82)',
            borderRadius: 8,
            maxBarThickness: 32,
            yAxisID: 'y'
          },
          {
            type: 'line',
            label: 'CVR (%)',
            data: cvrVals,
            borderColor: '#F59E0B',
            backgroundColor: '#F59E0B',
            borderWidth: 2.5,
            tension: 0.35,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } },
          tooltip: { backgroundColor: '#132A24', padding: 10 }
        },
        scales: {
          x: { grid: { display: false } },
          y: { position: 'left', grid: { color: '#EEF2F1' } },
          y1: { position: 'right', grid: { display: false }, ticks: { callback: function (v) { return v + '%'; } } }
        }
      }
    });
  }

  // Polar Area Chart
  destroyChart('analyticsPolar');
  const polarCanvas = document.getElementById('analyticsPolarChart');
  if (polarCanvas) {
    chartRegistry.analyticsPolar = new Chart(polarCanvas.getContext('2d'), {
      type: 'polarArea',
      data: {
        labels: state.channels.slice(0, 5).map(function (c) { return c.category; }),
        datasets: [{
          data: state.channels.slice(0, 5).map(function (c) { return Math.round((Number(c.revenue) || 0) / 1000); }),
          backgroundColor: [
            'rgba(5, 150, 105, 0.72)',
            'rgba(13, 148, 136, 0.72)',
            'rgba(245, 158, 11, 0.72)',
            'rgba(234, 88, 12, 0.68)',
            'rgba(20, 184, 166, 0.68)'
          ],
          borderWidth: 1,
          borderColor: '#FFFFFF'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, font: { size: 10.5 } } },
          tooltip: { backgroundColor: '#132A24', callbacks: { label: function (c) { return c.label + ': $' + c.parsed.r + 'k'; } } }
        }
      }
    });
  }

  renderTable('analytics');
  refreshIcons();
}

// ==================== UNIFIED INTERACTIVE CRUD TABLE ENGINE ====================
function getTableSchema(scope) {
  if (scope === 'overview') {
    return {
      items: state.flows,
      filterField: 'category',
      filterLabel: 'All Categories',
      filterOptions: ['Business', 'Finance', 'Travel', 'Presentation', 'Startup', 'Development', 'Design', 'Product', 'Research', 'Other'],
      columns: [
        { key: 'name', label: 'Flow Stream' },
        { key: 'source', label: 'Route' },
        { key: 'category', label: 'Category' },
        { key: 'amount', label: 'Amount' },
        { key: 'status', label: 'Status' }
      ]
    };
  }
  if (scope === 'statistics') {
    return {
      items: state.benchmarks,
      filterField: 'category',
      filterLabel: 'All Categories',
      filterOptions: ['Business', 'Finance', 'Travel', 'Presentation', 'Startup', 'Development', 'Design', 'Product'],
      columns: [
        { key: 'metric', label: 'Metric Name' },
        { key: 'category', label: 'Category' },
        { key: 'target', label: 'Target' },
        { key: 'actual', label: 'Actual' },
        { key: 'status', label: 'Status' }
      ]
    };
  }
  if (scope === 'dashboard') {
    return {
      items: state.projects,
      filterField: 'department',
      filterLabel: 'All Departments',
      filterOptions: ['Main projects', 'Development', 'Outsourcing'],
      columns: [
        { key: 'name', label: 'Project' },
        { key: 'department', label: 'Department' },
        { key: 'budget', label: 'Budget' },
        { key: 'progress', label: 'Progress' },
        { key: 'status', label: 'Status' }
      ]
    };
  }
  return {
    items: state.channels,
    filterField: 'category',
    filterLabel: 'All Types',
    filterOptions: ['Inbound', 'Paid', 'Referral', 'Product', 'Retention', 'Events'],
    columns: [
      { key: 'channel', label: 'Channel' },
      { key: 'category', label: 'Type' },
      { key: 'sessions', label: 'Sessions' },
      { key: 'revenue', label: 'Revenue' },
      { key: 'status', label: 'Status' }
    ]
  };
}

function renderTable(scope) {
  const mount = document.getElementById('tableMount-' + scope);
  if (!mount) return;
  const schema = getTableSchema(scope);
  const ts = tableStates[scope];

  // Filter pipeline
  let rows = schema.items.filter(function (item) {
    if (scope === 'overview' && state.selectedSankeyNode) {
      if (item.source !== state.selectedSankeyNode && item.target !== state.selectedSankeyNode) return false;
    }
    if (scope === 'overview' && state.selectedSidebarCategory) {
      if (item.category !== state.selectedSidebarCategory) return false;
    }
    if (ts.filter !== 'ALL' && item[schema.filterField] !== ts.filter) return false;
    if (ts.status !== 'ALL' && item.status !== ts.status) return false;
    if (ts.search.trim()) {
      const q = ts.search.trim().toLowerCase();
      const hay = Object.values(item).join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  // Sort
  rows.sort(function (a, b) {
    const va = a[ts.sortKey];
    const vb = b[ts.sortKey];
    let cmp = 0;
    if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
    else cmp = String(va || '').localeCompare(String(vb || ''));
    return ts.sortDir === 'asc' ? cmp : -cmp;
  });

  // Pagination
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / ts.pageSize));
  if (ts.page > totalPages) ts.page = totalPages;
  const startIdx = (ts.page - 1) * ts.pageSize;
  const pageRows = rows.slice(startIdx, startIdx + ts.pageSize);

  // Clean stale selections
  const validIds = new Set(schema.items.map(function (i) { return i.id; }));
  Array.from(ts.selectedIds).forEach(function (id) { if (!validIds.has(id)) ts.selectedIds.delete(id); });
  const allPageSelected = pageRows.length > 0 && pageRows.every(function (r) { return ts.selectedIds.has(r.id); });

  // Build Controls Toolbar
  let html = '<div class="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">' +
    '<div class="flex flex-wrap items-center gap-2.5 flex-1">' +
      '<div class="relative flex-1 min-w-[190px] max-w-[270px]">' +
        '<i data-lucide="search" class="w-3.5 h-3.5 text-ink-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"></i>' +
        '<input type="text" data-table-search="' + scope + '" value="' + escapeHtml(ts.search) + '" placeholder="Filter records..." class="w-full h-9 pl-8 pr-3 rounded-xl bg-[#F4F7F6] border border-transparent focus:bg-white focus:border-brand-400 text-[12.5px] outline-none transition-all" />' +
      '</div>' +
      '<select data-table-filter="' + scope + '" class="h-9 px-3 rounded-xl bg-[#F4F7F6] border border-transparent focus:bg-white focus:border-brand-400 text-[12px] text-ink-700 outline-none cursor-pointer">' +
        '<option value="ALL">' + escapeHtml(schema.filterLabel) + '</option>' +
        schema.filterOptions.map(function (opt) {
          return '<option value="' + escapeHtml(opt) + '"' + (ts.filter === opt ? ' selected' : '') + '>' + escapeHtml(opt) + '</option>';
        }).join('') +
      '</select>' +
      '<select data-table-status="' + scope + '" class="h-9 px-3 rounded-xl bg-[#F4F7F6] border border-transparent focus:bg-white focus:border-brand-400 text-[12px] text-ink-700 outline-none cursor-pointer">' +
        '<option value="ALL">All Statuses</option>' +
        ['Active', 'Review', 'Pending'].map(function (st) {
          return '<option value="' + st + '"' + (ts.status === st ? ' selected' : '') + '>' + st + '</option>';
        }).join('') +
      '</select>' +
    '</div>' +
    '<div class="flex items-center gap-2 text-[12px] text-ink-500">' +
      '<span>Rows:</span>' +
      '<select data-table-pagesize="' + scope + '" class="h-9 px-2.5 rounded-xl bg-[#F4F7F6] text-[12px] text-ink-700 outline-none cursor-pointer">' +
        [5, 10, 20].map(function (n) {
          return '<option value="' + n + '"' + (ts.pageSize === n ? ' selected' : '') + '>' + n + '</option>';
        }).join('') +
      '</select>' +
    '</div>' +
  '</div>';

  // Bulk Action Bar
  if (ts.selectedIds.size > 0) {
    html += '<div class="mb-3 px-4 py-2.5 rounded-xl bg-brand-50 border border-brand-200 flex flex-wrap items-center justify-between gap-2 animate-fade-up">' +
      '<span class="text-[12.5px] font-semibold text-brand-800">' + ts.selectedIds.size + ' item(s) selected</span>' +
      '<div class="flex items-center gap-2">' +
        '<button type="button" data-bulk-status="' + scope + '" data-target-status="Active" class="px-3 py-1 rounded-lg bg-white border border-brand-200 text-[11.5px] font-semibold text-brand-700 hover:bg-brand-100 transition-colors">Mark Active</button>' +
        '<button type="button" data-bulk-status="' + scope + '" data-target-status="Review" class="px-3 py-1 rounded-lg bg-white border border-amber-200 text-[11.5px] font-semibold text-amber-700 hover:bg-amber-50 transition-colors">Set Review</button>' +
        '<button type="button" data-bulk-delete="' + scope + '" class="px-3 py-1 rounded-lg bg-rose-600 text-[11.5px] font-semibold text-white hover:bg-rose-700 transition-colors">Delete Selected</button>' +
      '</div>' +
    '</div>';
  }

  // Table Wrapper (Horizontal scroll protected)
  if (pageRows.length === 0) {
    html += '<div class="py-12 text-center border border-dashed border-slate-200 rounded-2xl bg-[#FAFDFC]">' +
      '<div class="w-11 h-11 rounded-2xl bg-emerald-50 text-brand-600 flex items-center justify-center mx-auto mb-3"><i data-lucide="search-x" class="w-5 h-5"></i></div>' +
      '<p class="text-[14px] font-semibold text-ink-900">No matching records found</p>' +
      '<p class="text-[12px] text-ink-500 mt-1 mb-4">Try adjusting your search query or active filters.</p>' +
      '<button type="button" data-reset-filters="' + scope + '" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[12px] font-semibold transition-colors">Reset Filter</button>' +
    '</div>';
  } else {
    html += '<div class="overflow-x-auto rounded-xl border border-slate-100">' +
      '<table class="w-full text-left border-collapse min-w-[660px]">' +
        '<thead>' +
          '<tr class="bg-[#F6F9F8] border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-ink-400">' +
            '<th class="py-3 px-3.5 w-10"><input type="checkbox" data-select-all="' + scope + '" ' + (allPageSelected ? 'checked' : '') + ' class="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer" /></th>' +
            schema.columns.map(function (col) {
              const isSorted = ts.sortKey === col.key;
              const arrow = isSorted ? (ts.sortDir === 'asc' ? '↑' : '↓') : '↕';
              return '<th class="py-3 px-3.5"><button type="button" data-sort-scope="' + scope + '" data-sort-key="' + col.key + '" class="inline-flex items-center gap-1 hover:text-ink-900 transition-colors ' + (isSorted ? 'text-brand-700' : '') + '">' + escapeHtml(col.label) + ' <span class="text-[10px]">' + arrow + '</span></button></th>';
            }).join('') +
            '<th class="py-3 px-3.5 text-right">Actions</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody class="divide-y divide-slate-100 text-[12.5px]">' +
          pageRows.map(function (r) {
            const checked = ts.selectedIds.has(r.id) ? 'checked' : '';
            let cells = '';
            if (scope === 'overview') {
              const avSrc = AVATARS[r.avatar] || AVATARS.nadya;
              cells =
                '<td class="py-3 px-3.5"><div class="flex items-center gap-2.5"><img src="' + avSrc + '" alt="' + escapeHtml(r.owner) + '" class="w-7 h-7 rounded-full object-cover ring-1 ring-slate-200 shrink-0" onerror="this.style.display=\'none\'" /><div><p class="font-semibold text-ink-900">' + escapeHtml(r.name) + '</p><p class="text-[11px] text-ink-400">' + escapeHtml(r.owner) + ' • ' + escapeHtml(r.date) + '</p></div></div></td>' +
                '<td class="py-3 px-3.5"><span class="inline-flex items-center gap-1 text-[11.5px] font-medium text-ink-700"><span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700">' + escapeHtml(r.source) + '</span><span>→</span><span class="px-2 py-0.5 rounded-md bg-emerald-50 text-brand-700">' + escapeHtml(r.target) + '</span></span></td>' +
                '<td class="py-3 px-3.5 text-ink-600">' + escapeHtml(r.category) + '</td>' +
                '<td class="py-3 px-3.5 font-semibold text-ink-900 tabular-nums">' + fmtCurrency(r.amount) + ' <span class="text-[10.5px] font-medium text-brand-600">+' + escapeHtml(r.growth) + '%</span></td>' +
                '<td class="py-3 px-3.5">' + statusBadgeHtml(r.status, scope, r.id) + '</td>';
            } else if (scope === 'statistics') {
              const varColor = Number(r.variance) >= 0 ? 'text-brand-600' : 'text-rose-600';
              cells =
                '<td class="py-3 px-3.5 font-semibold text-ink-900">' + escapeHtml(r.metric) + '</td>' +
                '<td class="py-3 px-3.5 text-ink-600">' + escapeHtml(r.category) + '</td>' +
                '<td class="py-3 px-3.5 text-ink-600 tabular-nums">' + fmtCurrency(r.target) + '</td>' +
                '<td class="py-3 px-3.5 font-semibold text-ink-900 tabular-nums">' + fmtCurrency(r.actual) + ' <span class="text-[11px] ' + varColor + '">(' + (Number(r.variance) >= 0 ? '+' : '') + escapeHtml(r.variance) + '%)</span></td>' +
                '<td class="py-3 px-3.5">' + statusBadgeHtml(r.status, scope, r.id) + '</td>';
            } else if (scope === 'dashboard') {
              const avSrc = AVATARS[r.avatar] || AVATARS.raka;
              cells =
                '<td class="py-3 px-3.5"><div class="flex items-center gap-2.5"><img src="' + avSrc + '" alt="' + escapeHtml(r.lead) + '" class="w-7 h-7 rounded-full object-cover ring-1 ring-slate-200 shrink-0" onerror="this.style.display=\'none\'" /><div><p class="font-semibold text-ink-900">' + escapeHtml(r.name) + '</p><p class="text-[11px] text-ink-400">' + escapeHtml(r.lead) + ' • Due ' + escapeHtml(r.deadline) + '</p></div></div></td>' +
                '<td class="py-3 px-3.5 text-ink-600">' + escapeHtml(r.department) + '</td>' +
                '<td class="py-3 px-3.5 font-semibold text-ink-900 tabular-nums">' + fmtCurrency(r.budget) + '</td>' +
                '<td class="py-3 px-3.5"><div class="flex items-center gap-2"><div class="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-brand-600 rounded-full" style="width:' + Math.min(100, Math.max(0, Number(r.progress))) + '%"></div></div><span class="text-[11px] font-semibold text-ink-700">' + escapeHtml(r.progress) + '%</span></div></td>' +
                '<td class="py-3 px-3.5">' + statusBadgeHtml(r.status, scope, r.id) + '</td>';
            } else {
              cells =
                '<td class="py-3 px-3.5 font-semibold text-ink-900">' + escapeHtml(r.channel) + '</td>' +
                '<td class="py-3 px-3.5 text-ink-600">' + escapeHtml(r.category) + '</td>' +
                '<td class="py-3 px-3.5 text-ink-700 tabular-nums">' + fmtNumber(r.sessions) + ' <span class="text-[10.5px] text-ink-400">(' + fmtNumber(r.conversions) + ' conv)</span></td>' +
                '<td class="py-3 px-3.5 font-semibold text-ink-900 tabular-nums">' + fmtCurrency(r.revenue) + '</td>' +
                '<td class="py-3 px-3.5">' + statusBadgeHtml(r.status, scope, r.id) + '</td>';
            }

            return '<tr class="data-row">' +
              '<td class="py-3 px-3.5"><input type="checkbox" data-row-select="' + scope + '" data-id="' + escapeHtml(r.id) + '" ' + checked + ' class="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer" /></td>' +
              cells +
              '<td class="py-3 px-3.5 text-right whitespace-nowrap">' +
                '<button type="button" data-view-detail="' + scope + '" data-id="' + escapeHtml(r.id) + '" class="p-1.5 rounded-lg text-ink-400 hover:text-brand-700 hover:bg-emerald-50 transition-colors" title="View Detail"><i data-lucide="eye" class="w-3.5 h-3.5"></i></button>' +
                '<button type="button" data-edit-record="' + scope + '" data-id="' + escapeHtml(r.id) + '" class="p-1.5 rounded-lg text-ink-400 hover:text-amber-600 hover:bg-amber-50 transition-colors" title="Edit"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>' +
                '<button type="button" data-delete-record="' + scope + '" data-id="' + escapeHtml(r.id) + '" class="p-1.5 rounded-lg text-ink-400 hover:text-rose-600 hover:bg-rose-50 transition-colors" title="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>' +
              '</td>' +
            '</tr>';
          }).join('') +
        '</tbody>' +
      '</table>' +
    '</div>';

    // Pagination Bar
    const endIdx = Math.min(total, startIdx + ts.pageSize);
    let pageBtns = '';
    for (let p = 1; p <= totalPages; p++) {
      pageBtns += '<button type="button" data-page-scope="' + scope + '" data-page="' + p + '" class="w-7 h-7 rounded-lg text-[11.5px] font-semibold transition-colors ' + (p === ts.page ? 'bg-brand-600 text-white' : 'text-ink-600 hover:bg-slate-100') + '">' + p + '</button>';
    }
    html += '<div class="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-ink-500">' +
      '<span>Showing <strong class="text-ink-900">' + (startIdx + 1) + '–' + endIdx + '</strong> of <strong class="text-ink-900">' + total + '</strong> records</span>' +
      '<div class="flex items-center gap-1">' +
        '<button type="button" data-page-scope="' + scope + '" data-page="' + Math.max(1, ts.page - 1) + '" ' + (ts.page === 1 ? 'disabled' : '') + ' class="px-2.5 h-7 rounded-lg border border-slate-200 text-[11.5px] font-medium disabled:opacity-40 hover:bg-slate-50">Prev</button>' +
        pageBtns +
        '<button type="button" data-page-scope="' + scope + '" data-page="' + Math.min(totalPages, ts.page + 1) + '" ' + (ts.page === totalPages ? 'disabled' : '') + ' class="px-2.5 h-7 rounded-lg border border-slate-200 text-[11.5px] font-medium disabled:opacity-40 hover:bg-slate-50">Next</button>' +
      '</div>' +
    '</div>';
  }

  mount.innerHTML = html;
  refreshIcons();
}

// ==================== CRUD MODAL & DETAIL DRAWER ====================
function getCollectionRef(scope) {
  if (scope === 'overview') return state.flows;
  if (scope === 'statistics') return state.benchmarks;
  if (scope === 'dashboard') return state.projects;
  return state.channels;
}

function openCrudModal(scope, recordId) {
  const modal = document.getElementById('crudModal');
  const titleEl = document.getElementById('crudModalTitle');
  const fieldsEl = document.getElementById('crudFieldsContainer');
  document.getElementById('crudScope').value = scope;
  document.getElementById('crudRecordId').value = recordId || '';

  const list = getCollectionRef(scope);
  const rec = recordId ? list.find(function (i) { return i.id === recordId; }) : null;
  const isEdit = Boolean(rec);

  const titles = {
    overview: isEdit ? 'Edit Financial Flow' : 'Add Financial Flow',
    statistics: isEdit ? 'Edit Statistical Benchmark' : 'Add Statistical Benchmark',
    dashboard: isEdit ? 'Edit Project' : 'Create New Project',
    analytics: isEdit ? 'Edit Acquisition Channel' : 'Add Acquisition Channel'
  };
  titleEl.textContent = titles[scope] || 'Manage Record';

  const inputCls = 'w-full h-10 px-3 rounded-xl bg-[#F4F7F6] border border-slate-200/80 focus:bg-white focus:border-brand-500 text-[13px] outline-none transition-all';
  const labelCls = 'block text-[11.5px] font-semibold text-ink-700 mb-1';

  let fHtml = '';
  if (scope === 'overview') {
    fHtml =
      '<div><label class="' + labelCls + '">Stream Name *</label><input name="name" required value="' + escapeHtml(rec ? rec.name : '') + '" placeholder="e.g. Cloud Enterprise Licensing" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Source Node</label><select name="source" class="' + inputCls + '">' + ['Sales', 'Investments', 'Startup'].map(function (o) { return '<option' + (rec && rec.source === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="' + labelCls + '">Target Node</label><select name="target" class="' + inputCls + '">' + ['Main projects', 'Development', 'Outsourcing'].map(function (o) { return '<option' + (rec && rec.target === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Amount (USD) *</label><input name="amount" type="number" min="1" required value="' + escapeHtml(rec ? rec.amount : '') + '" placeholder="12500" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
        '<div><label class="' + labelCls + '">YoY Growth (%)</label><input name="growth" type="number" value="' + escapeHtml(rec ? rec.growth : 12) + '" class="' + inputCls + '" /></div>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Category</label><select name="category" class="' + inputCls + '">' + SIDEBAR_BASE_CATEGORIES.map(function (c) { return '<option' + (rec && rec.category === c.name ? ' selected' : '') + '>' + c.name + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="' + labelCls + '">Status</label><select name="status" class="' + inputCls + '">' + ['Active', 'Review', 'Pending'].map(function (s) { return '<option' + (rec && rec.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Owner Name</label><input name="owner" value="' + escapeHtml(rec ? rec.owner : 'Nadya Pratama') + '" class="' + inputCls + '" /></div>' +
        '<div><label class="' + labelCls + '">Owner Avatar</label><select name="avatar" class="' + inputCls + '"><option value="nadya"' + (rec && rec.avatar === 'nadya' ? ' selected' : '') + '>Nadya Pratama</option><option value="raka"' + (rec && rec.avatar === 'raka' ? ' selected' : '') + '>Raka Mahendra</option><option value="clara"' + (rec && rec.avatar === 'clara' ? ' selected' : '') + '>Clara Wijaya</option></select></div>' +
      '</div>' +
      '<div><label class="' + labelCls + '">Notes</label><textarea name="notes" rows="2" class="w-full p-3 rounded-xl bg-[#F4F7F6] border border-slate-200/80 focus:bg-white focus:border-brand-500 text-[13px] outline-none">' + escapeHtml(rec ? rec.notes : '') + '</textarea></div>';
  } else if (scope === 'statistics') {
    fHtml =
      '<div><label class="' + labelCls + '">Metric Name *</label><input name="metric" required value="' + escapeHtml(rec ? rec.metric : '') + '" placeholder="e.g. Net Retention Rate" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Target Value *</label><input name="target" type="number" min="1" required value="' + escapeHtml(rec ? rec.target : '') + '" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
        '<div><label class="' + labelCls + '">Actual Value *</label><input name="actual" type="number" min="0" required value="' + escapeHtml(rec ? rec.actual : '') + '" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Category</label><select name="category" class="' + inputCls + '">' + ['Business', 'Finance', 'Travel', 'Presentation', 'Startup', 'Development', 'Design', 'Product'].map(function (o) { return '<option' + (rec && rec.category === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="' + labelCls + '">Status</label><select name="status" class="' + inputCls + '">' + ['Active', 'Review', 'Pending'].map(function (s) { return '<option' + (rec && rec.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
      '</div>';
  } else if (scope === 'dashboard') {
    fHtml =
      '<div><label class="' + labelCls + '">Project Name *</label><input name="name" required value="' + escapeHtml(rec ? rec.name : '') + '" placeholder="e.g. AI Forecasting Engine" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Department</label><select name="department" class="' + inputCls + '">' + ['Main projects', 'Development', 'Outsourcing'].map(function (o) { return '<option' + (rec && rec.department === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="' + labelCls + '">Budget (USD) *</label><input name="budget" type="number" min="1" required value="' + escapeHtml(rec ? rec.budget : '') + '" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Progress (%)</label><input name="progress" type="number" min="0" max="100" value="' + escapeHtml(rec ? rec.progress : 40) + '" class="' + inputCls + '" /></div>' +
        '<div><label class="' + labelCls + '">Status</label><select name="status" class="' + inputCls + '">' + ['Active', 'Review', 'Pending'].map(function (s) { return '<option' + (rec && rec.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Lead</label><input name="lead" value="' + escapeHtml(rec ? rec.lead : 'Raka Mahendra') + '" class="' + inputCls + '" /></div>' +
        '<div><label class="' + labelCls + '">Deadline</label><input name="deadline" type="date" value="' + escapeHtml(rec ? rec.deadline : '2027-03-01') + '" class="' + inputCls + '" /></div>' +
      '</div>';
  } else {
    fHtml =
      '<div><label class="' + labelCls + '">Channel Name *</label><input name="channel" required value="' + escapeHtml(rec ? rec.channel : '') + '" placeholder="e.g. YouTube Sponsored" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
      '<div class="grid grid-cols-2 gap-3">' +
        '<div><label class="' + labelCls + '">Type</label><select name="category" class="' + inputCls + '">' + ['Inbound', 'Paid', 'Referral', 'Product', 'Retention', 'Events'].map(function (o) { return '<option' + (rec && rec.category === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="' + labelCls + '">Status</label><select name="status" class="' + inputCls + '">' + ['Active', 'Review', 'Pending'].map(function (s) { return '<option' + (rec && rec.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
      '</div>' +
      '<div class="grid grid-cols-3 gap-3">' +
        '<div><label class="' + labelCls + '">Sessions *</label><input name="sessions" type="number" min="1" required value="' + escapeHtml(rec ? rec.sessions : '') + '" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
        '<div><label class="' + labelCls + '">Conversions</label><input name="conversions" type="number" min="0" value="' + escapeHtml(rec ? rec.conversions : 120) + '" class="' + inputCls + '" /></div>' +
        '<div><label class="' + labelCls + '">Revenue *</label><input name="revenue" type="number" min="0" required value="' + escapeHtml(rec ? rec.revenue : '') + '" class="' + inputCls + '" /><p class="field-err hidden text-[11px] text-rose-600 mt-1"></p></div>' +
      '</div>';
  }

  fieldsEl.innerHTML = fHtml;
  modal.classList.remove('hidden');
  refreshIcons();
}

function closeAllOverlays() {
  document.getElementById('crudModal').classList.add('hidden');
  document.getElementById('deleteModal').classList.add('hidden');
  document.getElementById('detailDrawerOverlay').classList.add('hidden');
  document.getElementById('prefsDrawerOverlay').classList.add('hidden');
  document.getElementById('notifDropdown').classList.add('hidden');
  document.getElementById('profileDropdown').classList.add('hidden');
  document.getElementById('globalSearchDropdown').classList.add('hidden');
  closeMobileSidebar();
}

function openDetailDrawer(scope, id) {
  const list = getCollectionRef(scope);
  const rec = list.find(function (i) { return i.id === id; });
  if (!rec) return;
  activeDrawerRecord = { scope: scope, id: id };

  document.getElementById('drawerSubtitle').textContent = scope.toUpperCase() + ' RECORD';
  document.getElementById('drawerTitle').textContent = rec.name || rec.metric || rec.channel || 'Record Details';

  const rows = Object.keys(rec).filter(function (k) { return k !== 'id' && k !== 'avatar'; }).map(function (k) {
    let val = rec[k];
    if (k === 'amount' || k === 'budget' || k === 'revenue' || k === 'target' || k === 'actual') val = fmtCurrency(val);
    else if (k === 'growth' || k === 'progress' || k === 'variance') val = val + '%';
    return '<div class="flex items-start justify-between gap-4 py-2.5 border-b border-slate-100">' +
      '<span class="text-[11.5px] font-semibold uppercase tracking-wider text-ink-400">' + escapeHtml(k) + '</span>' +
      '<span class="text-[13px] font-medium text-ink-900 text-right">' + escapeHtml(val) + '</span>' +
    '</div>';
  }).join('');

  document.getElementById('drawerBody').innerHTML =
    '<div class="p-4 rounded-2xl bg-[#F4F8F6] border border-brand-100 flex items-center justify-between">' +
      '<div><p class="text-[11px] text-ink-500">Current Status</p><div class="mt-1">' + statusBadgeHtml(rec.status, scope, rec.id) + '</div></div>' +
      '<span class="text-[11px] font-mono text-ink-400">#' + escapeHtml(rec.id) + '</span>' +
    '</div>' +
    '<div class="mt-2">' + rows + '</div>';

  document.getElementById('detailDrawerOverlay').classList.remove('hidden');
  refreshIcons();
}

function requestDelete(scope, ids) {
  pendingDelete = { scope: scope, ids: ids };
  const msg = ids.length > 1
    ? 'Are you sure you want to delete ' + ids.length + ' selected records? Linked charts and totals will update immediately.'
    : 'Are you sure you want to delete this record? Linked charts and totals will update immediately.';
  document.getElementById('deleteModalMessage').textContent = msg;
  document.getElementById('deleteModal').classList.remove('hidden');
  refreshIcons();
}

function executeDelete() {
  if (!pendingDelete) return;
  const scope = pendingDelete.scope;
  const idSet = new Set(pendingDelete.ids);
  if (scope === 'overview') state.flows = state.flows.filter(function (i) { return !idSet.has(i.id); });
  else if (scope === 'statistics') state.benchmarks = state.benchmarks.filter(function (i) { return !idSet.has(i.id); });
  else if (scope === 'dashboard') state.projects = state.projects.filter(function (i) { return !idSet.has(i.id); });
  else state.channels = state.channels.filter(function (i) { return !idSet.has(i.id); });

  tableStates[scope].selectedIds.clear();
  saveWorkspace(state);
  pendingDelete = null;
  document.getElementById('deleteModal').classList.add('hidden');
  document.getElementById('detailDrawerOverlay').classList.add('hidden');
  syncAllViews();
  showToast('Record(s) deleted and charts updated');
}

// ==================== NOTIFICATIONS & GLOBAL SEARCH ====================
function renderNotifications() {
  const unread = state.notifications.filter(function (n) { return n.unread; }).length;
  const dot = document.getElementById('notifDot');
  const badge = document.getElementById('notifCountBadge');
  const list = document.getElementById('notifList');
  if (dot) dot.classList.toggle('hidden', unread === 0);
  if (badge) badge.textContent = unread + ' new';
  if (list) {
    list.innerHTML = state.notifications.map(function (n) {
      return '<button type="button" data-notif-id="' + escapeHtml(n.id) + '" class="w-full text-left px-4 py-3 hover:bg-emerald-50/60 transition-colors flex items-start gap-3 ' + (n.unread ? 'bg-brand-50/35' : '') + '">' +
        '<span class="w-2 h-2 rounded-full mt-1.5 shrink-0 ' + (n.unread ? 'bg-brand-600' : 'bg-slate-200') + '"></span>' +
        '<div class="min-w-0 flex-1">' +
          '<div class="flex items-center justify-between gap-2"><p class="text-[12.5px] font-semibold text-ink-900 truncate">' + escapeHtml(n.title) + '</p><span class="text-[10px] text-ink-400 shrink-0">' + escapeHtml(n.time) + '</span></div>' +
          '<p class="text-[11.5px] text-ink-500 mt-0.5">' + escapeHtml(n.desc) + '</p>' +
        '</div>' +
      '</button>';
    }).join('');
  }
}

function runGlobalSearch(query) {
  const dropdown = document.getElementById('globalSearchDropdown');
  const resultsEl = document.getElementById('globalSearchResults');
  const clearBtn = document.getElementById('globalSearchClear');
  const q = query.trim().toLowerCase();
  if (clearBtn) clearBtn.classList.toggle('hidden', !q);
  if (!q) {
    dropdown.classList.add('hidden');
    return;
  }
  const hits = [];
  state.flows.forEach(function (f) {
    if ((f.name + ' ' + f.category + ' ' + f.source + ' ' + f.target).toLowerCase().indexOf(q) !== -1) {
      hits.push({ tab: 'overview', id: f.id, title: f.name, sub: 'Overview • ' + f.source + ' → ' + f.target + ' (' + fmtCurrency(f.amount) + ')' });
    }
  });
  state.benchmarks.forEach(function (b) {
    if ((b.metric + ' ' + b.category).toLowerCase().indexOf(q) !== -1) {
      hits.push({ tab: 'statistics', id: b.id, title: b.metric, sub: 'Statistics • ' + b.category });
    }
  });
  state.projects.forEach(function (p) {
    if ((p.name + ' ' + p.department + ' ' + p.lead).toLowerCase().indexOf(q) !== -1) {
      hits.push({ tab: 'dashboard', id: p.id, title: p.name, sub: 'Dashboard • ' + p.lead });
    }
  });
  state.channels.forEach(function (c) {
    if ((c.channel + ' ' + c.category).toLowerCase().indexOf(q) !== -1) {
      hits.push({ tab: 'analytics', id: c.id, title: c.channel, sub: 'Analytics • ' + fmtCurrency(c.revenue) });
    }
  });

  if (hits.length === 0) {
    resultsEl.innerHTML = '<div class="p-4 text-center text-[12px] text-ink-400">No matches for "' + escapeHtml(query) + '"</div>';
  } else {
    resultsEl.innerHTML = hits.slice(0, 7).map(function (h) {
      return '<button type="button" data-search-hit-tab="' + h.tab + '" data-search-hit-id="' + escapeHtml(h.id) + '" class="w-full text-left px-4 py-2.5 hover:bg-emerald-50 transition-colors">' +
        '<p class="text-[12.5px] font-semibold text-ink-900">' + escapeHtml(h.title) + '</p>' +
        '<p class="text-[11px] text-ink-500">' + escapeHtml(h.sub) + '</p>' +
      '</button>';
    }).join('');
  }
  dropdown.classList.remove('hidden');
}

// ==================== TAB SWITCHING & SYNC ====================
function switchTab(tabName) {
  state.activeTab = tabName;
  saveWorkspace(state);

  document.querySelectorAll('.tab-view').forEach(function (sec) {
    const match = sec.id === 'view-' + tabName;
    sec.classList.toggle('hidden', !match);
    sec.classList.toggle('flex', match);
  });

  document.querySelectorAll('.nav-tab').forEach(function (btn) {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === tabName);
  });

  document.querySelectorAll('.mobile-nav-pill').forEach(function (btn) {
    const isAct = btn.getAttribute('data-tab') === tabName;
    btn.className = isAct
      ? 'mobile-nav-pill px-3 py-1.5 rounded-full text-xs font-semibold bg-brand-600 text-white'
      : 'mobile-nav-pill px-3 py-1.5 rounded-full text-xs font-medium text-ink-500';
  });

  const mainEl = document.getElementById('mainScrollArea');
  if (mainEl) mainEl.scrollTop = 0;

  syncActiveView();
}

function syncActiveView() {
  renderSidebar();
  if (state.activeTab === 'overview') {
    renderSankey();
    renderTable('overview');
  } else if (state.activeTab === 'statistics') {
    renderStatisticsView();
  } else if (state.activeTab === 'dashboard') {
    renderDashboardView();
  } else if (state.activeTab === 'analytics') {
    renderAnalyticsView();
  }
}

function syncAllViews() {
  renderNotifications();
  syncActiveView();
}

// ==================== MOBILE SIDEBAR HELPERS ====================
function openMobileSidebar() {
  const sb = document.getElementById('leftSidebar');
  const bd = document.getElementById('sidebarBackdrop');
  if (sb) sb.classList.remove('-translate-x-full');
  if (bd) bd.classList.remove('hidden');
}
function closeMobileSidebar() {
  const sb = document.getElementById('leftSidebar');
  const bd = document.getElementById('sidebarBackdrop');
  if (sb) sb.classList.add('-translate-x-full');
  if (bd) bd.classList.add('hidden');
}

// ==================== EVENT LISTENERS ====================
function bindEvents() {
  // Navigation Tabs (Desktop + Mobile + Brand Home)
  document.querySelectorAll('[data-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchTab(btn.getAttribute('data-tab'));
    });
  });
  document.getElementById('brandHomeBtn').addEventListener('click', function () {
    switchTab('overview');
  });

  // Mobile Sidebar
  document.getElementById('mobileSidebarBtn').addEventListener('click', openMobileSidebar);
  document.getElementById('closeSidebarBtn').addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebarBackdrop').addEventListener('click', closeMobileSidebar);

  // Timeline Pills (Overview)
  document.querySelectorAll('.timeline-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.timeline = btn.getAttribute('data-range');
      saveWorkspace(state);
      renderSidebar();
      renderSankey();
      showToast('Timeline switched to ' + getTimelineConfig().label);
    });
  });

  // Statistics Range Pills
  document.querySelectorAll('.stat-range-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.statRange = btn.getAttribute('data-stat-range');
      saveWorkspace(state);
      renderStatisticsView();
    });
  });

  // Analytics Metric Pills
  document.querySelectorAll('.analytics-metric-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.analyticsMetric = btn.getAttribute('data-analytics-metric');
      saveWorkspace(state);
      renderAnalyticsView();
    });
  });

  // Sankey Floating Dock Controls
  document.getElementById('dockZoomIn').addEventListener('click', function () {
    state.sankeyZoom = Math.min(1.18, Number((state.sankeyZoom + 0.06).toFixed(2)));
    renderSankey();
  });
  document.getElementById('dockZoomOut').addEventListener('click', function () {
    state.sankeyZoom = Math.max(0.82, Number((state.sankeyZoom - 0.06).toFixed(2)));
    renderSankey();
  });
  document.getElementById('dockResetZoom').addEventListener('click', function () {
    state.sankeyZoom = 1;
    state.selectedSankeyNode = null;
    renderSankey();
    renderTable('overview');
    showToast('View reset to 100%');
  });
  document.getElementById('dockToggleLabels').addEventListener('click', function () {
    state.showFlowLabels = !state.showFlowLabels;
    document.getElementById('prefFlowLabels').checked = state.showFlowLabels;
    saveWorkspace(state);
    renderSankey();
    showToast(state.showFlowLabels ? 'Flow % labels enabled' : 'Flow % labels hidden');
  });
  document.getElementById('dockAddFlow').addEventListener('click', function () {
    openCrudModal('overview', null);
  });
  document.getElementById('dockToggleCompact').addEventListener('click', function () {
    state.thickRibbons = !state.thickRibbons;
    document.getElementById('prefThickRibbons').checked = state.thickRibbons;
    saveWorkspace(state);
    renderSankey();
    showToast(state.thickRibbons ? 'Expanded ribbon weight' : 'Compact ribbon weight');
  });

  // Clear Sankey Node Filter
  document.getElementById('clearSankeyFilterBtn').addEventListener('click', function () {
    state.selectedSankeyNode = null;
    renderSankey();
    renderTable('overview');
  });

  // Clear Sidebar Category Filter
  document.getElementById('clearSidebarCatBtn').addEventListener('click', function () {
    state.selectedSidebarCategory = null;
    renderSidebar();
    renderTable('overview');
  });

  // Sidebar KPI Card click -> jump to Statistics
  document.getElementById('sidebarKpiCard1').addEventListener('click', function () {
    switchTab('statistics');
  });

  // Bottom 3 KPI boxes click
  document.getElementById('kpiTrendGoodsBox').addEventListener('click', function () { switchTab('statistics'); });
  document.getElementById('kpiShoppingViewsBox').addEventListener('click', function () { switchTab('analytics'); });
  document.getElementById('kpiStoreDynamicsBox').addEventListener('click', function () { switchTab('dashboard'); });

  // Topbar Dropdowns
  document.getElementById('notifBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    document.getElementById('profileDropdown').classList.add('hidden');
    document.getElementById('notifDropdown').classList.toggle('hidden');
  });
  document.getElementById('markAllReadBtn').addEventListener('click', function () {
    state.notifications.forEach(function (n) { n.unread = false; });
    saveWorkspace(state);
    renderNotifications();
    showToast('All notifications marked as read');
  });
  document.getElementById('profileBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    document.getElementById('notifDropdown').classList.add('hidden');
    document.getElementById('profileDropdown').classList.toggle('hidden');
  });
  document.getElementById('prefsDrawerBtn').addEventListener('click', function () {
    document.getElementById('prefFlowLabels').checked = state.showFlowLabels;
    document.getElementById('prefThickRibbons').checked = state.thickRibbons;
    document.getElementById('prefsDrawerOverlay').classList.remove('hidden');
  });
  document.getElementById('closePrefsBtn').addEventListener('click', function () {
    document.getElementById('prefsDrawerOverlay').classList.add('hidden');
  });
  document.getElementById('prefFlowLabels').addEventListener('change', function (e) {
    state.showFlowLabels = e.target.checked;
    saveWorkspace(state);
    renderSankey();
  });
  document.getElementById('prefThickRibbons').addEventListener('change', function (e) {
    state.thickRibbons = e.target.checked;
    saveWorkspace(state);
    renderSankey();
  });

  // Global Search
  const searchInput = document.getElementById('globalSearchInput');
  searchInput.addEventListener('input', function (e) { runGlobalSearch(e.target.value); });
  searchInput.addEventListener('focus', function (e) { if (e.target.value.trim()) runGlobalSearch(e.target.value); });
  document.getElementById('globalSearchClear').addEventListener('click', function () {
    searchInput.value = '';
    runGlobalSearch('');
  });

  // Modals & Drawers close buttons + Backdrop clicks
  document.querySelectorAll('.close-modal-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.getElementById('crudModal').classList.add('hidden');
    });
  });
  document.getElementById('cancelDeleteBtn').addEventListener('click', function () {
    document.getElementById('deleteModal').classList.add('hidden');
  });
  document.getElementById('confirmDeleteBtn').addEventListener('click', executeDelete);
  document.getElementById('closeDrawerBtn').addEventListener('click', function () {
    document.getElementById('detailDrawerOverlay').classList.add('hidden');
  });
  document.getElementById('drawerEditBtn').addEventListener('click', function () {
    if (!activeDrawerRecord) return;
    document.getElementById('detailDrawerOverlay').classList.add('hidden');
    openCrudModal(activeDrawerRecord.scope, activeDrawerRecord.id);
  });
  document.getElementById('drawerDeleteBtn').addEventListener('click', function () {
    if (!activeDrawerRecord) return;
    requestDelete(activeDrawerRecord.scope, [activeDrawerRecord.id]);
  });

  ['crudModal', 'deleteModal', 'detailDrawerOverlay', 'prefsDrawerOverlay'].forEach(function (id) {
    const el = document.getElementById(id);
    el.addEventListener('click', function (e) {
      if (e.target === el) el.classList.add('hidden');
    });
  });

  // Escape Key closes all overlays
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAllOverlays();
  });

  // Outside click closes topbar dropdowns
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#notifDropdown') && !e.target.closest('#notifBtn')) {
      document.getElementById('notifDropdown').classList.add('hidden');
    }
    if (!e.target.closest('#profileDropdown') && !e.target.closest('#profileBtn')) {
      document.getElementById('profileDropdown').classList.add('hidden');
    }
    if (!e.target.closest('#globalSearchDropdown') && !e.target.closest('#globalSearchInput')) {
      document.getElementById('globalSearchDropdown').classList.add('hidden');
    }
  });

  // CRUD Form Submit with Inline Validation
  document.getElementById('crudForm').addEventListener('submit', function (e) {
    e.preventDefault();
    const form = e.target;
    const scope = document.getElementById('crudScope').value;
    const recId = document.getElementById('crudRecordId').value;

    // Validate required inputs
    let valid = true;
    form.querySelectorAll('[required]').forEach(function (inp) {
      const errEl = inp.parentElement.querySelector('.field-err');
      const val = inp.value.trim();
      if (!val || (inp.type === 'number' && Number(val) < Number(inp.min || 0))) {
        valid = false;
        inp.classList.add('border-rose-400', 'bg-rose-50/40');
        if (errEl) {
          errEl.textContent = inp.type === 'number' ? 'Please enter a valid number.' : 'This field is required.';
          errEl.classList.remove('hidden');
        }
      } else {
        inp.classList.remove('border-rose-400', 'bg-rose-50/40');
        if (errEl) errEl.classList.add('hidden');
      }
    });
    if (!valid) return;

    const fd = new FormData(form);
    const today = new Date().toISOString().slice(0, 10);

    if (scope === 'overview') {
      const payload = {
        id: recId || 'fl-' + Date.now(),
        name: String(fd.get('name')).trim(),
        source: String(fd.get('source')),
        target: String(fd.get('target')),
        category: String(fd.get('category')),
        amount: Number(fd.get('amount')) || 0,
        growth: Number(fd.get('growth')) || 0,
        status: String(fd.get('status')),
        owner: String(fd.get('owner') || 'Nadya Pratama').trim(),
        avatar: String(fd.get('avatar') || 'nadya'),
        date: today,
        notes: String(fd.get('notes') || '').trim()
      };
      if (recId) {
        state.flows = state.flows.map(function (i) { return i.id === recId ? Object.assign({}, i, payload) : i; });
      } else {
        state.flows.unshift(payload);
      }
    } else if (scope === 'statistics') {
      const target = Number(fd.get('target')) || 1;
      const actual = Number(fd.get('actual')) || 0;
      const variance = Number((((actual - target) / target) * 100).toFixed(1));
      const payload = {
        id: recId || 'st-' + Date.now(),
        metric: String(fd.get('metric')).trim(),
        category: String(fd.get('category')),
        target: target,
        actual: actual,
        variance: variance,
        status: String(fd.get('status')),
        updated: today
      };
      if (recId) state.benchmarks = state.benchmarks.map(function (i) { return i.id === recId ? payload : i; });
      else state.benchmarks.unshift(payload);
    } else if (scope === 'dashboard') {
      const payload = {
        id: recId || 'pr-' + Date.now(),
        name: String(fd.get('name')).trim(),
        department: String(fd.get('department')),
        budget: Number(fd.get('budget')) || 0,
        progress: Math.min(100, Math.max(0, Number(fd.get('progress')) || 0)),
        status: String(fd.get('status')),
        lead: String(fd.get('lead') || 'Raka Mahendra').trim(),
        avatar: 'raka',
        deadline: String(fd.get('deadline') || '2027-03-01')
      };
      if (recId) state.projects = state.projects.map(function (i) { return i.id === recId ? Object.assign({}, i, payload) : i; });
      else state.projects.unshift(payload);
    } else {
      const payload = {
        id: recId || 'an-' + Date.now(),
        channel: String(fd.get('channel')).trim(),
        category: String(fd.get('category')),
        sessions: Number(fd.get('sessions')) || 0,
        conversions: Number(fd.get('conversions')) || 0,
        revenue: Number(fd.get('revenue')) || 0,
        status: String(fd.get('status')),
        date: today
      };
      if (recId) state.channels = state.channels.map(function (i) { return i.id === recId ? payload : i; });
      else state.channels.unshift(payload);
    }

    saveWorkspace(state);
    document.getElementById('crudModal').classList.add('hidden');
    syncAllViews();
    showToast(recId ? 'Record updated successfully' : 'New record created & synced');
  });

  // Delegated Click Events across the entire document
  document.addEventListener('click', function (e) {
    // Open Create Modal
    const openBtn = e.target.closest('[data-open-crud]');
    if (openBtn) {
      openCrudModal(openBtn.getAttribute('data-open-crud'), null);
      return;
    }

    // Edit Record
    const editBtn = e.target.closest('[data-edit-record]');
    if (editBtn) {
      openCrudModal(editBtn.getAttribute('data-edit-record'), editBtn.getAttribute('data-id'));
      return;
    }

    // Delete Record
    const delBtn = e.target.closest('[data-delete-record]');
    if (delBtn) {
      requestDelete(delBtn.getAttribute('data-delete-record'), [delBtn.getAttribute('data-id')]);
      return;
    }

    // View Detail Drawer
    const viewBtn = e.target.closest('[data-view-detail]');
    if (viewBtn) {
      openDetailDrawer(viewBtn.getAttribute('data-view-detail'), viewBtn.getAttribute('data-id'));
      return;
    }

    // Quick Status Cycle
    const statusBtn = e.target.closest('[data-quick-status]');
    if (statusBtn) {
      const scope = statusBtn.getAttribute('data-quick-status');
      const id = statusBtn.getAttribute('data-id');
      const order = ['Active', 'Review', 'Pending'];
      const list = getCollectionRef(scope);
      const item = list.find(function (i) { return i.id === id; });
      if (item) {
        item.status = order[(order.indexOf(item.status) + 1) % order.length];
        saveWorkspace(state);
        syncAllViews();
        showToast('Status changed to ' + item.status);
      }
      return;
    }

    // Sort Column
    const sortBtn = e.target.closest('[data-sort-scope]');
    if (sortBtn) {
      const scope = sortBtn.getAttribute('data-sort-scope');
      const key = sortBtn.getAttribute('data-sort-key');
      const ts = tableStates[scope];
      if (ts.sortKey === key) ts.sortDir = ts.sortDir === 'asc' ? 'desc' : 'asc';
      else { ts.sortKey = key; ts.sortDir = 'desc'; }
      renderTable(scope);
      return;
    }

    // Pagination
    const pageBtn = e.target.closest('[data-page-scope]');
    if (pageBtn && !pageBtn.disabled) {
      const scope = pageBtn.getAttribute('data-page-scope');
      tableStates[scope].page = Number(pageBtn.getAttribute('data-page')) || 1;
      renderTable(scope);
      return;
    }

    // Bulk Delete
    const bulkDel = e.target.closest('[data-bulk-delete]');
    if (bulkDel) {
      const scope = bulkDel.getAttribute('data-bulk-delete');
      requestDelete(scope, Array.from(tableStates[scope].selectedIds));
      return;
    }

    // Bulk Status Update
    const bulkStat = e.target.closest('[data-bulk-status]');
    if (bulkStat) {
      const scope = bulkStat.getAttribute('data-bulk-status');
      const targetStatus = bulkStat.getAttribute('data-target-status');
      const ids = tableStates[scope].selectedIds;
      getCollectionRef(scope).forEach(function (item) {
        if (ids.has(item.id)) item.status = targetStatus;
      });
      tableStates[scope].selectedIds.clear();
      saveWorkspace(state);
      syncAllViews();
      showToast('Updated selected items to ' + targetStatus);
      return;
    }

    // Reset Table Filters
    const resetFilterBtn = e.target.closest('[data-reset-filters]');
    if (resetFilterBtn) {
      const scope = resetFilterBtn.getAttribute('data-reset-filters');
      tableStates[scope].search = '';
      tableStates[scope].filter = 'ALL';
      tableStates[scope].status = 'ALL';
      tableStates[scope].page = 1;
      if (scope === 'overview') {
        state.selectedSankeyNode = null;
        state.selectedSidebarCategory = null;
        renderSidebar();
        renderSankey();
      }
      renderTable(scope);
      return;
    }

    // Sidebar Category Filter Click
    const sbCat = e.target.closest('[data-sidebar-cat]');
    if (sbCat) {
      const cat = sbCat.getAttribute('data-sidebar-cat');
      state.selectedSidebarCategory = state.selectedSidebarCategory === cat ? null : cat;
      if (state.activeTab !== 'overview') switchTab('overview');
      tableStates.overview.page = 1;
      renderSidebar();
      renderTable('overview');
      showToast(state.selectedSidebarCategory ? 'Filtered by category: ' + cat : 'Cleared category filter');
      closeMobileSidebar();
      return;
    }

    // Sidebar Mini Bar Click
    const miniBar = e.target.closest('[data-mini-filter]');
    if (miniBar) {
      const label = miniBar.getAttribute('data-mini-filter');
      const nodeMap = { Sales: 'Sales', Product: 'Investments', Startup: 'Startup' };
      if (state.activeTab !== 'overview') switchTab('overview');
      toggleSankeyNodeFilter(nodeMap[label] || 'Sales');
      closeMobileSidebar();
      return;
    }

    // Notification Item Click
    const notifItem = e.target.closest('[data-notif-id]');
    if (notifItem) {
      const nid = notifItem.getAttribute('data-notif-id');
      const n = state.notifications.find(function (x) { return x.id === nid; });
      if (n) { n.unread = false; saveWorkspace(state); renderNotifications(); }
      return;
    }

    // Global Search Hit Click
    const hit = e.target.closest('[data-search-hit-tab]');
    if (hit) {
      const tab = hit.getAttribute('data-search-hit-tab');
      const id = hit.getAttribute('data-search-hit-id');
      document.getElementById('globalSearchDropdown').classList.add('hidden');
      switchTab(tab);
      openDetailDrawer(tab, id);
      return;
    }

    // Profile Menu Actions
    const profAct = e.target.closest('[data-profile-action]');
    if (profAct) {
      const act = profAct.getAttribute('data-profile-action');
      document.getElementById('profileDropdown').classList.add('hidden');
      if (act === 'add-flow') {
        openCrudModal('overview', null);
      } else if (act === 'export-json') {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'vectra-workspace-export.json';
        a.click();
        URL.revokeObjectURL(url);
        showToast('Exported workspace JSON');
      } else if (act === 'reset-data') {
        resetAllToDefault();
      }
      return;
    }

    // Global Reset Default Trigger
    if (e.target.closest('.reset-default-trigger')) {
      resetAllToDefault();
    }
  });

  // Delegated Input / Change Events for Tables
  document.addEventListener('input', function (e) {
    const s = e.target.getAttribute('data-table-search');
    if (s) {
      tableStates[s].search = e.target.value;
      tableStates[s].page = 1;
      renderTable(s);
    }
  });

  document.addEventListener('change', function (e) {
    const f = e.target.getAttribute('data-table-filter');
    if (f) {
      tableStates[f].filter = e.target.value;
      tableStates[f].page = 1;
      renderTable(f);
      return;
    }
    const st = e.target.getAttribute('data-table-status');
    if (st) {
      tableStates[st].status = e.target.value;
      tableStates[st].page = 1;
      renderTable(st);
      return;
    }
    const ps = e.target.getAttribute('data-table-pagesize');
    if (ps) {
      tableStates[ps].pageSize = Number(e.target.value) || 5;
      tableStates[ps].page = 1;
      renderTable(ps);
      return;
    }
    const rowSel = e.target.getAttribute('data-row-select');
    if (rowSel) {
      const id = e.target.getAttribute('data-id');
      if (e.target.checked) tableStates[rowSel].selectedIds.add(id);
      else tableStates[rowSel].selectedIds.delete(id);
      renderTable(rowSel);
      return;
    }
    const allSel = e.target.getAttribute('data-select-all');
    if (allSel) {
      const mount = document.getElementById('tableMount-' + allSel);
      if (mount) {
        mount.querySelectorAll('[data-row-select="' + allSel + '"]').forEach(function (cb) {
          const id = cb.getAttribute('data-id');
          if (e.target.checked) tableStates[allSel].selectedIds.add(id);
          else tableStates[allSel].selectedIds.delete(id);
        });
      }
      renderTable(allSel);
    }
  });
}

function resetAllToDefault() {
  state = cloneDefault();
  Object.keys(tableStates).forEach(function (k) {
    tableStates[k].search = '';
    tableStates[k].filter = 'ALL';
    tableStates[k].status = 'ALL';
    tableStates[k].page = 1;
    tableStates[k].selectedIds.clear();
  });
  saveWorkspace(state);
  closeAllOverlays();
  switchTab('overview');
  renderNotifications();
  showToast('Workspace reset to default dataset');
}

// ==================== BOOTSTRAP ====================
window.addEventListener('DOMContentLoaded', function () {
  bindEvents();
  renderNotifications();
  switchTab(state.activeTab || 'overview');
  refreshIcons();
});
