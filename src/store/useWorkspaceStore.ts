import { create } from 'zustand';
import {
  db,
  DEFAULT_GRAPH_LAYOUT_ID,
  ensureUserSettings,
  markDataMutated,
  normalizeWordId,
} from '../db/database';
import { seedInitialDatabaseIfEmpty } from '../data/curatedSeed';
import { ensureOxfordBaseSeeded } from '../services/vocabPackService';
import {
  getExpansionRelations,
  lookupAndCacheWord,
  recordSearchHistory,
} from '../services/vocabularyEngine';
import { computeAutoLayout } from '../services/layoutService';
import type {
  ExplorerViewMode,
  GraphLayoutRecord,
  RelationCategory,
  RelationType,
  SidebarTab,
  StoredGraphEdge,
  StoredGraphNode,
} from '../types/vocabulary';

const VALID_TABS: SidebarTab[] = [
  'home',
  'explorer',
  'vocabulary',
  'bookmarks',
  'history',
  'flashcards',
  'quiz',
  'settings',
];

function getInitialTabFromHash(): SidebarTab {
  if (typeof window === 'undefined') return 'explorer';
  const cleaned = window.location.hash.replace(/^#\/?/, '').split('?')[0] as SidebarTab;
  return VALID_TABS.includes(cleaned) ? cleaned : 'explorer';
}

/**
 * Check whether `candidateAncestorId` is already an ancestor of `nodeId`
 * in the current graph, preventing cyclic parent-child loops.
 */
export function isCyclicTarget(
  nodes: StoredGraphNode[],
  sourceId: string,
  targetId: string,
): boolean {
  if (sourceId === targetId) return true;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  let cursor = nodeMap.get(sourceId)?.parentId ?? null;
  const visited = new Set<string>([sourceId]);
  while (cursor) {
    if (cursor === targetId) return true;
    if (visited.has(cursor)) break;
    visited.add(cursor);
    cursor = nodeMap.get(cursor)?.parentId ?? null;
  }
  return false;
}

/**
 * Compute all descendant IDs of a collapsed node so Graph, Tree, and List stay 100% synced.
 */
export function getHiddenByCollapseSet(
  nodes: StoredGraphNode[],
  collapsedNodeIds: string[],
): Set<string> {
  const hidden = new Set<string>();
  if (collapsedNodeIds.length === 0) return hidden;

  const childrenMap = new Map<string, string[]>();
  for (const n of nodes) {
    if (n.parentId) {
      const list = childrenMap.get(n.parentId) ?? [];
      list.push(n.id);
      childrenMap.set(n.parentId, list);
    }
  }

  const stack = [...collapsedNodeIds];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const kids = childrenMap.get(current) ?? [];
    for (const kid of kids) {
      if (!hidden.has(kid)) {
        hidden.add(kid);
        stack.push(kid);
      }
    }
  }
  return hidden;
}

interface WorkspaceState {
  initialized: boolean;
  loading: boolean;
  statusMessage: string | null;
  errorMessage: string | null;

  activeTab: SidebarTab;
  explorerView: ExplorerViewMode;
  inspectorOpen: boolean;

  rootWordId: string | null;
  selectedWordId: string | null;
  focusWordId: string | null;
  nodes: StoredGraphNode[];
  edges: StoredGraphEdge[];
  viewport: { x: number; y: number; zoom: number };
  collapsedNodeIds: string[];
  hiddenCategories: RelationCategory[];
  hiddenRelationTypes: RelationType[];
  maxNodesLimit: number;
  layoutDirection: 'RIGHT' | 'DOWN';

  initializeWorkspace: () => Promise<void>;
  setActiveTab: (tab: SidebarTab) => void;
  setExplorerView: (view: ExplorerViewMode) => void;
  setInspectorOpen: (open: boolean) => void;
  selectWord: (wordId: string | null) => void;

  searchAndAddWord: (query: string, replaceGraph?: boolean) => Promise<boolean>;
  expandWordNode: (wordId: string, allowOnlineFetch?: boolean) => Promise<void>;
  toggleCollapseNode: (wordId: string) => Promise<void>;
  toggleCategoryFilter: (category: RelationCategory) => Promise<void>;
  toggleRelationTypeFilter: (relationType: RelationType) => Promise<void>;
  toggleFocusMode: (wordId?: string | null) => Promise<void>;
  setMaxNodesLimit: (limit: number) => Promise<void>;
  updateNodePosition: (wordId: string, position: { x: number; y: number }) => Promise<void>;
  setViewport: (viewport: { x: number; y: number; zoom: number }) => Promise<void>;
  runAutoLayout: (direction?: 'RIGHT' | 'DOWN') => Promise<void>;
  resetGraphToWord: (wordId: string) => Promise<void>;
  clearMessages: () => void;
  persistLayout: () => Promise<void>;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  initialized: false,
  loading: false,
  statusMessage: null,
  errorMessage: null,

  activeTab: getInitialTabFromHash(),
  explorerView: 'browse',
  inspectorOpen: false,

  rootWordId: null,
  selectedWordId: null,
  focusWordId: null,
  nodes: [],
  edges: [],
  viewport: { x: 40, y: 40, zoom: 0.9 },
  collapsedNodeIds: [],
  hiddenCategories: [],
  hiddenRelationTypes: [],
  maxNodesLimit: 60,
  layoutDirection: 'RIGHT',

  initializeWorkspace: async () => {
    set({ loading: true, errorMessage: null });
    try {
      await seedInitialDatabaseIfEmpty();
      await ensureOxfordBaseSeeded();
      const settings = await ensureUserSettings();
      const savedLayout = await db.graphLayouts.get(DEFAULT_GRAPH_LAYOUT_ID);

      if (savedLayout && savedLayout.nodes.length > 0) {
        set({
          initialized: true,
          loading: false,
          rootWordId: savedLayout.rootWordId,
          selectedWordId: savedLayout.rootWordId ?? savedLayout.nodes[0]?.id ?? null,
          focusWordId: savedLayout.focusWordId,
          nodes: savedLayout.nodes,
          edges: savedLayout.edges,
          viewport: savedLayout.viewport,
          collapsedNodeIds: savedLayout.collapsedNodeIds,
          hiddenCategories: savedLayout.hiddenCategories,
          hiddenRelationTypes: savedLayout.hiddenRelationTypes,
          maxNodesLimit: savedLayout.maxNodesLimit || settings.maxTotalNodes,
          layoutDirection: settings.defaultLayoutDirection,
        });
        return;
      }

      // First-run default: start with "value" and expand its curated first level
      set({
        initialized: true,
        loading: false,
        maxNodesLimit: settings.maxTotalNodes,
        layoutDirection: settings.defaultLayoutDirection,
      });
      await get().resetGraphToWord('value');
    } catch (err) {
      set({
        initialized: true,
        loading: false,
        errorMessage:
          err instanceof Error ? err.message : 'ไม่สามารถโหลดฐานข้อมูลในเครื่องได้',
      });
    }
  },

  setActiveTab: (tab) => {
    if (typeof window !== 'undefined') {
      const targetHash = `#/${tab}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }
    set({ activeTab: tab });
  },

  setExplorerView: (view) => set({ explorerView: view }),
  setInspectorOpen: (open) => set({ inspectorOpen: open }),
  selectWord: (wordId) =>
    set((state) => ({
      selectedWordId: wordId,
      inspectorOpen: wordId ? true : state.inspectorOpen,
    })),

  clearMessages: () => set({ statusMessage: null, errorMessage: null }),

  persistLayout: async () => {
    const state = get();
    const record: GraphLayoutRecord = {
      id: DEFAULT_GRAPH_LAYOUT_ID,
      name: state.rootWordId ? `Graph: ${state.rootWordId}` : 'Active Workspace',
      rootWordId: state.rootWordId,
      nodes: state.nodes,
      edges: state.edges,
      viewport: state.viewport,
      collapsedNodeIds: state.collapsedNodeIds,
      hiddenCategories: state.hiddenCategories,
      hiddenRelationTypes: state.hiddenRelationTypes,
      focusWordId: state.focusWordId,
      maxNodesLimit: state.maxNodesLimit,
      updatedAt: new Date().toISOString(),
    };
    await db.graphLayouts.put(record);
  },

  searchAndAddWord: async (query, replaceGraph = false) => {
    const normalized = normalizeWordId(query);
    if (!normalized) return false;

    set({ loading: true, errorMessage: null, statusMessage: null });
    try {
      const bundle = await lookupAndCacheWord(normalized);
      await recordSearchHistory(query, bundle ? bundle.word.id : null);

      if (!bundle) {
        set({
          loading: false,
          errorMessage: `ไม่พบคำว่า "${query}" ในฐานข้อมูลเครื่องและไม่สามารถดึงข้อมูลออนไลน์ได้ (ตรวจสอบการเชื่อมต่อหรือคำสะกด)`,
        });
        return false;
      }

      const primaryPos = bundle.senses[0]?.partOfSpeech;
      const state = get();

      if (replaceGraph || state.nodes.length === 0) {
        const rootNode: StoredGraphNode = {
          id: bundle.word.id,
          word: bundle.word.word,
          depth: 0,
          parentId: null,
          position: { x: 0, y: 0 },
          expanded: false,
          cefrLevel: bundle.word.cefrLevel,
          primaryPos,
        };
        set({
          rootWordId: bundle.word.id,
          selectedWordId: bundle.word.id,
          focusWordId: null,
          nodes: [rootNode],
          edges: [],
          collapsedNodeIds: [],
          activeTab: 'explorer',
          inspectorOpen: true,
          loading: false,
          statusMessage: bundle.fetchedOnline
            ? `ดึงข้อมูล "${bundle.word.word}" จากพจนานุกรมออนไลน์และบันทึกลงเครื่องแล้ว`
            : `เปิดคำว่า "${bundle.word.word}" จากฐานข้อมูล Offline ในเครื่องแล้ว`,
        });
        await get().expandWordNode(bundle.word.id, false);
        return true;
      }

      // Add into existing graph without duplicating
      const exists = state.nodes.some((n) => n.id === bundle.word.id);
      if (exists) {
        set({
          selectedWordId: bundle.word.id,
          activeTab: 'explorer',
          inspectorOpen: true,
          loading: false,
          statusMessage: `คำว่า "${bundle.word.word}" มีอยู่ใน Graph แล้ว — โฟกัสที่คำนี้ให้ทันที`,
        });
        return true;
      }

      if (state.nodes.length >= state.maxNodesLimit) {
        set({
          loading: false,
          errorMessage: `จำนวน Node ถึงขีดจำกัด (${state.maxNodesLimit} คำ) แล้ว — เพิ่มขีดจำกัดหรือรีเซ็ต Graph ก่อน`,
        });
        return false;
      }

      const newNode: StoredGraphNode = {
        id: bundle.word.id,
        word: bundle.word.word,
        depth: 0,
        parentId: null,
        position: { x: 0, y: state.nodes.length * 90 },
        expanded: false,
        cefrLevel: bundle.word.cefrLevel,
        primaryPos,
      };
      const updatedNodes = await computeAutoLayout(
        [...state.nodes, newNode],
        state.edges,
        state.layoutDirection,
      );
      set({
        nodes: updatedNodes,
        selectedWordId: bundle.word.id,
        activeTab: 'explorer',
        inspectorOpen: true,
        loading: false,
        statusMessage: `เพิ่มคำว่า "${bundle.word.word}" ลงใน Graph แล้ว`,
      });
      await get().persistLayout();
      return true;
    } catch (err) {
      set({
        loading: false,
        errorMessage: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการค้นหาคำศัพท์',
      });
      return false;
    }
  },

  expandWordNode: async (wordId, allowOnlineFetch = true) => {
    const normalized = normalizeWordId(wordId);
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === normalized);
    if (!sourceNode) return;

    if (state.nodes.length >= state.maxNodesLimit) {
      set({
        errorMessage: `จำนวน Node ถึงขีดจำกัด (${state.maxNodesLimit} คำ) แล้ว เพื่อรักษาความลื่นไหลของกราฟ`,
      });
      return;
    }

    set({ loading: true, errorMessage: null });
    try {
      const settings = await ensureUserSettings();
      const remainingSlots = Math.max(0, state.maxNodesLimit - state.nodes.length);
      const relations = await getExpansionRelations(normalized, {
        allowOnlineFetch,
        limit: Math.min(settings.maxNodesPerExpansion, Math.max(remainingSlots, 6)),
      });

      const existingNodeIds = new Set(state.nodes.map((n) => n.id));
      const existingEdgeIds = new Set(state.edges.map((e) => e.id));
      const nextNodes = [...state.nodes];
      const nextEdges = [...state.edges];

      let addedCount = 0;

      for (const rel of relations) {
        const targetId = rel.targetWordId;

        // Anti-cycle protection: never expand back into an ancestor or self
        if (isCyclicTarget(nextNodes, normalized, targetId)) {
          continue;
        }

        const edgeId = `${normalized}::${rel.relationType}::${targetId}`;

        if (!existingNodeIds.has(targetId)) {
          if (nextNodes.length >= state.maxNodesLimit) break;

          const targetWord = await db.words.get(targetId);
          const targetSenses = await db.senses.where('wordId').equals(targetId).limit(1).toArray();

          nextNodes.push({
            id: targetId,
            word: targetWord?.word ?? targetId,
            depth: sourceNode.depth + 1,
            parentId: normalized,
            position: {
              x: sourceNode.position.x + 260,
              y: sourceNode.position.y + addedCount * 85,
            },
            expanded: false,
            cefrLevel: targetWord?.cefrLevel,
            primaryPos: targetSenses[0]?.partOfSpeech,
          });
          existingNodeIds.add(targetId);
          addedCount++;
        }

        if (!existingEdgeIds.has(edgeId)) {
          nextEdges.push({
            id: edgeId,
            source: normalized,
            target: targetId,
            category: rel.category,
            relationType: rel.relationType,
            sourceRef: rel.source,
          });
          existingEdgeIds.add(edgeId);
        }
      }

      const markedNodes = nextNodes.map((n) =>
        n.id === normalized ? { ...n, expanded: true } : n,
      );
      const laidOutNodes = await computeAutoLayout(
        markedNodes,
        nextEdges,
        state.layoutDirection,
      );

      set({
        nodes: laidOutNodes,
        edges: nextEdges,
        collapsedNodeIds: state.collapsedNodeIds.filter((id) => id !== normalized),
        loading: false,
        statusMessage:
          addedCount > 0
            ? `ขยายคำว่า "${sourceNode.word}" เพิ่ม ${addedCount} คำ (ป้องกันซ้ำและวงวนแล้ว)`
            : `ไม่มีคำศัพท์ใหม่เพิ่มเติมจาก "${sourceNode.word}" ในขอบเขตปัจจุบัน`,
      });
      await get().persistLayout();
      await markDataMutated();
    } catch (err) {
      set({
        loading: false,
        errorMessage: err instanceof Error ? err.message : 'ไม่สามารถขยายคำศัพท์ได้',
      });
    }
  },

  toggleCollapseNode: async (wordId) => {
    const state = get();
    const isCollapsed = state.collapsedNodeIds.includes(wordId);
    const next = isCollapsed
      ? state.collapsedNodeIds.filter((id) => id !== wordId)
      : [...state.collapsedNodeIds, wordId];
    set({ collapsedNodeIds: next });
    await get().persistLayout();
  },

  toggleCategoryFilter: async (category) => {
    const state = get();
    const exists = state.hiddenCategories.includes(category);
    const next = exists
      ? state.hiddenCategories.filter((c) => c !== category)
      : [...state.hiddenCategories, category];
    set({ hiddenCategories: next });
    await get().persistLayout();
  },

  toggleRelationTypeFilter: async (relationType) => {
    const state = get();
    const exists = state.hiddenRelationTypes.includes(relationType);
    const next = exists
      ? state.hiddenRelationTypes.filter((t) => t !== relationType)
      : [...state.hiddenRelationTypes, relationType];
    set({ hiddenRelationTypes: next });
    await get().persistLayout();
  },

  toggleFocusMode: async (wordId) => {
    const state = get();
    const target = wordId === undefined ? state.selectedWordId : wordId;
    const nextFocus = state.focusWordId && state.focusWordId === target ? null : target;
    set({ focusWordId: nextFocus });
    await get().persistLayout();
  },

  setMaxNodesLimit: async (limit) => {
    const clamped = Math.max(10, Math.min(200, limit));
    set({ maxNodesLimit: clamped });
    const settings = await ensureUserSettings();
    await db.userSettings.put({
      ...settings,
      maxTotalNodes: clamped,
      updatedAt: new Date().toISOString(),
    });
    await get().persistLayout();
  },

  updateNodePosition: async (wordId, position) => {
    set((state) => ({
      nodes: state.nodes.map((n) => (n.id === wordId ? { ...n, position } : n)),
    }));
    await get().persistLayout();
  },

  setViewport: async (viewport) => {
    set({ viewport });
    await get().persistLayout();
  },

  runAutoLayout: async (direction) => {
    const state = get();
    const dir = direction ?? state.layoutDirection;
    const laidOut = await computeAutoLayout(state.nodes, state.edges, dir);
    set({ nodes: laidOut, layoutDirection: dir });
    const settings = await ensureUserSettings();
    await db.userSettings.put({
      ...settings,
      defaultLayoutDirection: dir,
      updatedAt: new Date().toISOString(),
    });
    await get().persistLayout();
  },

  resetGraphToWord: async (wordId) => {
    await get().searchAndAddWord(wordId, true);
  },
}));
