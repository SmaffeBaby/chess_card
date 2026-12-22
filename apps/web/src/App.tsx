import { lazy, Suspense } from 'react';
import { AppHeader } from '@/components/layout/AppHeader';
import { NavLink } from '@/components/ui/NavLink';
import { HomeView } from '@/views/HomeView';
import { FriendsView } from '@/views/FriendsView';
import { usePathname } from '@/router';

const TrainingView = lazy(() => import('@/views/TrainingView').then(module => ({ default: module.TrainingView })));
const ProfileView = lazy(() => import('@/views/ProfileView').then(module => ({ default: module.ProfileView })));
const RoomView = lazy(() => import('@/views/RoomView').then(module => ({ default: module.RoomView })));

export default function App() {
  const path = usePathname().replace(/\/+$/, '') || '/';
  const trainingMode = path === '/training/28card' ? '28card' : path === '/training/7hands' ? '7hands' : path === '/training/classic' ? 'classic' : undefined;
  const roomId = path.match(/^\/game\/([0-9a-f-]{36})\/?$/i)?.[1].toLowerCase();
  return <div className="app-shell mx-auto max-w-6xl px-3 py-3 sm:px-5 sm:py-8 md:px-10">
    <AppHeader />
    <Suspense fallback={<main className="py-12 text-sm opacity-60" aria-live="polite">Загружаем доску…</main>}>
    {path === '/' ? <HomeView /> : (path === '/training' || trainingMode) ? <TrainingView mode={trainingMode} /> : path === '/friends' ? <FriendsView /> : path === '/profile' ? <ProfileView /> : roomId ? <RoomView id={roomId} /> : <main className="py-16"><h1 className="text-3xl font-semibold">Страница не найдена</h1><NavLink href="/" className="mt-5 inline-block text-primary underline">На главную</NavLink></main>}
    </Suspense>
  </div>;
}
