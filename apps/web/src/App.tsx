import { AppHeader } from '@/components/layout/AppHeader';
import { TrainingView } from '@/views/TrainingView';

export default function App() {
  return <div className="mx-auto max-w-6xl px-5 py-8 md:px-10">
    <AppHeader />
    <TrainingView />
  </div>;
}
