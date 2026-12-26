import type { Role } from './types';

export type Action =
  | 'case.view' | 'case.edit' | 'finance.view' | 'finance.edit' | 'beneficiary.view' | 'beneficiary.edit' | 'document.view' | 'document.upload' | 'document.review'
  | 'task.view' | 'task.edit' | 'scenario.run' | 'scenario.apply' | 'message.view' | 'message.draft' | 'message.approve' | 'distribution.view' | 'distribution.request'
  | 'distribution.approve' | 'agents.run' | 'memory.edit' | 'admin.view' | 'admin.edit' | 'audit.view' | 'data.export' | 'data.reset';

const ALL_VIEW: Action[] = ['case.view', 'finance.view', 'beneficiary.view', 'document.view', 'task.view', 'message.view', 'distribution.view', 'audit.view', 'agents.run', 'data.export'];

/** Single source of truth for authorization. The store checks it on every write and the UI reads it to enable controls. */
export const PERMISSIONS: Record<Role, ReadonlySet<Action>> = {
  attorney: new Set<Action>([...ALL_VIEW, 'case.edit', 'finance.edit', 'beneficiary.edit', 'document.upload', 'document.review', 'task.edit', 'scenario.run', 'scenario.apply', 'message.draft', 'message.approve', 'distribution.request', 'distribution.approve', 'memory.edit']),
  executor: new Set<Action>([...ALL_VIEW, 'case.edit', 'finance.edit', 'beneficiary.edit', 'document.upload', 'document.review', 'task.edit', 'scenario.run', 'scenario.apply', 'message.draft', 'message.approve', 'distribution.request', 'memory.edit']),
  beneficiary: new Set<Action>([]),
  admin: new Set<Action>([...ALL_VIEW, 'scenario.run', 'admin.view', 'admin.edit', 'memory.edit', 'document.upload', 'data.reset', 'case.edit', 'task.edit']),
};
export const can = (role: Role, action: Action) => PERMISSIONS[role].has(action);

export const ROLES: Record<Role, { label: string; person: string; title: string; summary: string }> = {
  attorney: { label: 'Attorney', person: 'Sarah Mitchell', title: 'Probate attorney', summary: 'Case editing, evidence review and simulated approvals' },
  executor: { label: 'Executor', person: 'Daniel Whitmore', title: 'Executor', summary: 'Inventory, tasks, scenarios and communications' },
  beneficiary: { label: 'Beneficiary', person: 'Olivia Whitmore', title: 'Beneficiary', summary: 'Restricted view of personal information only' },
  admin: { label: 'Administrator', person: 'Priya Raman', title: 'Organization administrator', summary: 'Governance, policies, agent settings and audits' },
};
export class PermissionError extends Error {}
