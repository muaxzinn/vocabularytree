import { useCallback, useMemo } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  MarkerType,
  type Edge,
  type NodeMouseHandler,
  type OnNodeDrag,
} from '@xyflow/react';
import {
  getHiddenByCollapseSet,
  useWorkspaceStore,
} from '../../store/useWorkspaceStore';
import {
  RELATION_CATEGORY_META,
  RELATION_TYPE_LABELS,
} from '../../types/vocabulary';
import { WordNode, type WordFlowNode } from './WordNode';

const nodeTypes = {
  wordNode: WordNode,
};

export function VocabularyGraph() {
  const {
    nodes,
    edges,
    rootWordId,
    selectedWordId,
    focusWordId,
    collapsedNodeIds,
    hiddenCategories,
    hiddenRelationTypes,
    viewport,
    selectWord,
    expandWordNode,
    toggleCollapseNode,
    updateNodePosition,
    setViewport,
  } = useWorkspaceStore();

  const hiddenByCollapse = useMemo(
    () => getHiddenByCollapseSet(nodes, collapsedNodeIds),
    [nodes, collapsedNodeIds],
  );

  const visibleEdgesRaw = useMemo(
    () =>
      edges.filter(
        (e) =>
          !hiddenCategories.includes(e.category) &&
          !hiddenRelationTypes.includes(e.relationType) &&
          !hiddenByCollapse.has(e.source) &&
          !hiddenByCollapse.has(e.target),
      ),
    [edges, hiddenCategories, hiddenRelationTypes, hiddenByCollapse],
  );

  // Connected set for Focus Mode
  const focusConnectedIds = useMemo(() => {
    if (!focusWordId) return null;
    const connected = new Set<string>([focusWordId]);
    for (const e of visibleEdgesRaw) {
      if (e.source === focusWordId) connected.add(e.target);
      if (e.target === focusWordId) connected.add(e.source);
    }
    return connected;
  }, [focusWordId, visibleEdgesRaw]);

  const parentHasChildrenSet = useMemo(() => {
    const set = new Set<string>();
    for (const n of nodes) {
      if (n.parentId) set.add(n.parentId);
    }
    return set;
  }, [nodes]);

  const flowNodes: WordFlowNode[] = useMemo(() => {
    return nodes
      .filter((n) => !hiddenByCollapse.has(n.id))
      .map((n) => ({
        id: n.id,
        type: 'wordNode',
        position: n.position,
        data: {
          wordId: n.id,
          label: n.word,
          depth: n.depth,
          cefrLevel: n.cefrLevel,
          primaryPos: n.primaryPos,
          expanded: n.expanded,
          hasChildren: parentHasChildrenSet.has(n.id),
          isCollapsed: collapsedNodeIds.includes(n.id),
          isSelected: selectedWordId === n.id,
          isDimmed: Boolean(focusConnectedIds && !focusConnectedIds.has(n.id)),
          isRoot: rootWordId === n.id,
          onExpand: (id: string) => void expandWordNode(id),
          onToggleCollapse: (id: string) => void toggleCollapseNode(id),
        },
      }));
  }, [
    nodes,
    hiddenByCollapse,
    parentHasChildrenSet,
    collapsedNodeIds,
    selectedWordId,
    focusConnectedIds,
    rootWordId,
    expandWordNode,
    toggleCollapseNode,
  ]);

  const flowEdges: Edge[] = useMemo(() => {
    return visibleEdgesRaw.map((e) => {
      const catMeta = RELATION_CATEGORY_META[e.category];
      const isHighlighted =
        !focusConnectedIds ||
        e.source === focusWordId ||
        e.target === focusWordId;

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: RELATION_TYPE_LABELS[e.relationType] ?? e.relationType,
        type: 'smoothstep',
        animated: selectedWordId === e.source || selectedWordId === e.target,
        style: {
          stroke: catMeta.color,
          strokeWidth: isHighlighted ? 2 : 1,
          opacity: isHighlighted ? 0.9 : 0.18,
        },
        labelStyle: {
          fontSize: 10,
          fontWeight: 600,
          fill: catMeta.color,
        },
        labelBgStyle: {
          fill: '#ffffff',
          fillOpacity: 0.92,
        },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: catMeta.color,
          width: 16,
          height: 16,
        },
      };
    });
  }, [visibleEdgesRaw, focusConnectedIds, focusWordId, selectedWordId]);

  const handleNodeClick: NodeMouseHandler<WordFlowNode> = useCallback(
    (_event, node) => {
      selectWord(node.id);
    },
    [selectWord],
  );

  const handleNodeDragStop: OnNodeDrag<WordFlowNode> = useCallback(
    (_event, node) => {
      void updateNodePosition(node.id, {
        x: Math.round(node.position.x),
        y: Math.round(node.position.y),
      });
    },
    [updateNodePosition],
  );

  if (nodes.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center text-slate-500">
        <p className="text-base font-medium text-slate-700">
          ยังไม่มีคำศัพท์ในพื้นที่กราฟ
        </p>
        <p className="mt-1 text-sm">
          พิมพ์คำศัพท์ภาษาอังกฤษในช่องค้นหาด้านบนเพื่อเริ่มขยายเครือข่ายคำศัพท์
        </p>
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        onNodeClick={handleNodeClick}
        onNodeDragStop={handleNodeDragStop}
        defaultViewport={viewport}
        onMoveEnd={(_e, vp) => void setViewport(vp)}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.25}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#e2e8f0" gap={20} size={1} />
        <Controls
          position="bottom-left"
          showInteractive={false}
          className="!rounded-xl !border !border-slate-200 !bg-white !shadow-sm"
        />
        <MiniMap
          position="bottom-right"
          className="!hidden !rounded-xl !border !border-slate-200 !bg-white/95 !shadow-sm md:!block"
          nodeColor={(n) => (n.data?.isRoot ? '#4f46e5' : '#94a3b8')}
          maskColor="rgba(15, 23, 42, 0.08)"
        />
      </ReactFlow>
    </div>
  );
}
