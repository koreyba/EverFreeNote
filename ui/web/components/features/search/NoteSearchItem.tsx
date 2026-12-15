import { type KeyboardEvent, type MouseEvent, useRef, useState } from 'react'
import { CaretDown as ChevronDown, CaretUp as ChevronUp, ArrowUpRight } from "@phosphor-icons/react"
import InteractiveTag from '@/components/InteractiveTag'
import { Checkbox } from '@/components/ui/checkbox'
import { ChunkSnippet } from './ChunkSnippet'
import { SearchScore } from "@/components/features/search/SearchScore"
import { cn } from '@ui/web/lib/utils'
import { useLongPress } from '@ui/web/hooks/useLongPress'
import { getRagChunkBodyLength } from '@core/rag/chunkTemplate'
import type { RagNoteGroup } from '@core/types/ragSearch'
import { useNoteDragSource } from '@ui/web/providers/NoteDragProvider'

interface NoteSearchItemProps {
  group: RagNoteGroup
  onOpenInContext: (noteId: string, charOffset: number, chunkLength: number) => void
  highlightQuery?: string
  onTagClick?: (tag: string) => void
  selectionMode?: boolean
  isSelected?: boolean
  onToggleSelect?: (noteId: string) => void
}

export function NoteSearchItem({
  group,
  onOpenInContext,
  highlightQuery = '',
  onTagClick,
  selectionMode = false,
  isSelected = false,
  onToggleSelect,
}: NoteSearchItemProps) {
  const drag = useNoteDragSource()
  const [expanded, setExpanded] = useState(false)
  const containerRef = useRef<HTMLElement>(null)

  const topChunk = group.chunks[0]
  const extraChunks = group.chunks.slice(1)
  const totalHidden = (extraChunks.length || 0) + (group.hiddenCount || 0)
  const hasMore = extraChunks.length > 0 || group.hiddenCount > 0
  const topChunkText = topChunk?.bodyContent ?? topChunk?.content ?? ''
  const topChunkLength = Math.max(1, getRagChunkBodyLength(topChunkText))

  const hasActiveSelection = () => {
    if (typeof window === 'undefined') return false
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return false
    if (selection.toString().trim().length === 0) return false
    const container = containerRef.current
    if (!container) return false
    const anchorNode = selection.anchorNode
    const focusNode = selection.focusNode
    return Boolean(
      (anchorNode && container.contains(anchorNode)) ||
        (focusNode && container.contains(focusNode))
    )
  }

  const openChunkInContext = (charOffset: number, chunkLength: number) => {
    onOpenInContext(group.noteId, charOffset, chunkLength)
  }

  const { longPressHandlers, consumeLongPress } = useLongPress(
    () => onToggleSelect?.(group.noteId),
    {
      enabled: !selectionMode && !!onToggleSelect,
    }
  )

  const handleCardClick = (event: MouseEvent<HTMLElement>) => {
    if (consumeLongPress()) return
    if (!selectionMode) return
    event.preventDefault()
    onToggleSelect?.(group.noteId)
  }

  const handleChunkActivate = (
    event: MouseEvent<HTMLElement>,
    charOffset: number,
    chunkLength: number
  ) => {
    if (consumeLongPress()) return
    if (selectionMode) {
      event.stopPropagation()
      onToggleSelect?.(group.noteId)
      return
    }
    if (hasActiveSelection()) return
    openChunkInContext(charOffset, chunkLength)
  }

  const handleChunkKeyDown = (e: KeyboardEvent<HTMLElement>, charOffset: number, chunkLength: number) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (selectionMode) {
      onToggleSelect?.(group.noteId)
      return
    }
    if (hasActiveSelection()) return
    openChunkInContext(charOffset, chunkLength)
  }

  return (
    <article
      ref={containerRef}
      draggable={drag.enabled && !selectionMode}
      onDragStart={event => { if (selectionMode) event.preventDefault(); else drag.start(event, { noteId: group.noteId }) }}
      className="search-result group relative overflow-hidden rounded-xl border border-input bg-card transition-colors hover:border-primary/45"
      {...longPressHandlers}
    >
      {selectionMode && (
        <button
          type="button"
          aria-label={`Toggle selection for note ${group.noteTitle || 'Untitled'}`}
          aria-pressed={isSelected}
          className="absolute inset-0 z-[1] cursor-pointer rounded-[inherit] border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          onClick={handleCardClick}
        />
      )}
      {onToggleSelect && (
        <Checkbox
          aria-label={`Select note ${group.noteTitle || 'Untitled'}`}
          checked={isSelected}
          onCheckedChange={() => onToggleSelect(group.noteId)}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "absolute left-3 top-3.5 z-10 bg-background/90 transition-opacity",
            selectionMode
              ? "opacity-100"
              : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
          )}
        />
      )}
      <div className={cn("px-3 pt-3 pb-2.5", selectionMode && "pointer-events-none relative z-[2]")}>
        {/* Title + score */}
        <div className="flex items-start gap-2 justify-between">
          <h3
            className={cn(
              'text-sm font-semibold leading-snug text-foreground flex-1 line-clamp-2',
              onToggleSelect && (selectionMode ? 'pl-6' : 'group-hover:pl-6 group-focus-within:pl-6')
            )}
          >
            {group.noteTitle || 'Untitled'}
          </h3>
          <SearchScore value={group.topScore} />
        </div>

        {/* Tags */}
        {group.noteTags.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {group.noteTags.map((tag) => (
              <InteractiveTag
                key={tag}
                tag={tag}
                onClick={selectionMode ? (() => {}) : (onTagClick || (() => {}))}
                showIcon={false}
                className="rounded px-1.5 py-0.5 text-[11px] font-medium"
              />
            ))}
          </div>
        )}

        {/* Top chunk */}
        {topChunk && (
          <div
            role="button"
            tabIndex={selectionMode ? -1 : 0}
            aria-label={`Open top fragment from "${group.noteTitle || 'Untitled'}" in context`}
            className="group relative mt-2 cursor-pointer rounded-md transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            onClick={(e) => handleChunkActivate(e, topChunk.charOffset, topChunkLength)}
            onKeyDown={(e) => handleChunkKeyDown(e, topChunk.charOffset, topChunkLength)}
          >
            <ArrowUpRight className="absolute bottom-2 right-2 h-3 w-3 text-primary opacity-0 group-hover:opacity-60 transition-opacity" />
            <ChunkSnippet
              content={topChunkText}
              className="text-[13px] leading-relaxed text-muted-foreground"
              highlightQuery={highlightQuery}
            />
          </div>
        )}

        {/* More fragments toggle */}
        {hasMore && (
          <div className="mt-2 flex justify-end">
            <button
              className="flex items-center gap-1 text-xs font-medium text-secondary-foreground hover:underline"
              disabled={selectionMode}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded
                ? 'Hide fragments'
                : `${totalHidden} more fragment${totalHidden !== 1 ? 's' : ''}`}
              {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>
        )}
      </div>

      {/* Expanded fragments — visually separated section */}
      {expanded && (extraChunks.length > 0 || group.hiddenCount > 0) && (
        <div className={cn(
          "border-t border-border/40 bg-muted/10 px-3 py-2 space-y-1.5",
          selectionMode && "pointer-events-none relative z-[2]"
        )}>
          {extraChunks.map((chunk, index) => (
            <div
              key={chunk.chunkIndex}
              role="button"
              tabIndex={selectionMode ? -1 : 0}
              aria-label={`Open fragment ${index + 2} from "${group.noteTitle || 'Untitled'}" in context`}
              className="group relative rounded-md bg-background/60 px-2.5 py-2 cursor-pointer border border-border/40 transition-all hover:bg-background hover:border-primary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              onClick={(e) => handleChunkActivate(e, chunk.charOffset, Math.max(1, getRagChunkBodyLength(chunk.bodyContent ?? chunk.content ?? '')))}
              onKeyDown={(e) => handleChunkKeyDown(e, chunk.charOffset, Math.max(1, getRagChunkBodyLength(chunk.bodyContent ?? chunk.content ?? '')))}
            >
              <ArrowUpRight className="absolute bottom-2 right-2 h-3 w-3 text-primary opacity-0 group-hover:opacity-60 transition-opacity" />
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">Fragment {index + 2}</span>
                <SearchScore value={chunk.similarity} />
              </div>
              <ChunkSnippet
                content={chunk.bodyContent ?? chunk.content ?? ''}
                className="text-[13px] leading-relaxed text-muted-foreground"
                highlightQuery={highlightQuery}
              />
            </div>
          ))}
          {group.hiddenCount > 0 && (
            <p className="pt-0.5 text-[11px] text-muted-foreground">
              +{group.hiddenCount} similar fragments hidden
            </p>
          )}
        </div>
      )}
    </article>
  )
}
