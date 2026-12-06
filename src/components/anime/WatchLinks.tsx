import { ExternalLink } from 'lucide-react';

interface WatchLinksProps {
  links: Array<{ name: string; url: string }>;
}

export function WatchLinks({ links }: WatchLinksProps) {
  if (!links.length) {
    return <p className="text-xs text-[#9A9AB0]">No official streaming links listed.</p>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {links.map((link) => (
        <a
          key={`${link.name}-${link.url}`}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#2A2A38] bg-[#1C1C27] px-3.5 text-xs font-medium text-[#F2F2F7] transition-colors hover:border-[#A78BFA]/60 hover:text-[#A78BFA]"
        >
          <span>{link.name}</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}
