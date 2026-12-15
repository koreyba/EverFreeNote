"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DownloadSimple, MagnifyingGlass } from "@phosphor-icons/react"
import { Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { WorkspaceDialogContent, WorkspaceDialogFooter } from "@/components/ui/workspace-dialog"
import { useSupabase } from "@ui/web/providers/SupabaseProvider"
import { notePreview } from "@core/services/notePreview"
import { NoteService } from "@core/services/notes"
import type { Note } from "@core/types/domain"

const PAGE_SIZE = 50

type ExportSelectionDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onExport: (selection: {
    selectAll: boolean
    selectedIds: string[]
    deselectedIds: string[]
    totalCount: number
  }) => void
}

export function ExportSelectionDialog({ open, onOpenChange, onExport }: ExportSelectionDialogProps) {
  const { supabase } = useSupabase()
  const noteService = React.useMemo(() => new NoteService(supabase), [supabase])

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set())
  const [deselectedIds, setDeselectedIds] = React.useState<Set<string>>(new Set())
  const [selectAll, setSelectAll] = React.useState(false)

  const [search, setSearch] = React.useState("")
  const [notes, setNotes] = React.useState<Note[]>([])
  const [loading, setLoading] = React.useState(false)
  const [initialLoading, setInitialLoading] = React.useState(false)
  const [hasMore, setHasMore] = React.useState(false)
  const [page, setPage] = React.useState(0)
  const [totalCount, setTotalCount] = React.useState(0)

  const toggleNote = (noteId: string) => {
    if (selectAll) {
      setDeselectedIds((prev) => {
        const next = new Set(prev)
        if (next.has(noteId)) {
          next.delete(noteId)
        } else {
          next.add(noteId)
        }
        return next
      })
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        if (next.has(noteId)) {
          next.delete(noteId)
        } else {
          next.add(noteId)
        }
        return next
      })
    }
  }

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectAll(false)
      setDeselectedIds(new Set())
      setSelectedIds(new Set())
    } else {
      setSelectAll(true)
      setDeselectedIds(new Set())
      setSelectedIds(new Set())
    }
  }

  const handleExport = () => {
    const selection = {
      selectAll,
      selectedIds: Array.from(selectedIds),
      deselectedIds: Array.from(deselectedIds),
      totalCount,
    }
    if (!selectAll && selection.selectedIds.length === 0) return
    onExport(selection)
    onOpenChange(false)
  }

  const selectedCount = selectAll ? Math.max(totalCount - deselectedIds.size, 0) : selectedIds.size
  const allSelected = selectAll && totalCount > 0

  const filteredNotes = React.useMemo(() => {
    if (!search.trim()) return notes
    const q = search.toLowerCase()
    return notes.filter(
      (note) => (note.title || "").toLowerCase().includes(q) || (note.description || "").toLowerCase().includes(q),
    )
  }, [notes, search])

  const loadSession = React.useRef<AbortController | null>(null)
  const loadPage = React.useCallback(
    async (pageToLoad: number) => {
      const signal = loadSession.current?.signal
      if (!signal || signal.aborted) return
      setLoading(true)
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (signal.aborted || !user) {
          return
        }

        const { notes: fetchedNotes, totalCount: count, hasMore: more, nextCursor } = await noteService.getNotes(
          user.id,
          {
            page: pageToLoad,
            pageSize: PAGE_SIZE,
            signal,
          },
        )

        if (signal.aborted) return
        setNotes((prev) => [...prev, ...fetchedNotes])
        setTotalCount(count)
        setHasMore(Boolean(more))
        if (typeof nextCursor === "number") {
          setPage(nextCursor)
        } else {
          setPage(pageToLoad + 1)
        }
      } catch (error) {
        if (!signal.aborted) console.error("Failed to load notes for export:", error)
      } finally {
        if (!signal.aborted) {
          setLoading(false)
          setInitialLoading(false)
        }
      }
    },
    [noteService, supabase],
  )

  React.useEffect(() => {
    if (open) {
      const session = new AbortController()
      loadSession.current = session
      setSearch("")
      setNotes([])
      setSelectedIds(new Set())
      setDeselectedIds(new Set())
      setSelectAll(false)
      setPage(0)
      setInitialLoading(true)
      void loadPage(0)
      return () => session.abort()
    }
  }, [open, loadPage])

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const target = event.currentTarget
    const nearBottom = target.scrollTop + target.clientHeight >= target.scrollHeight - 200
    if (nearBottom && hasMore && !loading) {
      void loadPage(page)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <WorkspaceDialogContent
        className="@container h-[min(100dvh,46rem)] max-w-[720px]"
        icon={<DownloadSimple />}
        heading="Export notes to .enex"
        description="Choose notes to save in a single Evernote file."
      >
        <div className="flex shrink-0 flex-col gap-2 border-b px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
          <div className="relative min-w-0 flex-1">
            <MagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title or text"
              aria-label="Search by title or text"
              className="bg-muted pl-9"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <p aria-live="polite" className="text-[13px] text-muted-foreground">
              Selected: <span className="font-semibold text-foreground">{selectedCount}</span> of {totalCount}
            </p>
            <Button variant="ghost" size="sm" className="text-primary" onClick={handleSelectAll} disabled={totalCount === 0}>
              {allSelected ? "Clear selection" : "Select all"}
            </Button>
          </div>
        </div>

        <div
          onScroll={handleScroll}
          data-testid="export-selection-scroll-container"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted [scrollbar-gutter:stable_both-edges] [scrollbar-width:thin]"
        >
          {initialLoading || filteredNotes.length === 0 ? (
            <p role="status" className="break-words p-6 text-center text-sm text-muted-foreground">
              {initialLoading ? "Loading notes..." : totalCount === 0
                ? "You do not have any notes to export yet"
                : `Nothing found for "${search}"`}
            </p>
          ) : (
            <div className="space-y-2 px-[max(0px,calc(1rem-(100cqw-100%)/2))] py-3 sm:px-[max(0px,calc(1.5rem-(100cqw-100%)/2))]">
              {filteredNotes.map((note) => {
                const isSelected = selectAll ? !deselectedIds.has(note.id) : selectedIds.has(note.id)
                return (
                  <label
                    key={note.id}
                    className={`group flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                      isSelected
                        ? "border-primary/60! bg-secondary"
                        : "border-input! bg-card hover:border-primary/45!"
                    }`}
                  >
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleNote(note.id)}
                      className="mt-0.5"
                      aria-label={`Select note ${note.title || "Untitled"}`}
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold">{note.title || "Untitled"}</h3>
                        <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
                          {new Date(note.updated_at).toLocaleDateString("en-US")}
                        </span>
                      </div>
                      {note.description && (
                        <p className="truncate text-[13px] text-muted-foreground">
                          {notePreview(note.description)}
                        </p>
                      )}
                      {note.tags && note.tags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {note.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="max-w-full truncate rounded bg-[var(--tag-bg)] px-1.5 py-0.5 text-xs font-medium text-[var(--tag-ink)] group-has-[[data-state=checked]]:bg-card"
                            >
                              {tag}
                            </span>
                          ))}
                          {note.tags.length > 3 && (
                            <span className="text-xs text-muted-foreground">+{note.tags.length - 3}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </label>
                )
              })}
              {hasMore && (
                <div className="py-3 text-center text-sm text-muted-foreground">
                  {loading ? "Loading more..." : "Scroll down to load more"}
                </div>
              )}
            </div>
          )}
        </div>

        <WorkspaceDialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleExport} disabled={selectedCount === 0}>
            <DownloadSimple />
            Export{selectedCount > 0 ? ` (${selectedCount})` : ""}
          </Button>
        </WorkspaceDialogFooter>
      </WorkspaceDialogContent>
    </Dialog>
  )
}
