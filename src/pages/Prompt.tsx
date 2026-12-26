import { Copy, Download } from 'lucide-react';
import prompt from '../../MASTER_PROMPT.md?raw';
import { useStore } from '@/store/store';
import { download } from '@/domain/util';
import { Button, PageHeader } from '@/components/ui';
export default function Prompt() {
  const toast = useStore((x) => x.toast);
  return <><PageHeader title="Master Prompt" sub={`The complete text the user submitted, unchanged. ${prompt.length.toLocaleString()} characters.`} actions={<><Button icon={Copy} onClick={() => navigator.clipboard.writeText(prompt).then(() => toast('Master Prompt copied'), () => toast('Copy was blocked by the browser. Use Download instead.', 'error'))}>Copy</Button><Button variant="primary" icon={Download} onClick={() => download('MASTER_PROMPT.md', prompt, 'text/markdown')}>Download</Button></>} /><pre tabIndex={0} aria-label="Master Prompt text" className="panel max-h-[75dvh] overflow-auto whitespace-pre-wrap p-5 font-mono text-[13px] leading-relaxed sm:p-7">{prompt}</pre></>;
}
