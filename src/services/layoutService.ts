import ELK from 'elkjs/lib/elk.bundled.js';
import type { StoredGraphEdge, StoredGraphNode } from '../types/vocabulary';

const elk = new ELK();

export async function computeAutoLayout(
  nodes: StoredGraphNode[],
  edges: StoredGraphEdge[],
  direction: 'RIGHT' | 'DOWN' = 'RIGHT',
): Promise<StoredGraphNode[]> {
  if (nodes.length === 0) return [];
  if (nodes.length === 1) {
    return [{ ...nodes[0], position: { x: 0, y: 0 } }];
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  const validEdges = edges.filter(
    (e) => nodeIds.has(e.source) && nodeIds.has(e.target) && e.source !== e.target,
  );

  try {
    const graph = {
      id: 'root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': direction,
        'elk.spacing.nodeNode': '48',
        'elk.layered.spacing.nodeNodeBetweenLayers': '110',
        'elk.edgeRouting': 'SPLINES',
      },
      children: nodes.map((n) => ({
        id: n.id,
        width: 190,
        height: 72,
      })),
      edges: validEdges.map((e) => ({
        id: e.id,
        sources: [e.source],
        targets: [e.target],
      })),
    };

    const laidOut = await elk.layout(graph);
    const posMap = new Map<string, { x: number; y: number }>();
    for (const child of laidOut.children ?? []) {
      posMap.set(child.id, {
        x: Math.round(child.x ?? 0),
        y: Math.round(child.y ?? 0),
      });
    }

    return nodes.map((n) => ({
      ...n,
      position: posMap.get(n.id) ?? n.position,
    }));
  } catch {
    // Deterministic fallback grid/tree layout if ELK throws in constrained environments
    const byDepth = new Map<number, StoredGraphNode[]>();
    for (const n of nodes) {
      const list = byDepth.get(n.depth) ?? [];
      list.push(n);
      byDepth.set(n.depth, list);
    }

    return nodes.map((n) => {
      const siblings = byDepth.get(n.depth) ?? [n];
      const idx = siblings.findIndex((s) => s.id === n.id);
      const x = direction === 'RIGHT' ? n.depth * 260 : idx * 230;
      const y = direction === 'RIGHT' ? idx * 105 : n.depth * 130;
      return { ...n, position: { x, y } };
    });
  }
}
