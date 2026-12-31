import Avatar from '@/components/Avatar';
import type { ShownPerson } from '@/lib/safety';

/** Someone whose profile can't be opened right now, with a button to change that. */
export default function PersonLine({ person, children }: { person: ShownPerson; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-2">
      <Avatar person={person} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-extrabold">{person.displayName || person.username}</span>
        <span className="truncate text-sm text-mute">@{person.username}</span>
      </span>
      {children}
    </li>
  );
}
