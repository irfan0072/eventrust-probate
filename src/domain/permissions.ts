import type { Role } from './types';

export type Action =
  | 'case.view' | 'case.edit' | 'finance.view' | 'finance.edit' | 'beneficiary.view' | 'beneficiary.edit' | 'document.view' | 'document.upload' | 'document.review'
  | 'task.view' | 'task.edit' | 'scenario.run' | 'scenario.apply' | 'message.view' | 'message.draft' | 'message.approve' | 'distribution.view' | 'distribution.request'
  | 'distribution.return' | 'distribution.approve' | 'agents.run' | 'memory.edit' | 'admin.view' | 'admin.edit' | 'audit.view' | 'data.export' | 'data.reset';

const ALL_VIEW: Action[] = ['case.view', 'finance.view', 'beneficiary.view', 'document.view', 'task.view', 'message.view', 'distribution.view', 'audit.view', 'agents.run', 'data.export'];

/** Single source of truth for authorization. The store checks it on every write and the UI reads it to enable controls. */
export const PERMISSIONS: Record<Role, ReadonlySet<Action>> = {
  attorney: new Set<Action>([...ALL_VIEW, 'case.edit', 'finance.edit', 'beneficiary.edit', 'document.upload', 'document.review', 'task.edit', 'scenario.run', 'scenario.apply', 'message.draft', 'message.approve', 'distribution.return', 'distribution.approve', 'memory.edit']),
  executor: new Set<Action>([...ALL_VIEW, 'case.edit', 'finance.edit', 'beneficiary.edit', 'document.upload', 'document.review', 'task.edit', 'scenario.run', 'scenario.apply', 'message.draft', 'distribution.request', 'distribution.return', 'memory.edit']),
  beneficiary: new Set<Action>([]),
  admin: new Set<Action>([...ALL_VIEW, 'scenario.run', 'admin.view', 'admin.edit', 'memory.edit', 'document.upload', 'data.reset', 'case.edit', 'task.edit']),
};
export const can = (role: Role, action: Action) => PERMISSIONS[role].has(action);

export const ROLES: Record<Role, { label: string; id: string; person: string; title: string; summary: string }> = {
  attorney: { label: 'Attorney', id: 'demo-sarah-mitchell', person: 'Sarah Mitchell', title: 'Probate attorney', summary: 'Case editing, evidence review and simulated approvals' },
  executor: { label: 'Executor', id: 'demo-daniel-whitmore', person: 'Daniel Whitmore', title: 'Executor', summary: 'Inventory, tasks, scenarios and draft messages' },
  beneficiary: { label: 'Beneficiary', id: 'demo-olivia-whitmore', person: 'Olivia Whitmore', title: 'Beneficiary', summary: 'Restricted view of personal information only' },
  admin: { label: 'Administrator', id: 'demo-priya-raman', person: 'Priya Raman', title: 'Organization administrator', summary: 'Governance, policies, agent settings and audits' },
};
/** Demo people are fixed, so two-person approval compares identities and not roles. */
export const demoPerson = (role: Role) => ({ id: ROLES[role].id, name: ROLES[role].person });
export class PermissionError extends Error {}
