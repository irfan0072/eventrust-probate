export const MAX_FILE_BYTES = 3 * 1024 * 1024;
export const MAX_TEXT_CHARS = 120_000;

/** Reads a TXT or text-based PDF inside the browser. Nothing is uploaded. */
export async function readFileText(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error('This file is larger than 3 MB. Paste the relevant text instead.');
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf && !/\.(txt|md|csv)$/i.test(file.name) && !file.type.startsWith('text/')) throw new Error('Only TXT and text-based PDF files can be read. Paste the text instead.');
  if (!isPdf) return (await file.text()).slice(0, MAX_TEXT_CHARS);
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false } as Parameters<typeof pdfjs.getDocument>[0]).promise;
  const pages: string[] = [];
  for (let p = 1; p <= Math.min(pdf.numPages, 60); p++) {
    const items = (await (await pdf.getPage(p)).getTextContent()).items as { str?: string; hasEOL?: boolean }[];
    pages.push(items.map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : ' ')).join('').trim());
  }
  const text = pages.filter(Boolean).join('\n\n');
  if (text.length < 20) throw new Error('No text was found in this PDF. It may be a scan. Paste the text instead.');
  return text.slice(0, MAX_TEXT_CHARS);
}
