import { BarChart3, BookOpen, Bot, Boxes, Briefcase, CalendarClock, Database, FileText, Fingerprint, FlaskConical, Gavel, GitBranch, Landmark, LayoutDashboard, ListChecks, MessageSquare, MonitorPlay, Presentation, ScrollText, Settings2, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
export interface NavItem { to: string; label: string; icon: LucideIcon; desc: string }
export const APP_NAV: NavItem[] = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, desc: 'Main dashboard' },
  { to: '/cases', label: 'Estates', icon: Briefcase, desc: 'Estate portfolio' },
  { to: '/assets', label: 'Financial inventory', icon: Landmark, desc: 'Assets, liabilities, expenses and reserves' },
  { to: '/beneficiaries', label: 'Beneficiaries', icon: Users, desc: 'Beneficiary management' },
  { to: '/distributions', label: 'Distributions', icon: FlaskConical, desc: 'Distribution review and "What changes if" simulator' },
  { to: '/documents', label: 'Documents', icon: FileText, desc: 'Document intelligence and drafts' },
  { to: '/timeline', label: 'Timeline', icon: CalendarClock, desc: 'Deadlines and filings' },
  { to: '/communications', label: 'Communications', icon: MessageSquare, desc: 'Stakeholder messages' },
  { to: '/assistant', label: 'Avery', icon: Bot, desc: 'AI intelligence workspace' },
];
export const GOV_NAV: NavItem[] = [
  { to: '/audit', label: 'Audit history', icon: Fingerprint, desc: 'Searchable event history' },
  { to: '/admin', label: 'Administration', icon: Settings2, desc: 'Policies, agents and automation' },
];
export const REF_NAV: NavItem[] = [
  { to: '/judges', label: 'Judge Hub', icon: Gavel, desc: 'Competition evaluation hub' },
  { to: '/features', label: 'Feature claims', icon: ListChecks, desc: 'Twelve official claims' },
  { to: '/docs', label: 'Documentation', icon: BookOpen, desc: 'User and technical documentation' },
  { to: '/architecture', label: 'Architecture', icon: Boxes, desc: 'Technical architecture' },
  { to: '/data', label: 'Data governance', icon: Database, desc: 'Data dictionary, exports and reset' },
  { to: '/security', label: 'Security and AI', icon: ShieldCheck, desc: 'Controls and responsible AI' },
  { to: '/presentation', label: 'Presentation', icon: MonitorPlay, desc: 'Product presentation' },
  { to: '/pitchdeck', label: 'Pitch deck', icon: Presentation, desc: 'Business pitch deck' },
  { to: '/prompt', label: 'Master Prompt', icon: ScrollText, desc: 'Executed Master Prompt' },
  { to: '/project', label: 'Project evidence', icon: GitBranch, desc: 'Build and verification evidence' },
];
export const EXTRA_ROUTES: NavItem[] = [
  { to: '/', label: 'Product introduction', icon: BarChart3, desc: 'Landing page' },
  { to: '/demo-user', label: 'Executor demo', icon: Users, desc: 'One-click executor workspace' },
  { to: '/demo-admin', label: 'Administrator demo', icon: Settings2, desc: 'One-click administrator workspace' },
  { to: '/documentation', label: 'Documentation alias', icon: BookOpen, desc: 'Same content as /docs' },
];
