import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { can, ROLES, type Action } from '@/domain/permissions';
import { useStore } from '@/store/store';
import { Button, Empty, LinkButton, PermissionContext } from './ui';

/** Connects the shared buttons to the demo role. */
export function DemoPermissions({ children }: { children: ReactNode }) {
  const role = useStore((x) => x.s.role);
  return <PermissionContext.Provider value={(need) => (can(role, need) ? null : `Not available to the ${ROLES[role].label} role`)}>{children}</PermissionContext.Provider>;
}
export function Gate({ need, children }: { need: Action; children: ReactNode }) {
  const role = useStore((x) => x.s.role), setRole = useStore((x) => x.setRole);
  if (can(role, need)) return <>{children}</>;
  const to = need === 'admin.view' ? 'admin' : 'executor';
  return <div className="panel mx-auto mt-10 max-w-xl"><Empty title={`Not available to the ${ROLES[role].label} role`} action={<><Button variant="primary" onClick={() => setRole(to)}>Switch to {ROLES[to].label}</Button><LinkButton to="/app">Go to dashboard</LinkButton></>}><Lock size={15} className="mr-1 inline" aria-hidden />{role === 'beneficiary' ? 'Beneficiaries see only their own information on the dashboard.' : 'This area needs a different demonstration role.'} Demo roles are for evaluation and are not production sign-in.</Empty></div>;
}
