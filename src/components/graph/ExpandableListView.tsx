import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import {
  getHiddenByCollapseSet,
  useWorkspaceStore,
} from '../../store/useWorkspaceStore';
import {
  RELATION_CATEGORY_META,
  RELATION_TYPE_LABELS,
  type RelationCategory,
} from '../../types/vocabulary';

const CATEGORIES: RelationCategory[] = [
  'morphological',
  'semantic',
  'lexical',
  'grammar',
];

export function ExpandableListView() {
  const {
    nodes,
    edges,
    selectedWordId,
    collapsedNodeIds,
    hiddenCategories,
    hiddenRelationTypes,
    selectWord,
    expandWordNode,
  } = useWorkspaceStore();

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    morphological: true,
    semantic: true,
    lexical: true,
    grammar: true,
  });

  const hiddenByCollapse = useMemo(
    () => getHiddenByCollapseSet(nodes, collapsedNodeIds),
    [nodes, collapsedNodeIds],
  );

  const groupedEdges = useMemo(() => {
    const groups: Record<RelationCategory, typeof edges> = {
      morphological: [],
      semantic: [],
      lexical: [],
      grammar: [],
    };
    for (const e of edges) {
      if (hiddenCategories.includes(e.category)) continue;
      if (hiddenRelationTypes.includes(e.relationType)) continue;
      if (hiddenByCollapse.has(e.source) || hiddenByCollapse.has(e.target)) continue;
      groups[e.category].push(e);
    }
    return groups;
  }, [edges, hiddenCategories, hiddenRelationTypes, hiddenByCollapse]);

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Active Nodes ({nodes.filter((n) => !hiddenByCollapse.has(n.id)).length})
          </div>
          <div className="flex flex-wrap gap-2">
            {nodes
              .filter((n) => !hiddenByCollapse.has(n.id))
              .map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => selectWord(n.id)}
                  className={[
                    'min-h-[36px] rounded-lg border px-3 py-1.5 text-sm font-medium transition',
                    selectedWordId === n.id
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-300',
                  ].join(' ')}
                >
                  {n.word}
                </button>
              ))}
          </div>
        </div>

        {CATEGORIES.map((category) => {
          const meta = RELATION_CATEGORY_META[category];
          const items = groupedEdges[category];
          const isOpen = openGroups[category];

          return (
            <div
              key={category}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <button
                type="button"
                onClick={() =>
                  setOpenGroups((prev) => ({ ...prev, [category]: !prev[category] }))
                }
                className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
              >
                <div className="flex items-center gap-2.5">
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-500" />
                  )}
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span className="font-semibold text-slate-900">{meta.label}</span>
                  <span className="text-xs text-slate-500">({meta.thaiLabel})</span>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {items.length}
                </span>
              </button>

              {isOpen && (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {items.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-400">
                      ยังไม่มีความสัมพันธ์ประเภทนี้ในกราฟปัจจุบัน
                    </div>
                  ) : (
                    items.map((edge) => (
                      <div
                        key={edge.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 hover:bg-slate-50"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <button
                            type="button"
                            onClick={() => selectWord(edge.source)}
                            className="font-medium text-slate-800 hover:text-indigo-600"
                          >
                            {edge.source}
                          </button>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                          >
                            {RELATION_TYPE_LABELS[edge.relationType]}
                          </span>
                          <button
                            type="button"
                            onClick={() => selectWord(edge.target)}
                            className="font-semibold text-indigo-700 hover:underline"
                          >
                            {edge.target}
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="hidden text-[11px] text-slate-400 sm:inline">
                            {edge.sourceRef}
                          </span>
                          <button
                            type="button"
                            onClick={() => void expandWordNode(edge.target)}
                            className="flex h-8 items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-medium text-slate-700 hover:bg-indigo-600 hover:text-white"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Expand
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
