import type { Role } from '@/domain/types';
import type { Tx, Db } from './db';
import { forbidden, notFound } from './errors';

export type PrivateAction =
  | 'estate.create' | 'estate.view' | 'estate.edit' | 'estate.close' | 'beneficiary.invite' | 'finance.edit' | 'evidence.verify' | 'beneficiary.edit' | 'document.add' | 'document.review'
  | 'task.edit' | 'scenario.run' | 'message.draft' | 'message.approve' | 'distribution.request' | 'distribution.return' | 'distribution.approve' | 'release.publish'
  | 'estate.export' | 'estate.audit' | 'assistant.ask' | 'release.view' | 'org.members' | 'org.settings' | 'org.audit' | 'org.retention';

/** Deny by default. An action that is not listed for a role is refused. */
export const MATRIX: Record<Role, ReadonlySet<PrivateAction>> = {
  attorney: new Set<PrivateAction>(['estate.create', 'estate.view', 'estate.edit', 'estate.close', 'beneficiary.invite', 'finance.edit', 'evidence.verify', 'beneficiary.edit', 'document.add', 'document.review', 'task.edit', 'scenario.run', 'message.draft', 'message.approve', 'distribution.request', 'distribution.return', 'distribution.approve', 'release.publish', 'estate.export', 'estate.audit', 'assistant.ask']),
  executor: new Set<PrivateAction>(['estate.view', 'estate.edit', 'finance.edit', 'beneficiary.edit', 'document.add', 'task.edit', 'scenario.run', 'message.draft', 'distribution.request', 'distribution.return', 'estate.export', 'assistant.ask']),
  beneficiary: new Set<PrivateAction>(['release.view']),
  admin: new Set<PrivateAction>(['org.members', 'org.settings', 'org.audit', 'org.retention']),
};
/** These roles can change access or approve distributions, so they need a second factor. */
export const MFA_ROLES: ReadonlySet<Role> = new Set<Role>(['admin', 'attorney']);

/** Who is calling, taken only from a verified session. Nothing here comes from the request body. */
export interface Principal { uid: string; email: string; emailVerified: boolean; name: string; mfa: boolean; authTime: number }
export interface Member {
  uid: string; email: string; name: string; role: Role; status: 'active' | 'suspended' | 'removed';
  /** Cases this person is assigned to. Beneficiaries also need an entry in beneficiaryIds. */
  estateIds: string[]; beneficiaryIds: Record<string, string>; owner?: boolean; createdAt: string; updatedAt: string; v: number;
}
export const memberPath = (org: string, uid: string) => `orgs/${org}/members/${uid}`;

/** Loads the membership record on every request, so suspension, removal and reassignment take effect at once. */
export async function authorize(t: Pick<Tx | Db, 'get'>, p: Principal, org: string, action: PrivateAction, estateId?: string): Promise<Member> {
  const m = await t.get<Member>(memberPath(org, p.uid));
  if (!m || m.status === 'removed') throw notFound('This workspace was not found.');
  if (m.status !== 'active') throw forbidden('suspended', 'Your access is suspended. Contact your organization administrator.');
  if (!p.emailVerified || p.email.toLowerCase() !== m.email.toLowerCase()) throw forbidden('unverified', 'Verify your email address to continue.');
  if (MFA_ROLES.has(m.role) && !p.mfa) throw forbidden('mfa_required', 'Add a second sign-in step to continue.');
  if (estateId && !m.estateIds.includes(estateId) && !action.startsWith('org.')) throw notFound('This estate was not found.');
  if (!MATRIX[m.role].has(action)) throw forbidden();
  return m;
}
