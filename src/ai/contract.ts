import { z } from 'zod';
/** Shared request and response contract between the browser and the optional /api/avery function. */
export const AveryRequest = z.object({
  question: z.string().min(1).max(600),
  facts: z.array(z.string().max(900)).max(16),
  sources: z.array(z.object({ id: z.string().max(80), label: z.string().max(200), quote: z.string().max(1200) })).max(8),
});
export const AveryResponse = z.object({ text: z.string().min(1).max(2400), citedIds: z.array(z.string()).max(8), insufficientEvidence: z.boolean() });
export type AveryRequest = z.infer<typeof AveryRequest>;
/** Every amount and percentage in generated text must already exist in the supplied facts. */
export const unsupportedFigures = (text: string, facts: string[]) => {
  const src = facts.join(' ').replace(/,/g, '');
  return (text.match(/\$\s?\d[\d,]*(?:\.\d+)?|\d+(?:\.\d+)?%/g) ?? []).filter((n) => !src.includes(n.replace(/[,\s]/g, '')));
};
