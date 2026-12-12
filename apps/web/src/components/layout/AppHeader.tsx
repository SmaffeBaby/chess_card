import { Crown } from 'lucide-react';

export function AppHeader() {
  return <header className="flex items-center justify-between border-b border-border pb-6">
    <a href="/" className="flex items-center gap-3 text-xl font-semibold"><Crown size={28} /> Chess Platform</a>
  </header>;
}
