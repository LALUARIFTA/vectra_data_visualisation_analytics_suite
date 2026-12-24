export const TIMELINE_MULTIPLIERS = {
  '1W': { factor: 0.24, growthDelta: -2, label: '1 Week' },
  '1M': { factor: 0.58, growthDelta: 1, label: '1 Month' },
  '3M': { factor: 1.0, growthDelta: 0, label: '3 Months' },
  '1Y': { factor: 2.35, growthDelta: 6, label: '1 Year' },
  'ALL': { factor: 4.1, growthDelta: 11, label: 'All Time' }
};

export const DEFAULT_STATE = {
  activeTab: 'overview',
  timeline: '3M',
  statRange: '30D',
  analyticsMetric: 'sessions',
  sankeyZoom: 1,
  showFlowLabels: false,
  thickRibbons: true,
  selectedSankeyNode: null,
  selectedSidebarCategory: null,
  notifications: [
    { id: 'n1', title: 'Investments inflow surged +10%', desc: 'Capital allocation reached $78,655 this quarter.', time: '4m ago', unread: true },
    { id: 'n2', title: 'Development budget synced', desc: 'Raka Mahendra updated Q4 engineering ledger.', time: '28m ago', unread: true },
    { id: 'n3', title: 'Store Dynamics hit 324 pts', desc: 'Weekly benchmark surpassed target by 12%.', time: '2h ago', unread: true },
    { id: 'n4', title: 'Monthly CSV archive ready', desc: 'October financial snapshot verified.', time: '1d ago', unread: false }
  ],
  // Overview Flows (drives Sankey + Left Sidebar KPIs)
  flows: [
    { id: 'fl-1', name: 'Enterprise SaaS Licenses', source: 'Sales', target: 'Main projects', category: 'Business', amount: 5873, growth: 25, status: 'Active', date: '2026-12-18', owner: 'Nadya Pratama', avatar: 'nadya', notes: 'Recurring annual enterprise seat renewals.' },
    { id: 'fl-2', name: 'APAC Channel Expansion', source: 'Sales', target: 'Development', category: 'Finance', amount: 7557, growth: 18, status: 'Active', date: '2026-12-16', owner: 'Clara Wijaya', avatar: 'clara', notes: 'Regional partner revenue channeled to core R&D.' },
    { id: 'fl-3', name: 'Series B Treasury Yield', source: 'Investments', target: 'Main projects', category: 'Finance', amount: 42300, growth: 10, status: 'Active', date: '2026-12-14', owner: 'Clara Wijaya', avatar: 'clara', notes: 'Institutional treasury yield funding flagship roadmap.' },
    { id: 'fl-4', name: 'Venture Syndicate Pool', source: 'Investments', target: 'Outsourcing', category: 'Startup', amount: 36355, growth: 12, status: 'Review', date: '2026-12-11', owner: 'Nadya Pratama', avatar: 'nadya', notes: 'Co-investment allocation for specialist external pods.' },
    { id: 'fl-5', name: 'Seed Incubator Cohort', source: 'Startup', target: 'Development', category: 'Development', amount: 18540, growth: 10, status: 'Active', date: '2026-12-09', owner: 'Raka Mahendra', avatar: 'raka', notes: 'Internal venture studio engineering allocation.' },
    { id: 'fl-6', name: 'Cloud Security Audit Pod', source: 'Startup', target: 'Outsourcing', category: 'Research', amount: 5447, growth: 8, status: 'Pending', date: '2026-12-05', owner: 'Raka Mahendra', avatar: 'raka', notes: 'External compliance & penetration testing retainer.' },
    { id: 'fl-7', name: 'Product Design Systems', source: 'Sales', target: 'Development', category: 'Design', amount: 4120, growth: 14, status: 'Active', date: '2026-12-02', owner: 'Nadya Pratama', avatar: 'nadya', notes: 'UI component architecture & accessibility upgrades.' },
    { id: 'fl-8', name: 'Executive Travel & Summits', source: 'Investments', target: 'Main projects', category: 'Travel', amount: 2890, growth: 5, status: 'Active', date: '2026-11-28', owner: 'Clara Wijaya', avatar: 'clara', notes: 'Client advisory board & Q4 investor summit.' }
  ],
  // Statistics Benchmarks
  benchmarks: [
    { id: 'st-1', metric: 'Gross Revenue Velocity', category: 'Business', target: 15000, actual: 16420, variance: 9.5, status: 'Active', updated: '2026-12-20' },
    { id: 'st-2', metric: 'Capital Efficiency Ratio', category: 'Finance', target: 12000, actual: 13200, variance: 10.0, status: 'Active', updated: '2026-12-19' },
    { id: 'st-3', metric: 'Corporate Mobility Index', category: 'Travel', target: 12500, actual: 12190, variance: -2.5, status: 'Review', updated: '2026-12-18' },
    { id: 'st-4', metric: 'Pitch Deck Conversion', category: 'Presentation', target: 9500, actual: 9930, variance: 4.5, status: 'Active', updated: '2026-12-17' },
    { id: 'st-5', metric: 'Venture Pipeline Value', category: 'Startup', target: 8500, actual: 8960, variance: 5.4, status: 'Active', updated: '2026-12-15' },
    { id: 'st-6', metric: 'Sprint Delivery Throughput', category: 'Development', target: 9000, actual: 8800, variance: -2.2, status: 'Pending', updated: '2026-12-14' },
    { id: 'st-7', metric: 'Design System Adoption', category: 'Design', target: 6500, actual: 6860, variance: 5.5, status: 'Active', updated: '2026-12-12' },
    { id: 'st-8', metric: 'Core Feature Retention', category: 'Product', target: 5200, actual: 5590, variance: 7.5, status: 'Active', updated: '2026-12-10' }
  ],
  // Dashboard Projects
  projects: [
    { id: 'pr-1', name: 'Vectra Core Engine v4', department: 'Development', lead: 'Raka Mahendra', avatar: 'raka', budget: 48500, progress: 84, status: 'Active', deadline: '2027-01-30' },
    { id: 'pr-2', name: 'Global Treasury Automation', department: 'Main projects', lead: 'Clara Wijaya', avatar: 'clara', budget: 64200, progress: 92, status: 'Active', deadline: '2027-01-15' },
    { id: 'pr-3', name: 'Enterprise Insights Portal', department: 'Main projects', lead: 'Nadya Pratama', avatar: 'nadya', budget: 39800, progress: 71, status: 'Active', deadline: '2027-02-12' },
    { id: 'pr-4', name: 'External Security Pod', department: 'Outsourcing', lead: 'Raka Mahendra', avatar: 'raka', budget: 18400, progress: 55, status: 'Review', deadline: '2027-02-28' },
    { id: 'pr-5', name: 'Predictive Sankey AI', department: 'Development', lead: 'Nadya Pratama', avatar: 'nadya', budget: 52000, progress: 63, status: 'Active', deadline: '2027-03-10' },
    { id: 'pr-6', name: 'APAC Localization Suite', department: 'Outsourcing', lead: 'Clara Wijaya', avatar: 'clara', budget: 22900, progress: 38, status: 'Pending', deadline: '2027-03-22' }
  ],
  // Analytics Channels
  channels: [
    { id: 'an-1', channel: 'Organic Search (SEO)', category: 'Inbound', sessions: 24850, conversions: 1890, revenue: 44200, status: 'Active', date: '2026-12-22' },
    { id: 'an-2', channel: 'LinkedIn Executive ABM', category: 'Paid', sessions: 14200, conversions: 1120, revenue: 38900, status: 'Active', date: '2026-12-21' },
    { id: 'an-3', channel: 'Partner Referral Network', category: 'Referral', sessions: 9640, conversions: 870, revenue: 29450, status: 'Active', date: '2026-12-20' },
    { id: 'an-4', channel: 'Product-Led Free Tier', category: 'Product', sessions: 11320, conversions: 940, revenue: 21800, status: 'Review', date: '2026-12-19' },
    { id: 'an-5', channel: 'Email Lifecycle Digest', category: 'Retention', sessions: 5530, conversions: 495, revenue: 14600, status: 'Active', date: '2026-12-18' },
    { id: 'an-6', channel: 'Webinar & Summit Series', category: 'Events', sessions: 3890, conversions: 310, revenue: 12150, status: 'Pending', date: '2026-12-16' }
  ]
};

export const SIDEBAR_BASE_CATEGORIES = [
  { name: 'Business', sub: 324, val: 1540, color: '#059669' },
  { name: 'Finance', sub: 311, val: 1320, color: '#0D9488' },
  { name: 'Travel', sub: 300, val: 1219, color: '#14B8A6' },
  { name: 'Presentation', sub: 289, val: 993, color: '#F59E0B' },
  { name: 'Startup', sub: 276, val: 896, color: '#F97316' },
  { name: 'Development', sub: 273, val: 880, color: '#047857' },
  { name: 'Design', sub: 223, val: 686, color: '#34D399' },
  { name: 'Product', sub: 185, val: 559, color: '#FB923C' },
  { name: 'Research', sub: 132, val: 512, color: '#0F766E' },
  { name: 'Other', sub: 107, val: 230, color: '#94A3B8' }
];
