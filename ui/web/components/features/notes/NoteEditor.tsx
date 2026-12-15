"use client"

import { useAppBackHandler, APP_BACK_PRIORITY } from "@ui/web/lib/appBack"
import * as React from "react"
import { toast } from "sonner"
import { ArrowsIn, ArrowsOut, CaretLeft as ChevronLeft, Copy, Check, Eye, FloppyDisk as SaveIcon, MagnifyingGlass } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import RichTextEditor, { type RichTextEditorHandle } from "@/components/RichTextEditor"
import { NoteClipboardService } from "@core/services/noteClipboard"
import { useCopyNote } from "@ui/web/hooks/useCopyNote"
import { TagInput } from "@/components/TagInput"
import { MoreActionsMenu } from "@/components/features/notes/MoreActionsMenu"
import type { NoteVersionHistoryOptions } from "@/components/features/notes/NoteVersionHistoryDialog"
import { NoteFindBar } from "@/components/features/notes/NoteFindBar"
import { buildTagString, normalizeTag, normalizeTagList, parseTagString } from "@ui/web/lib/tags"
import { useTagSuggestions } from "@ui/web/hooks/useTagSuggestions"
import { useNoteEditorAutoSave } from "@ui/web/hooks/useNoteEditorAutoSave"
import { useDebouncedSessionCallback } from "@ui/web/hooks/useDebouncedSessionCallback"
import type { NoteDraftSnapshot, NoteViewSession } from "@core/services/noteWorkspaceTabs"
import { useMobileEditorExpansion } from "@/components/features/navigation/MobileWorkspace"

const DEFAULT_AUTOSAVE_DELAY_MS = 500
// Below the autosave delay so a pending draft notification always lands before
// the autosave completion marks the tab as saved.
const SESSION_SYNC_DELAY_MS = 250
const NOOP_CANCEL = () => {}

export interface NoteEditorHandle {
  flushPendingSave: () => Promise<void>
  cancelPendingSave?: () => void
  captureSession?: () => NoteEditorSession
  hasUnconfirmedChanges?: () => boolean
  scrollToChunk: (charOffset: number, chunkLength: number) => void
}

export type NoteEditorSession = {
  draft: NoteDraftSnapshot
  view: NoteViewSession
}

export type PendingChunkFocus = {
  requestId: string
  noteId: string
  charOffset: number
  chunkLength: number
}

interface NoteEditorProps {
  noteId?: string
  initialTitle?: string
  initialDescription?: string
  initialTags?: string
  availableTags?: string[]
  tagCounts?: Record<string, number>
  isSaving: boolean
  onSave: (data: { title: string; description: string; tags: string }) => void | boolean | { noteId?: string } | Promise<void | boolean | { noteId?: string }>
  onRead: (data: { title: string; description: string; tags: string }) => void | Promise<void>
  onAutoSave?: (data: { noteId?: string; title: string; description: string; tags: string }) => Promise<{ noteId?: string } | void> | { noteId?: string } | void
  isAutoSaving?: boolean
  autosaveDelayMs?: number
  lastSavedAt?: string | null
  wordpressConfigured?: boolean
  versionHistory?: NoteVersionHistoryOptions
  onDelete?: () => void
  onBack?: () => void
  pendingChunkFocus?: PendingChunkFocus | null
  onPendingChunkFocusApplied?: (requestId: string) => void
  initialSession?: NoteEditorSession
  onDraftChange?: (draft: NoteDraftSnapshot) => void
  onViewSessionChange?: (view: Partial<NoteViewSession>) => void
  getSessionSnapshot?: () => { userId: string | null; epoch: number }
}

export const NoteEditor = React.memo(React.forwardRef<NoteEditorHandle, NoteEditorProps>(function NoteEditor({
  initialTitle = "",
  initialDescription = "",
  initialTags = "",
  isSaving,
  onSave,
  onRead,
  onAutoSave,
  isAutoSaving = false,
  autosaveDelayMs = DEFAULT_AUTOSAVE_DELAY_MS,
  noteId,
  lastSavedAt,
  availableTags = [],
  tagCounts = {},
  wordpressConfigured = false,
  versionHistory,
  onDelete,
  onBack,
  pendingChunkFocus = null,
  onPendingChunkFocusApplied,
  initialSession,
  onDraftChange,
  onViewSessionChange,
  getSessionSnapshot,
}: NoteEditorProps, ref) {
  const editorSessionRef = React.useRef(getSessionSnapshot?.())
  React.useEffect(() => { editorSessionRef.current = getSessionSnapshot?.() }, [getSessionSnapshot])
  const shouldFlushOnUnmount = React.useCallback(() => {
    const editorSession = editorSessionRef.current
    if (!editorSession || !getSessionSnapshot) return false
    const current = getSessionSnapshot()
    return current.epoch !== editorSession.epoch || current.userId !== editorSession.userId
  }, [getSessionSnapshot])
  const { expanded, setExpanded } = useMobileEditorExpansion()
  useAppBackHandler(APP_BACK_PRIORITY.editor, async () => {
    if (!expanded) return false
    setExpanded(false)
    return true
  })
  React.useEffect(() => () => setExpanded(false), [setExpanded])
  const [showSaving, setShowSaving] = React.useState(false)
  const [imageProcessing, setImageProcessing] = React.useState(false)
  const [readPendingSession, setReadPendingSession] = React.useState<number | null>(null)
  const readPendingRef = React.useRef<number | null>(null)
  const readRevisionRef = React.useRef(0)
  const editorLifetimeRef = React.useRef(0)
  const [selectedTags, setSelectedTags] = React.useState<string[]>(() => parseTagString(initialTags))
  const [tagQuery, setTagQuery] = React.useState("")
  const [readyChunkFocus, setReadyChunkFocus] = React.useState<PendingChunkFocus | null>(null)
  const [isBodyEmpty, setIsBodyEmpty] = React.useState(() => NoteClipboardService.isBodyEmpty(initialDescription))
  const [findOpen, setFindOpen] = React.useState(false)
  const titleInputRef = React.useRef<HTMLTextAreaElement | null>(null)
  const editorRef = React.useRef<RichTextEditorHandle | null>(null)
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null)
  const editorRootRef = React.useRef<HTMLDivElement | null>(null)
  const bodyRef = React.useRef<HTMLDivElement | null>(null)
  const [mobileToolbarContainer, setMobileToolbarContainer] = React.useState<HTMLDivElement | null>(null)
  const headerRef = React.useRef<HTMLDivElement | null>(null)
  const initialSessionRef = React.useRef(initialSession)
  const previousNoteIdRef = React.useRef(noteId)
  const hasLocalInputRef = React.useRef(false)

  const resizeTitle = React.useCallback(() => {
    const title = titleInputRef.current
    if (!title) return
    title.style.height = "0px"
    title.style.height = `${title.scrollHeight}px`
  }, [])

  const selectedTagsRef = React.useRef<string[]>(selectedTags)
  React.useEffect(() => {
    selectedTagsRef.current = selectedTags
  }, [selectedTags])

  const handleTagQueryChange = React.useCallback((value: string) => {
    setTagQuery(normalizeTag(value))
  }, [])

  const getFormData = React.useCallback(() => ({
    title: titleInputRef.current?.value ?? initialTitle,
    description: editorRef.current?.getContentForSave() ?? initialDescription,
    tags: buildTagString(selectedTagsRef.current),
  }), [initialTitle, initialDescription])

  React.useEffect(() => {
    initialSessionRef.current = initialSession
  }, [initialSession])

  // Typing fires per keystroke and scrolling per frame; debounce both before
  // they reach workspace-tab state. Draft updates are cancelled on unmount
  // because tab transitions capture the live editor synchronously, while the
  // latest scroll position is flushed so it is never lost.
  const debouncedDraftNotify = useDebouncedSessionCallback<NoteDraftSnapshot>(
    onDraftChange,
    SESSION_SYNC_DELAY_MS,
    'cancel',
  )
  const debouncedViewNotify = useDebouncedSessionCallback<Partial<NoteViewSession>>(
    onViewSessionChange,
    SESSION_SYNC_DELAY_MS,
    'flush',
  )

  const notifyDraftChange = React.useCallback(() => {
    hasLocalInputRef.current = true
    debouncedDraftNotify.schedule(getFormData())
  }, [debouncedDraftNotify, getFormData])

  // Publish the action bar's height so the sticky formatting toolbar can park
  // flush beneath it. The bar is absolutely positioned over the scroll area,
  // so any mismatch shows as a strip of scrolling text between the two.
  React.useEffect(() => {
    const header = headerRef.current
    const root = editorRootRef.current
    if (!header || !root) return

    const publishHeight = () => {
      root.style.setProperty('--note-editor-header-h', `${Math.round(header.getBoundingClientRect().height)}px`)
    }

    publishHeight()
    if (typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(publishHeight)
    observer.observe(header)
    return () => observer.disconnect()
  }, [])


  const applyExternalSnapshot = React.useCallback((
    snapshot: { title: string; description: string; tags: string },
    fieldDecisions: Record<'title' | 'description' | 'tags', 'accept-external' | 'acknowledge-local' | 'preserve-local'>
  ) => {
    if (fieldDecisions.title === 'accept-external' && titleInputRef.current && titleInputRef.current.value !== snapshot.title) {
      titleInputRef.current.value = snapshot.title
      resizeTitle()
    }

    if (fieldDecisions.description === 'accept-external' && editorRef.current?.getContentForSave() !== snapshot.description) {
      editorRef.current?.setContent(snapshot.description)
      setIsBodyEmpty(NoteClipboardService.isBodyEmpty(snapshot.description))
    }

    if (fieldDecisions.tags === 'accept-external' && buildTagString(selectedTagsRef.current) !== snapshot.tags) {
      const parsed = parseTagString(snapshot.tags)
      selectedTagsRef.current = parsed
      setSelectedTags(parsed)
      setTagQuery("")
    }
  }, [resizeTitle])

  const { editorSessionKey, handleContentChange, cancelAutoSave, flushPendingSave: flushNoteSave, hasUnconfirmedChanges, getSaveRevision, finishManualSave, finishManualCreate, acknowledgeManualSave } =
    useNoteEditorAutoSave({
      noteId,
      initialTitle,
      initialDescription,
      initialTags,
      autosaveDelayMs,
      onAutoSave,
      getFormData,
      shouldFlushOnUnmount,
      applyExternalSnapshot,
      cancelDebouncedTagQuery: NOOP_CANCEL,
      onNoteSwitch: () => {
        hasLocalInputRef.current = false
        setExpanded(false)
        const parsed = parseTagString(initialTags)
        setSelectedTags(parsed)
        selectedTagsRef.current = parsed
        setTagQuery("")
      },
    })
  const readPending = readPendingSession === editorSessionKey
  const flushPendingSave = React.useCallback(async () => {
    const revision = editorLifetimeRef.current
    // A file chosen before a transition must be inserted before its final
    // snapshot. Another file can start while the durable save is in flight.
    do {
      await editorRef.current?.waitForPendingImageOperations?.()
      if (revision !== editorLifetimeRef.current || shouldFlushOnUnmount()) throw new Error("Editor changed before save completed")
      await flushNoteSave()
      if (revision !== editorLifetimeRef.current || shouldFlushOnUnmount()) throw new Error("Editor changed before save completed")
    } while (editorRef.current?.hasPendingImageOperations?.())
  }, [flushNoteSave, shouldFlushOnUnmount])

  React.useLayoutEffect(() => {
    resizeTitle()
    void document.fonts?.ready.then(resizeTitle)
    const title = titleInputRef.current
    if (!title || typeof ResizeObserver === "undefined") return
    let previousWidth = title.clientWidth
    const observer = new ResizeObserver(() => {
      if (title.clientWidth === previousWidth) return
      previousWidth = title.clientWidth
      resizeTitle()
    })
    observer.observe(title)
    return () => observer.disconnect()
  }, [editorSessionKey, resizeTitle])

  // Sync external auto-saving flag into local display state
  React.useEffect(() => {
    if (isAutoSaving) {
      setShowSaving(true)
    } else {
      const timer = setTimeout(() => setShowSaving(false), 500)
      return () => clearTimeout(timer)
    }
  }, [isAutoSaving])

  const { copied, copyNote } = useCopyNote()

  React.useEffect(() => {
    setIsBodyEmpty(NoteClipboardService.isBodyEmpty(initialDescription))
  }, [initialDescription])

  const handleEditorContentChange = React.useCallback(() => {
    handleContentChange()
    setIsBodyEmpty(NoteClipboardService.isBodyEmpty(editorRef.current?.getHTML() ?? ""))
    notifyDraftChange()
  }, [handleContentChange, notifyDraftChange])

  const handleCopy = React.useCallback(() => {
    void copyNote(editorRef.current?.getHTML() ?? initialDescription)
  }, [copyNote, initialDescription])

  const manualSaveRevisionRef = React.useRef(0)
  const currentNoteIdRef = React.useRef(noteId)
  React.useLayoutEffect(() => { currentNoteIdRef.current = noteId }, [noteId])
  React.useLayoutEffect(() => () => { manualSaveRevisionRef.current += 1 }, [editorSessionKey])
  React.useLayoutEffect(() => () => {
    readRevisionRef.current += 1
    editorLifetimeRef.current += 1
  }, [editorSessionKey])

  const handleSave = () => {
    cancelAutoSave()
    // The manual save records the draft itself; a late debounced notification
    // would re-mark the saved tab as dirty.
    debouncedDraftNotify.cancel()
    const snapshot = getFormData()
    const revision = getSaveRevision(snapshot)
    const manualRevision = ++manualSaveRevisionRef.current
    const lifetime = editorLifetimeRef.current
    const startedSession = getSessionSnapshot?.()
    const onSaved = (saved: void | boolean | { noteId?: string }) => {
      let result: 'saved' | 'failed' | 'cancelled' = 'cancelled'
      try {
        const currentSession = getSessionSnapshot?.()
        const sameAccount = !startedSession || Boolean(currentSession && startedSession.userId === currentSession.userId && startedSession.epoch === currentSession.epoch)
        const savedId = typeof saved === 'object' && saved !== null ? saved.noteId : undefined
        if (!noteId) finishManualCreate(revision, sameAccount ? savedId ?? null : null)
        if (!sameAccount || manualRevision !== manualSaveRevisionRef.current || lifetime !== editorLifetimeRef.current) return
        // A void callback gives no confirmation, but is a supported legacy
        // contract; it must not be treated as an explicit save failure.
        if (saved === undefined) return
        if (saved !== true && !savedId) {
          hasLocalInputRef.current = true
          result = 'failed'
          return
        }
        if (noteId ? currentNoteIdRef.current !== noteId : currentNoteIdRef.current && currentNoteIdRef.current !== savedId) return
        acknowledgeManualSave(snapshot, revision)
        result = 'saved'
      } finally { finishManualSave(revision, result) }
    }
    const onSaveFailed = () => {
      const currentSession = getSessionSnapshot?.()
      const sameAccount = !startedSession || Boolean(currentSession && startedSession.userId === currentSession.userId && startedSession.epoch === currentSession.epoch)
      const current = sameAccount && lifetime === editorLifetimeRef.current && manualRevision === manualSaveRevisionRef.current
      try {
        if (!noteId) finishManualCreate(revision, null)
        // The save owner reports the failure and leaves the draft dirty.
        if (current) hasLocalInputRef.current = true
      } finally { finishManualSave(revision, current ? 'failed' : 'cancelled') }
    }
    try { void Promise.resolve(onSave(snapshot)).then(onSaved, onSaveFailed) } catch { onSaveFailed() }
  }

  const handleRead = () => {
    if (readPendingRef.current === editorSessionKey) return
    readPendingRef.current = editorSessionKey
    setReadPendingSession(editorSessionKey)
    const revision = ++readRevisionRef.current
    const startedSession = getSessionSnapshot?.()
    // Keep any scheduled body autosave alive if a pending image fails before
    // the transition can flush, and publish the current draft as dirty.
    debouncedDraftNotify.flush()
    void (async () => {
      let readStarted = false
      try {
        // Keep editing locked through the transition and read the newest draft.
        await flushPendingSave()
        const currentSession = getSessionSnapshot?.()
        const sameAccount = !startedSession || Boolean(currentSession && startedSession.userId === currentSession.userId && startedSession.epoch === currentSession.epoch)
        if (!sameAccount || revision !== readRevisionRef.current || (noteId && currentNoteIdRef.current !== noteId)) return
        debouncedDraftNotify.cancel()
        readStarted = true
        await onRead(getFormData())
      } catch {
        // The autosave hook reports flush errors. A rejected Read callback also
        // needs feedback, provided this editor still belongs to the same owner.
        const currentSession = getSessionSnapshot?.()
        const sameAccount = !startedSession || Boolean(currentSession && startedSession.userId === currentSession.userId && startedSession.epoch === currentSession.epoch)
        if (readStarted && sameAccount && revision === readRevisionRef.current) {
          toast.error('Could not switch to reading. Your changes are still available.')
        }
      } finally {
        if (revision === readRevisionRef.current) {
          readPendingRef.current = null
          setReadPendingSession(null)
        }
      }
    })()
  }

  const getExportNote = React.useCallback(() => {
    if (!noteId) return null
    const formData = getFormData()
    return {
      id: noteId,
      title: formData.title.trim() || "Untitled",
      description: formData.description,
      tags: [...selectedTagsRef.current],
    }
  }, [getFormData, noteId])

  const suggestions = useTagSuggestions({
    allTags: availableTags,
    selectedTags,
    query: tagQuery,
  })

  const addTags = React.useCallback((nextTags: string[]) => {
    const normalized = normalizeTagList(nextTags)
    if (normalized.length === 0) return
    const prev = selectedTagsRef.current
    const existing = new Set(prev)
    const added: string[] = []
    for (const tag of normalized) {
      if (existing.has(tag)) continue
      existing.add(tag)
      added.push(tag)
    }
    if (added.length === 0) return
    const merged = [...added, ...prev]
    selectedTagsRef.current = merged
    setSelectedTags(merged)
    setTagQuery("")
    notifyDraftChange()
  }, [notifyDraftChange])

  const removeTag = React.useCallback((tagToRemove: string) => {
    const next = selectedTagsRef.current.filter((tag) => tag !== tagToRemove)
    selectedTagsRef.current = next
    setSelectedTags(next)
    setTagQuery("")
    notifyDraftChange()
  }, [notifyDraftChange])

  React.useImperativeHandle(ref, () => ({
    flushPendingSave,
    cancelPendingSave: cancelAutoSave,
    hasUnconfirmedChanges: () => Boolean(editorRef.current?.hasPendingImageOperations?.()) || (hasLocalInputRef.current && hasUnconfirmedChanges()),
    captureSession: () => {
      const titleInput = titleInputRef.current
      const titleSelection = titleInput && titleInput.selectionStart !== null && titleInput.selectionEnd !== null
        ? { start: titleInput.selectionStart, end: titleInput.selectionEnd }
        : undefined
      const editorSelection = editorRef.current?.getSelection?.()

      // Publish a pending draft before navigation waits. It cannot fire late
      // and mark a successfully saved tab dirty after the transition.
      debouncedDraftNotify.flush()
      debouncedViewNotify.cancel()

      return {
        draft: getFormData(),
        view: {
          scrollTop: scrollContainerRef.current?.scrollTop ?? 0,
          ...(titleSelection ? { titleSelection } : {}),
          ...(editorSelection ? { editorSelection } : {}),
        },
      }
    },
    scrollToChunk: (charOffset: number, chunkLength: number) => {
      editorRef.current?.scrollToChunk(charOffset, chunkLength)
    },
  }), [cancelAutoSave, debouncedDraftNotify, debouncedViewNotify, flushPendingSave, getFormData, hasUnconfirmedChanges])

  React.useEffect(() => {
    const session = initialSessionRef.current
    if (!session) return

    const frame = window.requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = session.view.scrollTop
      }
      if (titleInputRef.current && session.view.titleSelection) {
        titleInputRef.current.setSelectionRange(session.view.titleSelection.start, session.view.titleSelection.end)
      }
      if (session.view.editorSelection) {
        editorRef.current?.setSelection?.(session.view.editorSelection)
      }
    })

    return () => window.cancelAnimationFrame(frame)
  }, [editorSessionKey])

  const effectivePendingChunkFocus = React.useMemo(() => {
    if (!pendingChunkFocus || !noteId) return null
    return pendingChunkFocus.noteId === noteId ? pendingChunkFocus : null
  }, [pendingChunkFocus, noteId])

  React.useEffect(() => {
    const noteChanged = previousNoteIdRef.current !== noteId
    previousNoteIdRef.current = noteId

    if (!effectivePendingChunkFocus) {
      setReadyChunkFocus(null)
      return
    }

    // Real note switches remount the editor after noteId changes. Delay the focus request
    // until the post-switch editor session is active so scroll/highlight are applied once.
    if (noteChanged) {
      setReadyChunkFocus(null)
      return
    }

    setReadyChunkFocus(effectivePendingChunkFocus)
  }, [effectivePendingChunkFocus, noteId, editorSessionKey])

  // Show the "..." menu for existing notes (RAG + delete)
  const showMoreMenu = !!noteId

  // min-w-0: without it this flex item cannot shrink below the intrinsic
  // width of the formatting toolbar, so the whole editor column — and the
  // header absolutely positioned across it — grows wider than a phone screen
  // and pushes the trailing action off the edge.
  return (
    <div
      ref={editorRootRef} data-page="editing"
      className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-card"
      onKeyDown={(event) => {
        if (expanded && event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault()
          setExpanded(false)
        }
      }}
    >
      {/* Editor Header */}
      {/* gap-2 + a shrinkable mode label + a non-shrinking action group: the
          actions keep their full width and the label gives way, so the row
          can never push a control past the right edge. */}
      <div
        ref={headerRef}
        data-mobile-editor-chrome
        className="note-actions relative shrink-0 md:absolute top-0 left-0 right-0 z-30 flex items-center justify-between gap-2 border-b border-border/40 bg-card/95 px-3 py-2 backdrop-blur-md md:px-5 md:py-3"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {onBack && (
            <Button
              variant="ghost"
              size="icon"
              className="note-back-button h-11 w-11 shrink-0 rounded-xl shadow-none md:hidden"
              onClick={onBack}
              data-cy="note-back-button"
              aria-label="Back"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          )}
          {/* The tab bar directly above already names the note, and the eye +
              save actions say which mode this is, so the label is visual
              noise on a phone. It stays for screen readers. */}
          <h2 className="sr-only truncate text-xs font-bold uppercase tracking-wider text-muted-foreground md:not-sr-only">Editing</h2>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <div className="flex gap-1.5 items-center">
            <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-xl shadow-none md:hidden"
              data-cy="note-find-button" aria-label="Find in note" aria-expanded={findOpen} onClick={() => setFindOpen((open) => !open)}>
              <MagnifyingGlass className="h-4 w-4" />
            </Button>
            {/* Labels collapse to icons below md: the editing header carries
                four controls and the row overflowed its own width on a phone,
                clipping the "more actions" button off the screen edge. */}
            <Button
              onClick={handleRead}
              variant="ghost"
              size="sm"
              data-cy="note-read-button"
              aria-label="Read" title="Read"
              disabled={isSaving || readPending}
              className="note-read-button h-11 min-w-11 rounded-xl px-0 shadow-none md:h-9 md:min-w-0 md:px-3"
            >
              <Eye className="w-3.5 h-3.5 md:mr-1.5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={isSaving || isBodyEmpty}
              data-cy="note-copy-button"
              aria-label="Copy note" title={copied ? "Copied" : "Copy note"}
              onClick={handleCopy}
              className="note-copy-button h-11 min-w-11 rounded-xl px-0 shadow-none md:h-9 md:min-w-0 md:px-3"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 md:mr-1.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5 md:mr-1.5" />
              )}
              <span className="hidden md:inline">{copied ? "Copied" : "Copy"}</span>
            </Button>
            <Button
              onClick={handleSave}
              variant="ghost"
              size="sm"
              data-cy="note-save-button"
              aria-label="Save" title="Save"
              disabled={isSaving || readPending || imageProcessing}
              className="note-save-button h-11 min-w-11 rounded-xl px-0 shadow-none md:h-9 md:min-w-0 md:px-3"
            >
              <SaveIcon className="w-4 h-4" />
            </Button>
            {showMoreMenu && (
              <MoreActionsMenu
                noteId={noteId!}
                wordpressConfigured={wordpressConfigured}
                getExportNote={getExportNote}
                onDelete={onDelete}
                versionHistory={versionHistory}
              />
            )}
          </div>
          {imageProcessing ? (
            <div role="status" aria-live="polite" className="text-[10px] text-muted-foreground font-medium">Adding image...</div>
          ) : (showSaving || isSaving || readPending) ? (
            <div role="status" aria-live="polite" className="text-[10px] text-muted-foreground font-medium">Saving...</div>
          ) : lastSavedAt ? (
            <div className="last-saved text-[10px] text-muted-foreground font-medium" title={"Last local save (any note): "+new Date(lastSavedAt).toLocaleTimeString()}>
              <Check aria-hidden="true" />
              <span className="sr-only">Last local save (any note): {new Date(lastSavedAt).toLocaleTimeString()}</span>
            </div>
          ) : null}
        </div>
      </div>

      {findOpen && (
        <div className="relative z-20 shrink-0">
          <NoteFindBar key={noteId ?? "new"} scrollRef={scrollContainerRef} titleRef={titleInputRef} bodyRef={bodyRef}
            bodySelector=".ProseMirror" includeTitle={!expanded} onClose={() => setFindOpen(false)} />
        </div>
      )}

      {/* Editor Form */}
      <div
        ref={scrollContainerRef}
        inert={readPending}
        aria-busy={readPending || undefined}
        // scrollbar-none: kept in sync with NoteView so the reading and
        // editing surfaces scroll identically — see the note there.
        className="scrollbar-none relative z-0 flex min-h-0 flex-1 flex-col overflow-y-auto bg-card"
        onScroll={(event) => debouncedViewNotify.schedule({ scrollTop: event.currentTarget.scrollTop })}
      >
        <div data-mobile-editor-chrome className="note-document-width shrink-0 space-y-3 pt-6 md:pt-24">
          <div>
            <textarea
              key={`title-${editorSessionKey}`}
              ref={titleInputRef}
              rows={1}
              aria-label="Note title"
              placeholder="Note title"
              defaultValue={initialTitle}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault()
              }}
              onPaste={(event) => {
                const pastedText = event.clipboardData.getData("text/plain")
                if (!/[\r\n]/.test(pastedText)) return
                event.preventDefault()
                const title = event.currentTarget
                const singleLineText = pastedText.replace(/[\r\n]/g, "")
                // Native insertion preserves textarea undo. Only the new
                // clipboard text is flattened; existing titles stay intact.
                if (title.ownerDocument.execCommand?.("insertText", false, singleLineText)) return
                title.setRangeText(singleLineText, title.selectionStart, title.selectionEnd, "end")
                resizeTitle()
                handleContentChange()
                notifyDraftChange()
              }}
              onChange={() => {
                resizeTitle()
                handleContentChange()
                notifyDraftChange()
              }}
              className="note-document-title block w-full resize-none overflow-hidden border-0 bg-transparent p-0 placeholder:text-muted-foreground/50 focus-visible:outline-none focus-visible:shadow-[inset_0_-2px_0_var(--color-primary)]"
            />
          </div>
          <TagInput
            key={`tags-${editorSessionKey}`}
            tags={selectedTags}
            onAddTags={addTags}
            onRemoveTag={removeTag}
            suggestions={suggestions}
            tagCounts={tagCounts}
            onQueryChange={handleTagQueryChange}
            placeholder="work, personal, ideas"
          />
        </div>
        <div ref={bodyRef} className="note-document-width mt-4 flex flex-1 flex-col">
          <RichTextEditor
            adaptiveToolbar
            key={`editor-${editorSessionKey}`}
            ref={editorRef}
            mobileToolbarContainer={mobileToolbarContainer}
            initialContent={initialDescription}
            onContentChange={handleEditorContentChange}
            onImageProcessingChange={setImageProcessing}
            chunkFocusRequest={
              readyChunkFocus
                ? {
                    requestId: readyChunkFocus.requestId,
                    charOffset: readyChunkFocus.charOffset,
                    chunkLength: readyChunkFocus.chunkLength,
                  }
                : null
            }
            onChunkFocusApplied={onPendingChunkFocusApplied}
          />
        </div>
      </div>
      <div inert={readPending} className="mobile-editor-toolbar flex shrink-0 min-w-0 items-center border-t border-border/60 bg-card md:hidden">
        <div ref={setMobileToolbarContainer} className="min-w-0 flex-1" />
        {expanded && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-11 w-11 shrink-0 rounded-none border-l border-border/40"
            data-cy="expanded-note-find-button"
            aria-label="Find in note"
            aria-expanded={findOpen}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setFindOpen((open) => !open)}
          >
            <MagnifyingGlass className="h-4 w-4" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0 rounded-none border-l border-border/40"
          aria-label={expanded ? "Collapse editor" : "Expand editor"}
          aria-pressed={expanded}
          title={expanded ? "Collapse editor" : "Expand editor"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => { setFindOpen(false); setExpanded(!expanded) }}
        >
          {expanded ? <ArrowsIn className="h-5 w-5" /> : <ArrowsOut className="h-5 w-5" />}
        </Button>
      </div>
    </div>
  )
}))
