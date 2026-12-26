/// <reference types="vite/client" />
declare const __BUILD_TIME__: string;
declare module '*.md?raw' { const t: string; export default t; }
declare module 'pdfjs-dist/build/pdf.worker.min.mjs?url' { const u: string; export default u; }
