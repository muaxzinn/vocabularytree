import { memo } from 'react';
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import type { CEFRLevel } from '../../types/vocabulary';

export interface WordNodeData extends Record<string, unknown> {
  wordId: string;
  label: string;
  depth: number;
  cefrLevel?: CEFRLevel;
  primaryPos?: string;
  expanded: boolean;
  hasChildren: boolean;
  isCollapsed: boolean;
  isSelected: boolean;
  isDimmed: boolean;
  isRoot: boolean;
  onExpand: (wordId: string) => void;
  onToggleCollapse: (wordId: string) => void;
}

export type WordFlowNode = Node<WordNodeData, 'wordNode'>;

const CEFR_BADGE: Record<string, string> = {
  A1: 'bg-emerald-100 text-emerald-800',
  A2: 'bg-teal-100 text-teal-800',
  B1: 'bg-sky-100 text-sky-800',
  B2: 'bg-indigo-100 text-indigo-800',
  C1: 'bg-violet-100 text-violet-800',
  C2: 'bg-rose-100 text-rose-800',
  Unknown: 'bg-slate-100 text-slate-600',
};

function WordNodeComponent({ data }: NodeProps<WordFlowNode>) {
  const cefrClass = CEFR_BADGE[data.cefrLevel ?? 'Unknown'] ?? CEFR_BADGE.Unknown;

  return (
    <div
      className={[
        'group min-w-[168px] max-w-[210px] rounded-xl border px-3 py-2.5 shadow-sm transition-all',
        data.isRoot
          ? 'border-indigo-600 bg-slate-900 text-white shadow-md'
          : data.isSelected
            ? 'border-indigo-500 bg-indigo-50/90 text-slate-900 ring-2 ring-indigo-500/30'
            : 'border-slate-200 bg-white text-slate-900 hover:border-indigo-300 hover:shadow',
        data.isDimmed ? 'opacity-25' : 'opacity-100',
      ].join(' ')}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-0 !bg-indigo-400"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold tracking-tight">
            {data.label}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {data.primaryPos && (
              <span
                className={
                  data.isRoot
                    ? 'rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-medium text-slate-200'
                    : 'rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600'
                }
              >
                {data.primaryPos}
              </span>
            )}
            {data.cefrLevel && data.cefrLevel !== 'Unknown' && (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${cefrClass}`}
              >
                {data.cefrLevel}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {data.hasChildren && (
            <button
              type="button"
              title={data.isCollapsed ? 'ขยายกิ่งย่อย' : 'ยุบกิ่งย่อย'}
              onClick={(e) => {
                e.stopPropagation();
                data.onToggleCollapse(data.wordId);
              }}
              className={[
                'flex h-7 w-7 items-center justify-center rounded-lg transition',
                data.isRoot
                  ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
              ].join(' ')}
            >
              {data.isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            title="Expand related words"
            onClick={(e) => {
              e.stopPropagation();
              data.onExpand(data.wordId);
            }}
            className={[
              'flex h-7 w-7 items-center justify-center rounded-lg transition',
              data.isRoot
                ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white',
            ].join(' ')}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-0 !bg-indigo-400"
      />
    </div>
  );
}

export const WordNode = memo(WordNodeComponent);
