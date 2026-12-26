export const Mark = ({ size = 30, light }: { size?: number; light?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="EverTrust"><path d="M20 2 35 7v13c0 9-6.2 15-15 18C11.2 35 5 29 5 20V7z" fill={light ? '#fff' : '#123D35'} /><path d="M13 11h11l4 4v3H17v2.6h9V24h-9v2.6h11V30H13z" fill={light ? '#123D35' : '#fff'} /><path d="M24 11v4h4z" fill="#B58A46" /></svg>
);
export const Logo = ({ light, compact }: { light?: boolean; compact?: boolean }) => <span className="inline-flex items-center gap-2.5"><Mark light={light} />{!compact && <span className={`serif text-[21px] ${light ? 'text-white' : 'text-ink'}`}>EverTrust</span>}</span>;
