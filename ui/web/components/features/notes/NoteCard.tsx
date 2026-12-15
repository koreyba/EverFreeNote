"use client"

import { memo } from "react"
import type { MouseEvent } from "react"
import InteractiveTag from "@ui/web/components/InteractiveTag"
import { Checkbox } from "@ui/web/components/ui/checkbox"
import DOMPurify from "isomorphic-dompurify"
import { notePreview } from "@core/services/notePreview"
import type { Note, SearchResult } from "@core/types/domain"
import { SearchScore } from "@/components/features/search/SearchScore"
import { cn } from "@ui/web/lib/utils"
import { useLongPress } from "@ui/web/hooks/useLongPress"
import { selectableSurfaceStateClasses } from "@ui/web/lib/selectableSurfaceStyles"
import { useNoteDragSource } from "@ui/web/providers/NoteDragProvider"

type NoteRecord = Note & {
  content?: string | null
  headline?: string | null
  rank?: number | null
}

type NoteCardProps = {
  note: NoteRecord | SearchResult
  variant: "compact" | "search"
  layout?: "list" | "grid"
  isSelected?: boolean
  selectionMode?: boolean
  onClick: () => void
  onToggleSelect?: () => void
  onTagClick?: (tag: string) => void
  highlightQuery?: string
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildHighlightPattern(query: string): RegExp | null {
  const terms = query.trim().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return null
  const unique = Array.from(new Set(terms)).sort((a, b) => b.length - a.length).map(escapeRegExp)
  // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
  return new RegExp(`(${unique.join('|')})`, 'gi')
}

type CardInternalProps = NoteCardProps & {
  checkboxChecked: boolean
  handleCardClick: (event: MouseEvent<HTMLElement>) => void
  longPressHandlers: Record<string, unknown>
  formatDate: (date: string) => string
}

function CompactNoteCard({
  note,
  layout,
  isSelected,
  selectionMode,
  onToggleSelect,
  onTagClick,
  checkboxChecked,
  handleCardClick,
  longPressHandlers,
  formatDate,
}: CardInternalProps) {
  const tagLimit = layout === "grid" ? 2 : 3
  const edited = new Date(note.updated_at)
  const drag = useNoteDragSource()
  return (
    <div
      data-testid="note-card"
      data-layout={layout ?? "list"}
      data-selected={!!isSelected}
      data-checking={!!selectionMode}
      draggable={drag.enabled && !selectionMode}
      onDragStart={event => { if (selectionMode) event.preventDefault(); else drag.start(event, { noteId: note.id }) }}
      onClick={handleCardClick}
      role="none"
      className={cn(
        "note-card group rounded-xl cursor-pointer transition-all duration-200 border h-full select-none hover:shadow-sm active:scale-[0.98]",
        layout === "grid" ? "overflow-hidden p-3" : "p-3.5",
        isSelected ? selectableSurfaceStateClasses.active : selectableSurfaceStateClasses.idleCard
      )}
      {...longPressHandlers}
    >
      <div className="flex items-start gap-3 h-full">
        {onToggleSelect && (
          <Checkbox
            checked={checkboxChecked}
            onCheckedChange={() => onToggleSelect?.()}
            onClick={(e) => e.stopPropagation()}
            tabIndex={selectionMode ? 0 : -1}
            aria-hidden={!selectionMode}
            aria-label={note.title ? `Select note "${note.title}"` : "Select note"}
            className={cn(
              "mt-1 shrink-0 transition-opacity",
              selectionMode
                ? "opacity-100"
                : "hidden opacity-0 pointer-events-none md:inline-flex md:group-hover:opacity-100 md:group-hover:pointer-events-auto"
            )}
          />
        )}
        <div className="flex-1 min-w-0 flex flex-col h-full">
          <h2 className="min-w-0">
            <button
              type="button"
              title={note.title}
              tabIndex={selectionMode ? -1 : 0}
              onClick={(e) => {
                e.stopPropagation();
                handleCardClick(e);
              }}
              className={cn("font-semibold text-sm leading-snug text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring rounded px-1 -mx-1 text-left w-full cursor-pointer", layout === "grid" ? "line-clamp-2" : "truncate")}
            >
              {note.title || "Untitled"}
            </button>
          </h2>
          <p className={cn("text-[13px] text-muted-foreground dark:text-zinc-400 leading-normal mt-1.5", layout === "grid" ? "line-clamp-3" : "line-clamp-2")}>
            {note.description ? notePreview(note.description) : ""}
          </p>
          <div className="list-meta">
            <time dateTime={note.updated_at} title={formatDate(note.updated_at)}>
              {edited.toLocaleDateString(undefined, {
                day: "numeric", month: "short", year: edited.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
              })}
            </time>
            {Boolean(note.tags?.length) && (
              <div className="list-tags">
                {note.tags?.slice(0, tagLimit).map(tag => (
                  <button
                    key={tag}
                    className="list-tag"
                    data-cy="interactive-tag"
                    title={tag}
                    type="button"
                    disabled={!onTagClick}
                    onClick={event => {
                      event.stopPropagation()
                      onTagClick?.(tag)
                    }}
                  >
                    {tag}
                  </button>
                ))}
                {note.tags && note.tags.length > tagLimit && (
                  <span title={note.tags.slice(tagLimit).join(", ")} aria-label={`${note.tags.length - tagLimit} more tags`}>
                    +{note.tags.length - tagLimit}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function SearchNoteCard({
  note,
  selectionMode,
  onToggleSelect,
  onTagClick,
  highlightQuery = '',
  checkboxChecked,
  handleCardClick,
  longPressHandlers,
  formatDate,
}: CardInternalProps) {
  const drag = useNoteDragSource()
  const searchNote = note as SearchResult
  const rank = searchNote.rank ?? 0

  const plainHeadline = searchNote.headline
    ? DOMPurify.sanitize(searchNote.headline, { ALLOWED_TAGS: [] })
    : null
  let truncated: string | null = null
  if (plainHeadline) {
    truncated = plainHeadline.length > 200 ? `${plainHeadline.slice(0, 200).trimEnd()}…` : plainHeadline
  }

  const pattern = highlightQuery ? buildHighlightPattern(highlightQuery) : null
  const parts = truncated ? (pattern ? truncated.split(pattern) : [truncated]) : null

  return (
    <article
      data-testid="note-card"
      draggable={drag.enabled && !selectionMode}
      onDragStart={event => { if (selectionMode) event.preventDefault(); else drag.start(event, { noteId: note.id }) }}
      onClick={handleCardClick}
      role="none"
      {...longPressHandlers}
      className="search-result cursor-pointer group relative overflow-hidden rounded-xl border border-input bg-card transition-colors hover:border-primary/45"
    >
      {onToggleSelect && (
        <Checkbox
          checked={checkboxChecked}
          onCheckedChange={() => onToggleSelect?.()}
          onClick={(e) => e.stopPropagation()}
          tabIndex={selectionMode ? 0 : -1}
          aria-hidden={!selectionMode}
          aria-label={note.title ? `Select note "${note.title}"` : "Select note"}
          className={cn(
            "absolute left-3 top-3.5 z-10 bg-background/90 transition-opacity",
            selectionMode
              ? "opacity-100"
              : "hidden opacity-0 pointer-events-none md:inline-flex md:group-hover:opacity-100 md:group-hover:pointer-events-auto"
          )}
        />
      )}
      <div className="p-3.5">
        <div className="flex items-start gap-2 justify-between">
          <h2 className="flex-1 min-w-0">
            <button
              type="button"
              tabIndex={selectionMode ? -1 : 0}
              onClick={(e) => {
                e.stopPropagation();
                handleCardClick(e);
              }}
              className={cn(
                "text-[14px] font-semibold leading-snug text-foreground flex-1 line-clamp-2 outline-none focus-visible:ring-1 focus-visible:ring-ring rounded px-1 -mx-1 text-left w-full cursor-pointer",
                onToggleSelect && (selectionMode ? "pl-6" : "md:pl-6")
              )}
            >
              {note.title || 'Untitled'}
            </button>
          </h2>
          {searchNote.rank !== undefined && searchNote.rank !== null && (
            <SearchScore value={rank} />
          )}
        </div>

        {note.tags && note.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {note.tags.slice(0, 5).map((tag) => (
              <InteractiveTag
                key={tag}
                tag={tag}
                onClick={onTagClick}
                showIcon={false}
                className="rounded px-1.5 py-0.5 text-[11px] font-medium"
              />
            ))}
            {note.tags.length > 5 && (
              <span className="text-[10px] text-muted-foreground/60 self-center">+{note.tags.length - 5}</span>
            )}
          </div>
        )}

        {parts && (
          <div className="mt-2">
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              {parts.map((part, i) => {
                if (pattern && i % 2 === 1) {
                  return <mark key={`part-match-${i}-${part}`} className="rounded-sm bg-amber-100! text-amber-950! dark:bg-amber-950/40! dark:text-amber-200! px-0.5 font-medium">{part}</mark>
                }
                return <span key={`part-text-${i}-${part}`}>{part}</span>
              })}
            </p>
          </div>
        )}

        <p className="mt-2 text-[11px] text-muted-foreground">{formatDate(note.updated_at)}</p>
      </div>
    </article>
  )
}

export const NoteCard = memo(function NoteCard(props: NoteCardProps) {
  const {
    variant,
    isSelected,
    selectionMode,
    onClick,
    onToggleSelect,
  } = props

  const checkboxChecked = Boolean(selectionMode && isSelected)

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("ru-RU", {
      year: "numeric",
      month: variant === "search" ? "short" : "numeric",
      day: "numeric",
    })
  }

  const hasTextSelectionInside = (target: HTMLElement) => {
    if (typeof window === "undefined") return false
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return false
    const anchorNode = selection.anchorNode
    const focusNode = selection.focusNode
    return Boolean(
      (anchorNode && target.contains(anchorNode)) ||
      (focusNode && target.contains(focusNode))
    )
  }

  const { longPressHandlers, consumeLongPress } = useLongPress(
    () => onToggleSelect?.(),
    {
      enabled: !selectionMode && !!onToggleSelect,
    }
  )

  const handleCardClick = (event: MouseEvent<HTMLElement>) => {
    if (consumeLongPress()) return
    if (hasTextSelectionInside(event.currentTarget)) return
    onClick()
  }

  const cardProps: CardInternalProps = {
    ...props,
    checkboxChecked,
    handleCardClick,
    longPressHandlers: longPressHandlers as Record<string, unknown>,
    formatDate,
  }

  if (variant === "compact") {
    return <CompactNoteCard {...cardProps} />
  }

  return <SearchNoteCard {...cardProps} />
})

