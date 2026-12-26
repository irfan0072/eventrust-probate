import { BarChart3, BookOpen, Bot, Boxes, Briefcase, CalendarClock, Database, FileText, Fingerprint, FlaskConical, Gavel, GitBranch, Landmark, LayoutDashboard, ListChecks, MessageSquare, MonitorPlay, Presentation, ScrollText, Settings2, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import type { Action } from '@/domain/permissions';
export interface NavItem { to: string; label: string; icon: LucideIcon; desc: string; need?: Action; also?: string[] }
/** Finances holds three pages. Each keeps its own address. */
export const FINANCE_NAV: NavItem[] = [
  { to: '/assets', label: 'Assets', icon: Landmark, desc: 'Assets, liabilities, expenses and reserves' },
  { to: '/beneficiaries', label: 'Beneficiaries', icon: Users, desc: 'People, shares and identity checks' },
  { to: '/distributions', label: 'Distributions', icon: FlaskConical, desc: 'Review, approval and the "What changes if" simulator' },
];
const OVERVIEW: NavItem = { to: '/app', label: 'Overview', icon: LayoutDashboard, desc: 'Next action, estimate, cash and due tasks' };
const ESTATES: NavItem = { to: '/cases', label: 'Estates', icon: Briefcase, desc: 'All estates', need: 'case.view' };
const WORK: NavItem[] = [
  { to: '/documents', label: 'Documents', icon: FileText, desc: 'Evidence, extraction and drafts', need: 'document.view' },
  { to: '/timeline', label: 'Tasks', icon: CalendarClock, desc: 'Deadlines and court filings', need: 'task.view' },
  { to: '/communications', label: 'Messages', icon: MessageSquare, desc: 'Reviewed messages to beneficiaries', need: 'message.view' },
];
const AVERY: NavItem = { to: '/assistant', label: 'Avery', icon: Bot, desc: 'Estate review, questions and memory', need: 'agents.run' };
export const PRIMARY_NAV: NavItem[] = [OVERVIEW, ESTATES, { to: '/assets', label: 'Finances', icon: Landmark, desc: 'Assets, beneficiaries and distributions', need: 'finance.view', also: ['/beneficiaries', '/distributions'] }, ...WORK];
export const GOV_NAV: NavItem[] = [
  { to: '/audit', label: 'Audit history', icon: Fingerprint, desc: 'Searchable event history', need: 'audit.view' },
  { to: '/admin', label: 'Administration', icon: Settings2, desc: 'Policies, agents and automation', need: 'admin.view' },
];
export const SECONDARY_NAV: NavItem[] = [AVERY, ...GOV_NAV];
/** Every product page, for search and the Judge Hub. */
export const APP_NAV: NavItem[] = [OVERVIEW, ESTATES, ...FINANCE_NAV, ...WORK, AVERY];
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
