import { randomBytes } from 'node:crypto';
let last = 0;
/** Unique IDs that sort by creation time. Lists keep their order, and cent rounding between equal remainders stays stable. */
export function newId(): string { last = Math.max(last + 1, Date.now() * 1000); return `${last.toString(36).padStart(11, '0')}-${randomBytes(12).toString('hex')}`; }
