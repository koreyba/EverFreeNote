"use client"
/* eslint no-unused-vars: "off", "@typescript-eslint/no-unused-vars": "error" -- Use the TypeScript-aware rule for callback declarations. */

import { memo, useCallback, useEffect, useMemo, useState } from "react"
import type { CSSProperties } from "react"
import type { ReactNode } from "react"
import { CircleNotch as Loader2, Lightning as Zap } from "@phosphor-icons/react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { NoteListSkeleton } from "@/components/NoteListSkeleton"
import { NoteCard } from "./NoteCard"
import { SwipeableNoteRow } from "./SwipeableNoteRow"
import { useIsMobile } from "@ui/web/hooks/use-mobile"
import type { Note, SearchResult } from "@core/types/domain"
import AutoSizer from "react-virtualized-auto-sizer"
import * as ReactWindow from "react-window"

export type NoteListLayout = "list" | "grid"

// react-window v2 uses different API (rowCount, rowHeight, rowComponent, rowProps)
// and exports useDynamicRowHeight hook. TypeScript may cache old v1 types.
// Cast to any to use v2 API correctly.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const VirtualList = ReactWindow.List as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const useDynamicRowHeight = (ReactWindow as any).useDynamicRowHeight as (options: { defaultRowHeight: number; key?: string }) => unknown

// Row component props type for react-window v2
type RowComponentProps<T> = {
  index: number
  style: CSSProperties
  ariaAttributes: {
    "aria-posinset": number
    "aria-setsize": number
    role: "listitem"
  }
} & T

// Define NoteRecord locally to match what's used in page.tsx
// Ideally this should be in a shared types file
type NoteRecord = Note & {
  content?: string | null
  headline?: string | null
  rank?: number | null
}

interface NoteListProps {
  notes: NoteRecord[]
  isLoading: boolean
  layout?: NoteListLayout
  selectedNoteId?: string
  selectionMode?: boolean
  selectedIds?: Set<string>
  onToggleSelect?: (note: NoteRecord) => void
  canSelectNote?: (note: NoteRecord) => boolean
  onSelectNote: (note: NoteRecord) => void
  onDeleteNote?: (note: NoteRecord) => void
  onTagClick?: (tag: string) => void
  onLoadMore: () => void
  hasMore: boolean
  isFetchingNextPage: boolean
  emptyState?: ReactNode

  // FTS Search Props
  ftsQuery?: string
  ftsLoading?: boolean
  showFTSResults?: boolean
  ftsData?: {
    total?: number
    executionTime?: number
    results: SearchResult[]
  }
  ftsHasMore?: boolean
  ftsLoadingMore?: boolean
  onLoadMoreFts?: () => void
  onSearchResultClick?: (note: SearchResult) => void
  ftsHeader?: ReactNode

  // Optional fixed dimensions for testing or specific layouts
  height?: number
  width?: number
}

interface ItemData {
  items: NoteRecord[]
  layout: NoteListLayout
  selectedNoteId?: string
  selectionMode: boolean
  selectedIds: Set<string>
  onToggleSelect?: (note: NoteRecord) => void
  canSelectNote?: (note: NoteRecord) => boolean
  onSelectNote: (note: NoteRecord) => void
  onDeleteNote?: (note: NoteRecord) => void
  isMobile: boolean
  openSwipeId: string | null
  setOpenSwipeId: (id: string | null) => void
  onTagClick?: (tag: string) => void
  hasMore: boolean
  isLoadingMore: boolean
  onLoadMore: () => void
}

interface SearchItemData {
  items: SearchResult[]
  selectionMode: boolean
  selectedIds: Set<string>
  onToggleSelect?: (note: NoteRecord) => void
  onSearchResultClick: (note: SearchResult) => void
  onDeleteNote?: (note: NoteRecord) => void
  isMobile: boolean
  openSwipeId: string | null
  setOpenSwipeId: (id: string | null) => void
  onTagClick?: (tag: string) => void
  hasMore: boolean
  isLoadingMore: boolean
  onLoadMore: () => void
  ftsQuery: string
}

// Row component for react-window (regular notes list)
const NoteRow = memo(({ index, style, ariaAttributes, ...props }: RowComponentProps<ItemData>) => {
  const {
    items,
    layout,
    selectedNoteId,
    selectionMode,
    selectedIds,
    onToggleSelect,
    canSelectNote,
    onSelectNote,
    onDeleteNote,
    isMobile,
    openSwipeId,
    setOpenSwipeId,
    onTagClick,
    hasMore,
    isLoadingMore,
    onLoadMore,
  } = props as unknown as ItemData

  const columns = layout === "grid" ? 2 : 1
  const firstIndex = index * columns

  // Render Load More / Loading indicator at the end
  if (firstIndex >= items.length) {
    return (
      <div style={style} className="px-2 py-2 flex justify-center items-center" {...ariaAttributes}>
        {isLoadingMore ? (
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
        ) : hasMore ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onLoadMore}
            className="text-xs text-muted-foreground w-full"
          >
            Load more...
          </Button>
        ) : null}
      </div>
    )
  }

  const renderNote = (note: NoteRecord) => {
    const toggle = onToggleSelect && (canSelectNote?.(note) ?? true)
      ? () => onToggleSelect(note)
      : undefined
    const selecting = selectionMode && !!toggle
    return (
      <SwipeableNoteRow
        title={note.title}
        enabled={isMobile && !selectionMode && !!onDeleteNote}
        open={openSwipeId === note.id}
        onOpenChange={(open) => setOpenSwipeId(open ? note.id : null)}
        onDelete={() => onDeleteNote?.(note)}
      >
        <NoteCard
          note={note}
          variant="compact"
          layout={layout}
          isSelected={selecting ? selectedIds.has(note.id) : selectedNoteId === note.id}
          selectionMode={selecting}
          onToggleSelect={toggle}
          onClick={selecting ? toggle : () => onSelectNote(note)}
          onTagClick={onTagClick}
        />
      </SwipeableNoteRow>
    )
  }

  if (layout === "grid") {
    return (
      <div style={style} className="note-grid-row grid min-h-[184px] grid-cols-2 gap-2" role="presentation">
        {items.slice(firstIndex, firstIndex + columns).map((note, offset) => (
          <div key={note.id} className="min-w-0" role="listitem" aria-posinset={firstIndex + offset + 1} aria-setsize={items.length}>
            {renderNote(note)}
          </div>
        ))}
      </div>
    )
  }

  const note = items[firstIndex]
  if (!note) return null
  return (
    <div style={style} className="px-2 py-1" {...ariaAttributes}>
      {renderNote(note)}
    </div>
  )
})
NoteRow.displayName = 'NoteRow'

// Row component for react-window (search results)
const SearchRow = memo(({ index, style, ariaAttributes, ...props }: RowComponentProps<SearchItemData>) => {
  const {
    items,
    selectionMode,
    selectedIds,
    onToggleSelect,
    onSearchResultClick,
    onDeleteNote,
    isMobile,
    openSwipeId,
    setOpenSwipeId,
    onTagClick,
    hasMore,
    isLoadingMore,
    onLoadMore,
    ftsQuery,
  } = props as unknown as SearchItemData

  // Render Load More / Loading indicator at the end
  if (index === items.length) {
    return (
      <div style={style} className="px-3 py-2 flex justify-center items-center" {...ariaAttributes}>
        {isLoadingMore ? (
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
        ) : hasMore ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onLoadMore}
            className="text-xs text-muted-foreground w-full"
          >
            Load more...
          </Button>
        ) : null}
      </div>
    )
  }

  const note = items[index]
  if (!note) return null

  return (
    <div style={style} className="px-3 py-1" {...ariaAttributes}>
      <SwipeableNoteRow
        title={note.title}
        enabled={isMobile && !selectionMode && !!onDeleteNote}
        open={openSwipeId === note.id}
        onOpenChange={(open) => setOpenSwipeId(open ? note.id : null)}
        onDelete={() => onDeleteNote?.(note)}
      >
        <NoteCard
          note={note}
          variant="search"
          selectionMode={selectionMode}
          isSelected={selectionMode ? selectedIds.has(note.id) : false}
          onToggleSelect={() => onToggleSelect?.(note as unknown as NoteRecord)}
          onClick={() =>
            selectionMode
              ? onToggleSelect?.(note as unknown as NoteRecord)
              : onSearchResultClick(note)
          }
          onTagClick={onTagClick}
          highlightQuery={ftsQuery}
        />
      </SwipeableNoteRow>
    </div>
  )
})
SearchRow.displayName = 'SearchRow'

// Helper component to handle fixed size or AutoSizer
const Sizer = ({ 
  height, 
  width, 
  children 
}: { 
  height?: number
  width?: number
  children: (size: { height: number, width: number }) => React.ReactNode 
}) => {
  if (height !== undefined && width !== undefined) {
    return <div style={{ height, width }}>{children({ height, width })}</div>
  }
  return (
    <AutoSizer defaultHeight={500} defaultWidth={300} style={{ height: '100%', width: '100%' }}>
      {children}
    </AutoSizer>
  )
}

export const NoteList = memo(function NoteList({
  notes,
  isLoading,
  layout = "list",
  selectedNoteId,
  selectionMode = false,
  selectedIds = new Set(),
  onToggleSelect,
  canSelectNote,
  onSelectNote,
  onDeleteNote,
  onTagClick,
  onLoadMore,
  hasMore,
  isFetchingNextPage,
  emptyState,
  ftsQuery = "",
  ftsLoading = false,
  showFTSResults = false,
  ftsData,
  ftsHasMore = false,
  ftsLoadingMore = false,
  onLoadMoreFts,
  onSearchResultClick = () => { },
  ftsHeader,
  height: fixedHeight,
  width: fixedWidth,
}: NoteListProps) {
  const isMobile = useIsMobile()
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null)
  useEffect(() => {
    if (isMobile && !selectionMode) return
    setOpenSwipeId(null)
  }, [isMobile, selectionMode])
  useEffect(() => {
    setOpenSwipeId(null)
  }, [layout])
  const isInitialFtsLoading = ftsQuery.length >= 3 && ftsLoading && !ftsData
  const isSearch = showFTSResults && !!ftsData
  const searchResultCount = ftsData?.results.length ?? 0
  const handleNoteRowsRendered = useCallback(({ stopIndex }: { stopIndex: number }) => {
    const lastNoteIndex = layout === "grid" ? stopIndex * 2 + 1 : stopIndex
    if (hasMore && !isFetchingNextPage && lastNoteIndex >= notes.length - 5) onLoadMore()
  }, [hasMore, isFetchingNextPage, layout, notes.length, onLoadMore])
  const handleSearchRowsRendered = useCallback(({ stopIndex }: { stopIndex: number }) => {
    if (ftsHasMore && !ftsLoadingMore && stopIndex >= searchResultCount - 3) onLoadMoreFts?.()
  }, [ftsHasMore, ftsLoadingMore, onLoadMoreFts, searchResultCount])

  // Dynamic row height for virtualized lists - measures actual content height
  const dynamicRowHeight = useDynamicRowHeight({ defaultRowHeight: layout === "grid" ? 184 : 102, key: layout })
  const dynamicSearchRowHeight = useDynamicRowHeight({ defaultRowHeight: 180 })

  // Memoize item data for virtualized list (notes only)
  const itemData = useMemo(() => ({
    items: notes,
    layout,
    selectedNoteId,
    selectionMode,
    selectedIds,
    onToggleSelect,
    canSelectNote,
    onSelectNote,
    onDeleteNote,
    isMobile,
    openSwipeId,
    setOpenSwipeId,
    onTagClick,
    hasMore,
    isLoadingMore: isFetchingNextPage,
    onLoadMore,
  }), [
    notes,
    layout,
    selectedNoteId,
    selectionMode,
    selectedIds,
    onToggleSelect,
    canSelectNote,
    onSelectNote,
    onDeleteNote,
    isMobile,
    openSwipeId,
    onTagClick,
    hasMore,
    isFetchingNextPage,
    onLoadMore,
  ])

  // Memoize item data for search results
  const searchItemData = useMemo(() => ({
    items: ftsData?.results ?? [],
    selectionMode,
    selectedIds,
    onToggleSelect,
    onSearchResultClick,
    onDeleteNote,
    isMobile,
    openSwipeId,
    setOpenSwipeId,
    onTagClick,
    hasMore: ftsHasMore ?? false,
    isLoadingMore: ftsLoadingMore ?? false,
    onLoadMore: onLoadMoreFts ?? (() => { }),
    ftsQuery,
  }), [
    ftsData?.results,
    selectionMode,
    selectedIds,
    onToggleSelect,
    onSearchResultClick,
    onDeleteNote,
    isMobile,
    openSwipeId,
    onTagClick,
    ftsHasMore,
    ftsLoadingMore,
    onLoadMoreFts,
    ftsQuery,
  ])

  // FTS Loading State (initial)
  if (isInitialFtsLoading) {
    return (
      <div className="p-4">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-primary mr-2" />
          <span className="text-sm text-muted-foreground">Searching notes...</span>
        </div>
      </div>
    )
  }

  // FTS Results - with virtualization and dynamic row heights
  if (isSearch) {
    const displayTotal = typeof ftsData.total === "number" ? ftsData.total : ftsData.results.length

    if (ftsData.results.length === 0) {
      return (
        <div className="p-4 h-full">
          {/* FTS Search Results Header */}
          <div className="flex items-center justify-between text-sm text-muted-foreground mb-4">
            <div>
              Found: <span className="font-semibold">0</span> notes
            </div>
          </div>
          <div className="text-sm text-muted-foreground py-8 text-center">No results found.</div>
        </div>
      )
    }

    return (
      <div className="h-full flex flex-col">
        {ftsHeader ?? (
          <div className="flex items-center justify-between text-sm text-muted-foreground px-3 py-2 flex-shrink-0">
            <div>
              Found: <span className="font-semibold">{displayTotal}</span> {displayTotal === 1 ? "note" : "notes"}
            </div>
            {typeof ftsData.executionTime === "number" && (
              <div className="flex items-center gap-2">
                <span>{ftsData.executionTime}ms</span>
                <Badge variant="outline" className="text-xs gap-1">
                  <Zap className="h-3 w-3" />
                  Quick search
                </Badge>
              </div>
            )}
          </div>
        )}

        {/* Virtualized FTS Results List */}
        <div className="flex-1 h-full min-h-0">
          <Sizer height={fixedHeight} width={fixedWidth}>
            {({ height, width }) => (
              <VirtualList
                height={height}
                width={width}
                rowCount={ftsData.results.length + (ftsHasMore ? 1 : 0)}
                rowHeight={dynamicSearchRowHeight}
                rowProps={searchItemData}
                overscanCount={3}
                onRowsRendered={handleSearchRowsRendered}
                rowComponent={SearchRow}
              />
            )}
          </Sizer>
        </div>
      </div>
    )
  }

  // Loading Skeleton
  if (isLoading && notes.length === 0) {
    return <NoteListSkeleton count={5} />
  }

  // Empty State
  if (notes.length === 0) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        {emptyState ?? (
          <>
            <p>No notes yet</p>
            <p className="text-sm mt-2">Create your first note to get started!</p>
          </>
        )}
      </div>
    )
  }

  // Regular Notes List - with virtualization
  return (
    <div className="h-full flex flex-col">
      {/* Virtualized List */}
      <div className="flex-1 h-full min-h-0">
        <Sizer height={fixedHeight} width={fixedWidth}>
          {({ height, width }) => (
            <VirtualList
              height={height}
              width={width}
              rowCount={(layout === "grid" ? Math.ceil(notes.length / 2) : notes.length) + (hasMore ? 1 : 0)}
              rowHeight={dynamicRowHeight}
              rowProps={itemData}
              overscanCount={5}
              onRowsRendered={handleNoteRowsRendered}
              rowComponent={NoteRow}
            />
          )}
        </Sizer>
      </div>
    </div>
  )
})
