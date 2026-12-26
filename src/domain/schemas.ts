import { z } from 'zod';
import { FILING_STAGES, STAGES } from './types';

const text = (label: string, max = 200) => z.string().trim().min(1, `Enter ${label}.`).max(max, `Shorten ${label} to ${max} characters.`);
const date = (label: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `Enter ${label}.`);
const cents = z.number().int('Enter a valid amount.').min(0, 'Amounts cannot be negative.').max(10_000_000_000_00, 'That amount is too large.');
export const schemas = {
  estate: z.object({ decedent: text("the decedent's name"), jurisdiction: text('a jurisdiction'), executor: text('an executor'), stage: z.enum(STAGES), dateOfDeath: date('the date of death'), notes: z.string().max(4000, 'Shorten the notes.').optional() }),
  asset: z.object({ name: text('an asset name'), category: text('a category'), valueCents: cents, inclusion: z.enum(['included', 'excluded', 'unresolved']) }),
  obligation: z.object({ name: text('a name'), kind: z.enum(['liability', 'expense', 'reserve']), amountCents: cents, status: z.enum(['confirmed', 'pending', 'disputed', 'settled']) }),
  beneficiary: z.object({ name: text("the beneficiary's name"), relationship: text('a relationship'), shareBps: z.number().int().min(0, 'Shares cannot be negative.').max(10000, 'A share cannot exceed 100%.'), email: z.union([z.literal(''), z.email('Enter a valid email address.')]) }),
  task: z.object({ title: text('a task title'), owner: text('an owner'), due: date('a due date'), priority: z.enum(['low', 'medium', 'high', 'critical']) }),
  filing: z.object({ title: text('a filing title'), due: date('a due date'), stage: z.number().int().min(0).max(FILING_STAGES.length - 1) }),
  message: z.object({ to: text('a recipient'), subject: text('a subject'), body: z.string().trim().min(1, 'Enter a message.').max(8000, 'Shorten the message.') }),
};
