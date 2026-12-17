import { useState, type FormEvent } from 'react';
import {
  Crosshair,
  FolderOpen,
  GitBranch,
  LayoutGrid,
  ListTree,
  Network,
  PanelRightOpen,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  RELATION_CATEGORY_META,
  type RelationCategory,
} from '../../types/vocabulary';
import { FolderBrowserView } from './FolderBrowserView';
import { VocabularyGraph } from '../graph/VocabularyGraph';
import { TreeView } from '../graph/TreeView';
import { ExpandableListView } from '../graph/ExpandableListView';
import { WordInspector } from '../inspector/WordInspector';

const CATEGORIES: RelationCategory[] = [
  'morphological',
  'semantic',
  'lexical',
  'grammar',
];

export function ExplorerWorkspace() {
  const {
    explorerView,
    setExplorerView,
    nodes,
    maxNodesLimit,
    selectedWordId,
    focusWordId,
    hiddenCategories,
    layoutDirection,
    inspectorOpen,
    loading,
    statusMessage,
    errorMessage,
    setInspectorOpen,
    searchAndAddWord,
    expandWordNode,
    toggleCategoryFilter,
    toggleFocusMode,
    runAutoLayout,
    clearMessages,
  } = useWorkspaceStore();

  const [query, setQuery] = useState('');

  const handleSearch = async (e: FormEvent, replaceGraph = false) => {
    e.preventDefault();
    if (!query.trim()) return;
    await searchAndAddWord(query.trim(), replaceGraph);
    setQuery('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Top Toolbar */}
      <div className="border-b border-slate-200 bg-white px-3 py-2.5 sm:px-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Search Bar */}
          <form
            onSubmit={(e) => void handleSearch(e, false)}
            className="flex flex-1 items-center gap-2 max-w-xl"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                name="word-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาหรือเพิ่มคำศัพท์ เช่น value, create, resilient..."
                autoComplete="off"
                spellCheck={false}
                aria-label="Search English word"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="min-h-[44px] shrink-0 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              + เพิ่มคำ
            </button>
            <button
              type="button"
              disabled={loading || !query.trim()}
              onClick={(e) => void handleSearch(e, true)}
              title="เริ่มกราฟใหม่จากคำนี้"
              className="hidden min-h-[44px] shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:inline-flex sm:items-center"
            >
              เริ่มกราฟใหม่
            </button>
          </form>

          {/* View Switcher & Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Explorer view mode"
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={explorerView === 'browse'}
                onClick={() => setExplorerView('browse')}
                className={[
                  'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  explorerView === 'browse'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900',
                ].join(' ')}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Folders
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={explorerView === 'graph'}
                onClick={() => setExplorerView('graph')}
                className={[
                  'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  explorerView === 'graph'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900',
                ].join(' ')}
              >
                <Network className="h-3.5 w-3.5" />
                Graph
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={explorerView === 'tree'}
                onClick={() => setExplorerView('tree')}
                className={[
                  'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  explorerView === 'tree'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900',
                ].join(' ')}
              >
                <GitBranch className="h-3.5 w-3.5" />
                Tree
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={explorerView === 'list'}
                onClick={() => setExplorerView('list')}
                className={[
                  'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  explorerView === 'list'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900',
                ].join(' ')}
              >
                <ListTree className="h-3.5 w-3.5" />
                List
              </button>
            </div>

            {explorerView !== 'browse' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void runAutoLayout(layoutDirection === 'RIGHT' ? 'DOWN' : 'RIGHT')
                  }
                  title="จัดเรียง Node อัตโนมัติด้วย ELK.js"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Auto Layout ({layoutDirection})
                </button>

                <button
                  type="button"
                  onClick={() => void toggleFocusMode()}
                  disabled={!selectedWordId}
                  className={[
                    'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition disabled:opacity-40',
                    focusWordId
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                  ].join(' ')}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Focus
                </button>

                {selectedWordId && (
                  <button
                    type="button"
                    onClick={() => void expandWordNode(selectedWordId)}
                    disabled={loading}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Expand &ldquo;{selectedWordId}&rdquo;
                  </button>
                )}
              </>
            )}

            {!inspectorOpen && (
              <button
                type="button"
                onClick={() => setInspectorOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <PanelRightOpen className="h-3.5 w-3.5" />
                Inspector
              </button>
            )}
          </div>
        </div>

        {/* Category Filters & Node Budget (Graph / Tree / List modes) */}
        {explorerView !== 'browse' && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((cat) => {
                const meta = RELATION_CATEGORY_META[cat];
                const isHidden = hiddenCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => void toggleCategoryFilter(cat)}
                    className={[
                      'inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition',
                      isHidden
                        ? 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                        : `${meta.borderClass} ${meta.bgClass} ${meta.textClass}`,
                    ].join(' ')}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: isHidden ? '#94a3b8' : meta.color }}
                    />
                    {meta.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
              <span>
                Nodes: <strong className="text-slate-800">{nodes.length}</strong> / {maxNodesLimit}
              </span>
            </div>
          </div>
        )}

        {/* Status / Error Bar */}
        {(statusMessage || errorMessage) && (
          <div
            role={errorMessage ? 'alert' : 'status'}
            aria-live={errorMessage ? 'assertive' : 'polite'}
            className={[
              'mt-2 flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium',
              errorMessage
                ? 'border border-rose-200 bg-rose-50 text-rose-700'
                : 'border border-indigo-200 bg-indigo-50 text-indigo-800',
            ].join(' ')}
          >
            <span>{errorMessage ?? statusMessage}</span>
            <button
              type="button"
              onClick={clearMessages}
              className="ml-3 text-xs underline opacity-75 hover:opacity-100"
            >
              ปิด
            </button>
          </div>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="min-w-0 flex-1 bg-slate-50">
          {explorerView === 'browse' && <FolderBrowserView />}
          {explorerView === 'graph' && <VocabularyGraph />}
          {explorerView === 'tree' && <TreeView />}
          {explorerView === 'list' && <ExpandableListView />}
        </div>

        {/* Desktop inline inspector, Mobile/Tablet overlay drawer */}
        {inspectorOpen && (
          <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30 lg:static lg:z-auto lg:bg-transparent">
            <div className="h-full w-full max-w-md lg:max-w-none">
              <WordInspector />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
