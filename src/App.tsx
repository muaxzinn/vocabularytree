import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  Bookmark,
  Clock,
  GraduationCap,
  Home,
  Layers,
  Menu,
  Network,
  Settings,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { db } from './db/database';
import { getBackupStatus } from './services/backupService';
import { useWorkspaceStore } from './store/useWorkspaceStore';
import type { SidebarTab } from './types/vocabulary';
import { HomePage } from './components/pages/HomePage';
import { ExplorerWorkspace } from './components/explorer/ExplorerWorkspace';
import { VocabularyPage } from './components/pages/VocabularyPage';
import { BookmarksPage } from './components/pages/BookmarksPage';
import { HistoryPage } from './components/pages/HistoryPage';
import { FlashcardsPage } from './components/pages/FlashcardsPage';
import { QuizPage } from './components/pages/QuizPage';
import { SettingsPage } from './components/pages/SettingsPage';

const NAV_ITEMS: Array<{
  id: SidebarTab;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explorer', label: 'Word Explorer', icon: Network },
  { id: 'vocabulary', label: 'My Vocabulary', icon: BookOpen },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'quiz', label: 'Quiz', icon: GraduationCap },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function App() {
  const { initialized, activeTab, setActiveTab, initializeWorkspace } =
    useWorkspaceStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const settings = useLiveQuery(() => db.userSettings.get('default'), []);
  const backupStatus = settings ? getBackupStatus(settings) : null;

  useEffect(() => {
    void initializeWorkspace();
  }, [initializeWorkspace]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleSelectNav = (id: SidebarTab) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  if (!initialized) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 text-sm text-slate-500">
        กำลังเปิดฐานข้อมูล Local IndexedDB...
      </div>
    );
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only fixed left-3 top-3 z-[60] rounded-lg bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-lg focus:not-sr-only focus-visible:ring-2 focus-visible:ring-indigo-600"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-indigo-400">
            <Network className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">
              Word Expansion
            </div>
            <div className="text-[11px] text-slate-500">Personal Local-First</div>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={[
                  'flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition',
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                ].join(' ')}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.id === 'settings' && backupStatus?.needsBackup && (
                  <span
                    title="มีข้อมูลเปลี่ยนแปลงหลัง Backup ล่าสุด"
                    className="h-2 w-2 rounded-full bg-amber-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-600">
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                  Online
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                  Offline Mode
                </>
              )}
            </span>
            <span className="text-[11px] text-slate-400">IndexedDB</span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-64 flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <span className="text-sm font-bold text-slate-900">Word Expansion</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={[
                      'flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium',
                      active
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100',
                    ].join(' ')}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile Header */}
        <header className="relative z-50 flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2 md:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold text-slate-900">Word Expansion</span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
              isOnline
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </header>

        {/* Active View */}
        <main id="main-content" tabIndex={-1} className="min-h-0 flex-1 overflow-hidden">
          {activeTab === 'home' && <HomePage />}
          {activeTab === 'explorer' && <ExplorerWorkspace />}
          {activeTab === 'vocabulary' && <VocabularyPage />}
          {activeTab === 'bookmarks' && <BookmarksPage />}
          {activeTab === 'history' && <HistoryPage />}
          {activeTab === 'flashcards' && <FlashcardsPage />}
          {activeTab === 'quiz' && <QuizPage />}
          {activeTab === 'settings' && <SettingsPage />}
        </main>
      </div>
    </div>
  );
}

export default App;
