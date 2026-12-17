import { useMemo } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  RELATION_CATEGORY_META,
  RELATION_TYPE_LABELS,
  type StoredGraphEdge,
  type StoredGraphNode,
} from '../../types/vocabulary';

export function TreeView() {
  const {
    nodes,
    edges,
    selectedWordId,
    collapsedNodeIds,
    hiddenCategories,
    hiddenRelationTypes,
    selectWord,
    expandWordNode,
    toggleCollapseNode,
  } = useWorkspaceStore();

  const visibleEdges = useMemo(
    () =>
      edges.filter(
        (e) =>
          !hiddenCategories.includes(e.category) &&
          !hiddenRelationTypes.includes(e.relationType),
      ),
    [edges, hiddenCategories, hiddenRelationTypes],
  );

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, Array<{ node: StoredGraphNode; edge: StoredGraphEdge }>>();
    for (const e of visibleEdges) {
      const targetNode = nodeMap.get(e.target);
      if (!targetNode) continue;
      // Follow tree parent hierarchy so cycles never occur in Tree View
      if (targetNode.parentId !== e.source) continue;
      const list = map.get(e.source) ?? [];
      if (!list.some((item) => item.node.id === targetNode.id)) {
        list.push({ node: targetNode, edge: e });
      }
      map.set(e.source, list);
    }
    return map;
  }, [visibleEdges, nodeMap]);

  const roots = useMemo(
    () => nodes.filter((n) => n.parentId === null || !nodeMap.has(n.parentId)),
    [nodes, nodeMap],
  );

  const renderBranch = (
    node: StoredGraphNode,
    incomingEdge?: StoredGraphEdge,
    visited = new Set<string>(),
  ) => {
    if (visited.has(node.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(node.id);

    const children = childrenByParent.get(node.id) ?? [];
    const isCollapsed = collapsedNodeIds.includes(node.id);
    const isSelected = selectedWordId === node.id;
    const catMeta = incomingEdge ? RELATION_CATEGORY_META[incomingEdge.category] : null;

    return (
      <li key={node.id} className="my-1.5">
        <div
          onClick={() => selectWord(node.id)}
          className={[
            'flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 transition',
            isSelected
              ? 'border-indigo-500 bg-indigo-50/70'
              : 'border-slate-200 bg-white hover:border-slate-300',
          ].join(' ')}
        >
          <div className="flex min-w-0 items-center gap-2">
            {children.length > 0 ? (
              <button
                type="button"
                aria-label="Toggle branch"
                onClick={(e) => {
                  e.stopPropagation();
                  void toggleCollapseNode(node.id);
                }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                {isCollapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
            ) : (
              <span className="h-2 w-2 shrink-0 rounded-full bg-slate-300 ml-2.5 mr-2" />
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">{node.word}</span>
                {node.primaryPos && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                    {node.primaryPos}
                  </span>
                )}
                {incomingEdge && catMeta && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${catMeta.bgClass} ${catMeta.textClass} ${catMeta.borderClass}`}
                  >
                    {RELATION_TYPE_LABELS[incomingEdge.relationType]}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void expandWordNode(node.id);
            }}
            className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-indigo-50 px-2.5 text-xs font-medium text-indigo-700 hover:bg-indigo-600 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Expand
          </button>
        </div>

        {!isCollapsed && children.length > 0 && (
          <ul className="ml-4 border-l-2 border-slate-200 pl-3 sm:ml-6 sm:pl-4">
            {children.map(({ node: child, edge }) =>
              renderBranch(child, edge, nextVisited),
            )}
          </ul>
        )}
      </li>
    );
  };

  if (nodes.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        ยังไม่มีคำศัพท์ในมุมมอง Tree View
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
          <span>ซิงก์ข้อมูลเดียวกับ Knowledge Graph ({nodes.length} คำ)</span>
          <span>คลิกคำเพื่อเปิด Word Inspector</span>
        </div>
        <ul>{roots.map((r) => renderBranch(r))}</ul>
      </div>
    </div>
  );
}
