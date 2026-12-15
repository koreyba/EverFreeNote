"use client"

import { useAppBackHandler, APP_BACK_PRIORITY } from "@ui/web/lib/appBack"
import * as React from "react"
import { CircleNotch as Loader2 } from "@phosphor-icons/react"
import { useQuery,useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

import { cn } from "@ui/web/lib/utils"
import { PullToRefresh } from "@/components/PullToRefresh"
import { Sidebar } from "@/components/features/notes/Sidebar"
import { NoteList, type NoteListLayout } from "@/components/features/notes/NoteList"
import { NoteEditor, type NoteEditorHandle, type PendingChunkFocus } from "@/components/features/notes/NoteEditor"
import { NoteView } from "@/components/features/notes/NoteView"
import { EmptyState } from "@/components/features/notes/EmptyState"
import { SearchResultsPanel } from "@/components/features/notes/SearchResultsPanel"
import type { SearchResultsPanelHandle } from "@/components/features/notes/SearchResultsPanel"
import type { Note } from "@core/types/domain"
import type { NoteAppController } from "@ui/web/hooks/useNoteAppController"
import { useNotePaneSession } from "@ui/web/hooks/useNotePaneSession"
import { NoteDragProvider } from "@ui/web/providers/NoteDragProvider"
import { isNoteDrag, readNoteDrag } from "@ui/web/lib/noteDrag"
import { normalizeTag, normalizeTagList } from "@ui/web/lib/tags"
import { useAllTagsQuery } from "@ui/web/hooks/useNotesQuery"
import { useIsMobile } from "@ui/web/hooks/use-mobile"
import { useSupabase } from "@ui/web/providers/SupabaseProvider"
import { WordPressSettingsService } from "@core/services/wordpressSettings"
import { ApiKeysSettingsService } from "@core/services/apiKeysSettings"
import { saveSettingsReturnState } from "@ui/web/lib/settingsNavigationState"
import { consumeActiveSettingsNoteReturnPath, readActiveSettingsNoteReturnPath } from "@ui/web/lib/aiIndexNavigationState"
import { NotesTabStrip } from "@/components/features/notes/NotesTabStrip"
import { MobileNotesTabMenu } from "@/components/features/notes/MobileNotesTabMenu"
import { SplitEmptyPane } from "@/components/features/notes/SplitNotePreview"
import type { RegisterViewScrollSurface } from "@/components/features/notes/viewScrollSurface"
import { useSplitViewPreference } from "@ui/web/providers/SplitViewPreferenceProvider"
import { DeviceSyncStatus } from "@/components/features/notes/DeviceSyncStatus"
import { SignOutGuardDialog } from "@/components/features/auth/SignOutGuardDialog"
import { TrashPage } from "./TrashPage"
import { useTrashCleanup } from '@ui/web/hooks/useTrashCleanup'
import { advanceNoteListRevision } from '@ui/web/lib/noteListRevision'

import { MobileWorkspace } from "@/components/features/navigation/MobileWorkspace"
import { NavRail } from "@/components/features/navigation/NavRail"
import { TagsPage } from "@/components/features/tags/TagsPage"
import { MAX_NOTE_WORKSPACE_TABS, type NoteWorkspaceTab } from "@core/services/noteWorkspaceTabs"

type NoteRecord = Note & {
  content?: string | null
  headline?: string | null
  rank?: number | null
}

type NotesShellProps = {
  controller: NoteAppController
}

type ViewScrollSession = { userId: string | null; epoch: number } | undefined
type ViewScrollSurface = { noteId: string | null; node: HTMLElement; cancelPending: () => void; session: ViewScrollSession }
type ViewScrollPosition = { noteId: string | null; scrollTop: number; session: ViewScrollSession }

function isVisibleScrollSurface(node: HTMLElement) {
  return node.isConnected && node.getClientRects().length > 0 && getComputedStyle(node).visibility !== "hidden"
}

// Below this width there is not enough room for two useful note surfaces.
const MIN_SPLIT_WORKSPACE_WIDTH = 680

export function NotesShell({ controller }: NotesShellProps) {
  const { enabled: splitEnabled, isEnabled: isSplitEnabled } = useSplitViewPreference()

  const router = useRouter()
  const isMobile = useIsMobile()
  const [focusMode, setFocusMode] = React.useState(false)
  const { supabase, getSessionSnapshot } = useSupabase()
  const trashQueryClient=useQueryClient()
  const [trashRevision,setTrashRevision]=React.useState(0)
  const refreshAfterTrash=React.useCallback(()=>{
    if (controller.user?.id) advanceNoteListRevision(trashQueryClient,controller.user.id)
    void Promise.all(['notes','tags','aiSearch','trash'].map(key=>trashQueryClient.invalidateQueries({ queryKey:[key] })))
      .catch(error=>console.warn('Could not refresh notes after a Trash action:',error))
  },[trashQueryClient,controller.user?.id])
  const refreshExpiredTrash=React.useCallback(()=>{
    setTrashRevision(value=>value+1)
    void trashQueryClient.invalidateQueries({ queryKey:['trash'] }).catch(()=>{})
  },[trashQueryClient])
  useTrashCleanup({ supabase,userId:controller.user?.id,isOffline:controller.isOffline,
    ready:controller.syncStateReady,activityKey:controller.activeMainView,
    onCleaned:refreshExpiredTrash,getSessionSnapshot })
  const [noteListLayout, setNoteListLayout] = React.useState<NoteListLayout>("list")
  const noteEditorRef = React.useRef<NoteEditorHandle | null>(null)
  const preserveWorkspaceRef = React.useRef(controller.preserveWorkspaceForNavigation)
  React.useLayoutEffect(() => {
    preserveWorkspaceRef.current = controller.preserveWorkspaceForNavigation
  }, [controller.preserveWorkspaceForNavigation])
  React.useLayoutEffect(() => {
    const mountedPath = globalThis.location.pathname
    const mountedSession = getSessionSnapshot?.()
    return () => {
      const current = getSessionSnapshot?.()
      const changedSession = Boolean(mountedSession && current && mountedSession.epoch !== current.epoch)
      if (globalThis.location.pathname !== mountedPath || changedSession) preserveWorkspaceRef.current?.()
    }
  }, [getSessionSnapshot])
  const searchPanelRef = React.useRef<SearchResultsPanelHandle | null>(null)
  const isCurrentSession = React.useCallback((started?: { userId: string | null; epoch: number }) => {
    if (!started || !getSessionSnapshot) return true
    const current = getSessionSnapshot()
    return current.epoch === started.epoch && current.userId === started.userId
      && started.userId === (controller.user?.id ?? null)
  }, [controller.user?.id, getSessionSnapshot])
  const wordpressSettingsService = React.useMemo(() => new WordPressSettingsService(supabase), [supabase])
  const apiKeysService = React.useMemo(() => new ApiKeysSettingsService(supabase), [supabase])
  const [wordpressConfigured, setWordpressConfigured] = React.useState(false)

  const [pendingChunkFocus, setPendingChunkFocus] = React.useState<PendingChunkFocus | null>(null)
  const workspaceRef = React.useRef<HTMLDivElement | null>(null)
  const [workspaceWidth, setWorkspaceWidth] = React.useState(0)
  const [splitOpening, setSplitOpening] = React.useState(false)
  const [dropTarget, setDropTarget] = React.useState<string | null>(null)
  const [pendingSplit, setPendingSplit] = React.useState<{ leftTabId: string, rightTabId: string, session?: { userId: string | null, epoch: number } } | null>(null)
  const splitOpeningRef = React.useRef(false)
  const paneFocusPendingRef = React.useRef<string | null>(null)
  const viewScrollsRef = React.useRef(new Map<string, ViewScrollPosition>())
  const viewScrollSurfacesRef = React.useRef(new Map<string, ViewScrollSurface>())

  React.useEffect(() => {
    const clearDropTarget = () => setDropTarget(null)
    window.addEventListener('dragend', clearDropTarget)
    return () => window.removeEventListener('dragend', clearDropTarget)
  }, [])

  React.useEffect(() => {
    try {
      if (window.localStorage.getItem("everfreenote:note-list-layout") === "grid") {
        // Restore the preference after hydration to keep the server and client markup consistent.
        setNoteListLayout("grid")
      }
    } catch { /* Local storage can be unavailable in private browsing. */ }
  }, [])

  const handleChangeNoteListLayout = React.useCallback((layout: NoteListLayout) => {
    setNoteListLayout(layout)
    try { window.localStorage.setItem("everfreenote:note-list-layout", layout) } catch { /* Keep the choice for this session. */ }
  }, [])

  React.useEffect(() => {
    controller.registerNoteEditorRef(noteEditorRef)
  }, [controller])

  const user = controller.user
  const { data: apiKeysStatus } = useQuery({
    queryKey: ['apiKeysStatus', user?.id],
    queryFn: () => apiKeysService.getStatus(),
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(user?.id),
  })
  const hasGeminiApiKey = apiKeysStatus?.gemini?.configured ?? false

  const {
    notesDisplayed,
    notesTotal,
    selectionMode,
    selectedCount,
    bulkDeleting,
    enterSelectionMode,
    exitSelectionMode,
    selectAllVisible,
    deleteSelectedNotes,
    filterByTag,
    handleClearTagFilter,
    handleCreateNote,
    handleSignOut,
    syncStateReady = true,
    storageReadError = false,
    legacyUnverifiedCount = 0,
    unqueuedLocalCount = 0,
    unavailableRemoteEdits = false,
    legacyClaimBlocked = false,
    localCleanupCount = 0,
    retryLocalDeletion,
    restoredNoteCheck = 'idle',
    retryRestoredNoteCheck,
    retryLocalVerification,
    pendingCount,
    failedCount,
    isOffline,
    selectedNote,
    isEditing,
    notePaneVisible,
    tabs = [],
    activeTabId = '',
    split = null,
    setSplit,
    addTab,
    activateTab,
    closeTab,
    handleTabViewSessionChange,
    registerWorkspaceViewCapture,
    canAddTab = true,
    workspaceHydrated = true,
    hasUnconfirmedWorkspaceChanges,
    prepareTagManagement,
    handleSelectNote,
    hideNotePane,
    isSearchPanelOpen,
    setIsSearchPanelOpen,
    activeMainView,
    setActiveMainView,
    handleRenameTag,
    handleDeleteTag,
    notes,
    notesQuery,
    tagManagementBlockReason,
    checkTagCoverage,
    loadMoreTagNotes,
    checkingTagCoverage,
    tagMutationInProgress,
    tagCoverageNotice,
  } = controller

  const tabsRef = React.useRef(tabs)
  const activeTabIdRef = React.useRef(activeTabId)
  React.useLayoutEffect(() => { tabsRef.current = tabs }, [tabs])
  React.useLayoutEffect(() => { activeTabIdRef.current = activeTabId }, [activeTabId])
  React.useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (tabs.some(tab => tab.saveState !== 'saved') || hasUnconfirmedWorkspaceChanges?.() || noteEditorRef.current?.hasUnconfirmedChanges?.()) {
        event.preventDefault()
      }
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [hasUnconfirmedWorkspaceChanges, tabs])
  const registerViewScrollSurface = React.useCallback<RegisterViewScrollSurface>((tabId, noteId, node, cancelPending) => {
    const surface = { noteId, node, cancelPending, session: getSessionSnapshot?.() }
    viewScrollSurfacesRef.current.set(tabId, surface)
    return () => {
      cancelPending()
      if (viewScrollSurfacesRef.current.get(tabId) !== surface) return
      const tab = tabsRef.current.find(item => item.id === tabId)
      const editing = tab?.mode === "editing"
      if (tab && tab.noteId === noteId && !editing && isCurrentSession(surface.session) && isVisibleScrollSurface(node)) {
        const scrollTop = node.scrollTop
        viewScrollsRef.current.set(tabId, { noteId, scrollTop, session: surface.session })
        if (scrollTop !== tab.view.scrollTop) handleTabViewSessionChange?.(tabId, noteId, { scrollTop })
      }
      viewScrollSurfacesRef.current.delete(tabId)
    }
  }, [getSessionSnapshot, handleTabViewSessionChange, isCurrentSession])
  const recordViewScroll = React.useCallback((tabId: string, noteId: string | null, scrollTop: number, node: HTMLElement) => {
    const surface = viewScrollSurfacesRef.current.get(tabId)
    const tab = tabsRef.current.find(item => item.id === tabId)
    if (!surface || surface.node !== node || surface.noteId !== noteId || tab?.noteId !== noteId || !isCurrentSession(surface.session) || !isVisibleScrollSurface(node)) return false
    viewScrollsRef.current.set(tabId, { noteId, scrollTop, session: surface.session })
    return true
  }, [isCurrentSession])
  const captureViewScrolls = React.useCallback(() => {
    for (const tab of tabsRef.current) {
      const editing = tab.mode === "editing"
      if (editing) continue
      const surface = viewScrollSurfacesRef.current.get(tab.id)
      if (surface?.noteId === tab.noteId && isCurrentSession(surface.session)) {
        // A browser may deliver its scroll event after the user switches panes.
        // Cancel older debounced events and read the live, visible surface.
        surface.cancelPending()
        if (isVisibleScrollSurface(surface.node)) {
          viewScrollsRef.current.set(tab.id, { noteId: tab.noteId, scrollTop: surface.node.scrollTop, session: surface.session })
        }
      }
      const view = viewScrollsRef.current.get(tab.id)
      // A tab may have been reused for a different note since its last scroll.
      // The active editor captures its own (potentially newer) position.
      if (view && view.noteId === tab.noteId && isCurrentSession(view.session) && view.scrollTop !== tab.view.scrollTop) {
        handleTabViewSessionChange?.(tab.id, tab.noteId, { scrollTop: view.scrollTop })
      }
    }
  }, [handleTabViewSessionChange, isCurrentSession])

  React.useEffect(() => {
    registerWorkspaceViewCapture?.(captureViewScrolls)
    return () => registerWorkspaceViewCapture?.(null)
  }, [captureViewScrolls, registerWorkspaceViewCapture])

  const wasSplitEnabled = React.useRef(splitEnabled)
  React.useLayoutEffect(() => {
    if (wasSplitEnabled.current && !splitEnabled) captureViewScrolls()
    wasSplitEnabled.current = splitEnabled
  }, [captureViewScrolls, splitEnabled])

  React.useEffect(() => {
    const workspace = workspaceRef.current
    if (!workspace) return
    const measure = () => {
      captureViewScrolls()
      setWorkspaceWidth(workspace.getBoundingClientRect().width)
    }
    measure()
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure)
      return () => window.removeEventListener("resize", measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(workspace)
    return () => observer.disconnect()
  }, [activeMainView, captureViewScrolls])

  // Creating an empty tab is asynchronous because it first flushes the old
  // editor. Resolve its identity only after the workspace state has committed.
  React.useEffect(() => {
    if (!pendingSplit) return
    if (!splitEnabled || !workspaceHydrated || !isCurrentSession(pendingSplit.session)) {
      setPendingSplit(null)
      return
    }
    if (!tabs.some((tab) => tab.id === pendingSplit.leftTabId)) {
      setPendingSplit(null)
      return
    }
    if (!tabs.some((tab) => tab.id === pendingSplit.rightTabId)) return
    setSplit?.({ leftTabId: pendingSplit.leftTabId, rightTabId: pendingSplit.rightTabId, focusedTabId: pendingSplit.rightTabId })
    setPendingSplit(null)
  }, [isCurrentSession, pendingSplit, setSplit, splitEnabled, tabs, workspaceHydrated])

  // Selecting a third tab replaces the last active pane; selecting either
  // visible tab just transfers focus. Closing a pane returns to one view.
  React.useEffect(() => {
    if (!splitEnabled) return
    setSplit?.((current) => {
      if (!current) return current
      if (!tabs.some((tab) => tab.id === current.leftTabId) || !tabs.some((tab) => tab.id === current.rightTabId)) return null
      if (activeTabId === current.leftTabId || activeTabId === current.rightTabId) {
        return current.focusedTabId === activeTabId ? current : { ...current, focusedTabId: activeTabId }
      }
      return current.focusedTabId === current.leftTabId
        ? { ...current, leftTabId: activeTabId, focusedTabId: activeTabId }
        : { ...current, rightTabId: activeTabId, focusedTabId: activeTabId }
    })
  }, [activeTabId, setSplit, splitEnabled, tabs])

  const handleActivatePane = React.useCallback(async (tabId: string) => {
    if (tabId === activeTabIdRef.current || paneFocusPendingRef.current === tabId) return
    paneFocusPendingRef.current = tabId
    try { await activateTab(tabId) } finally {
      if (paneFocusPendingRef.current === tabId) paneFocusPendingRef.current = null
    }
  }, [activateTab])

  const handleToggleSplit = React.useCallback(async () => {
    if (!splitEnabled || !isSplitEnabled()) return
    if (split) {
      const started = getSessionSnapshot?.()
      if (!(await prepareTagManagement()) || !isCurrentSession(started)) return
      captureViewScrolls()
      setSplit?.(null)
      return
    }
    if (splitOpeningRef.current || pendingSplit || !activeTabId) return
    const started = getSessionSnapshot?.()
    if (!isCurrentSession(started)) return
    const other = tabs.find((tab) => tab.id !== activeTabId && tab.note) ?? tabs.find((tab) => tab.id !== activeTabId)
    if (other) {
      setSplit?.({ leftTabId: activeTabId, rightTabId: other.id, focusedTabId: activeTabId })
      return
    }
    splitOpeningRef.current = true
    setSplitOpening(true)
    try {
      const rightTabId = await addTab(isSplitEnabled)
      if (rightTabId && isSplitEnabled() && isCurrentSession(started)) setPendingSplit({ leftTabId: activeTabId, rightTabId, session: started })
    } finally {
      splitOpeningRef.current = false
      setSplitOpening(false)
    }
  }, [activeTabId, addTab, captureViewScrolls, getSessionSnapshot, isCurrentSession, isSplitEnabled, pendingSplit, prepareTagManagement, setSplit, split, splitEnabled, tabs])

  const checkTagCoverageRef = React.useRef(checkTagCoverage)
  React.useEffect(() => { checkTagCoverageRef.current = checkTagCoverage }, [checkTagCoverage])
  React.useEffect(() => {
    if (activeMainView === 'tags' && user?.id && workspaceHydrated) void checkTagCoverageRef.current?.()
  }, [activeMainView, user?.id, workspaceHydrated])

  const refreshWordPressStatus = React.useCallback(async () => {
    try {
      const status = await wordpressSettingsService.getStatus()
      setWordpressConfigured(status.configured)
    } catch {
      setWordpressConfigured(false)
    }
  }, [wordpressSettingsService])

  React.useEffect(() => {
    void refreshWordPressStatus()
  }, [refreshWordPressStatus, user?.id])

  const handleOpenInContext = React.useCallback(async (noteId: string, charOffset: number, chunkLength: number) => {
    let note = controller.notes.find((n) => n.id === noteId)

    if (!note) {
      // Note not in the current paginated list — fetch it from the DB
      try {
        const { data } = await supabase
          .from('notes')
          .select('id, title, description, tags, created_at, updated_at, user_id')
          .eq('id', noteId)
          .maybeSingle()
        if (!data) return
        note = data as Note
      } catch (error) {
        console.error("Failed to fetch note for open-in-context", { noteId, error })
        return
      }
    }
    if (!note) return  // TypeScript: narrowing lost after await + let reassignment

    const nextPendingChunkFocus = {
      requestId: `${noteId}:${charOffset}:${chunkLength}:${Date.now()}`,
      noteId,
      charOffset,
      chunkLength,
    }
    setPendingChunkFocus(nextPendingChunkFocus)

    if (controller.selectedNote?.id === noteId && controller.isEditing) {
      return
    }

    await controller.handleEditNote(note)
  }, [controller, supabase])

  const showEditor = notePaneVisible ?? !!(selectedNote || isEditing)
  const handleOpenSearchPanel = React.useCallback(async () => {
    if (tagMutationInProgress) return
    if (isMobile && showEditor && !(await hideNotePane())) return
    if (activeMainView !== "notes") {
      setActiveMainView("notes")
    }
    if (isSearchPanelOpen) {
      searchPanelRef.current?.focusInput()
      return
    }
    setIsSearchPanelOpen(true)
  }, [activeMainView, hideNotePane, isMobile, isSearchPanelOpen, setActiveMainView, setIsSearchPanelOpen, showEditor, tagMutationInProgress])

  React.useEffect(() => {
    if (isMobile || isSearchPanelOpen || activeMainView !== "notes" || !showEditor) setFocusMode(false)
  }, [isMobile, isSearchPanelOpen, activeMainView, showEditor])

  React.useEffect(() => {
    if (isMobile || activeMainView !== "notes") return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return
      if (event.key === "Escape") {
        if (focusMode) setFocusMode(false)
        else if (isSearchPanelOpen) setIsSearchPanelOpen(false)
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.code === "KeyK") {
        event.preventDefault()
        setFocusMode(false)
        void handleOpenSearchPanel()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeMainView, focusMode, handleOpenSearchPanel, isMobile, isSearchPanelOpen, setIsSearchPanelOpen])

  const handleSelectMainView = React.useCallback(async (view: "notes" | "tags" | "trash") => {
    if (tagMutationInProgress) return
    if (view === "tags" && controller.prepareTagManagement && !(await controller.prepareTagManagement())) return
    if (showEditor && (isMobile || view !== activeMainView) && !(await hideNotePane())) return
    if (isMobile && view === "notes") {
      setIsSearchPanelOpen(false)
      if (selectionMode) exitSelectionMode()
    }
    setActiveMainView(view)
  }, [activeMainView, controller, exitSelectionMode, hideNotePane, isMobile, selectionMode, setActiveMainView, setIsSearchPanelOpen, showEditor, tagMutationInProgress])


  const handlePendingChunkFocusApplied = React.useCallback((requestId: string) => {
    setPendingChunkFocus((current) => (current?.requestId === requestId ? null : current))
  }, [])

  const handleOpenSettings = React.useCallback(async (destination = "/settings") => {
    if (tagMutationInProgress || !controller.user?.id) return
    const started = getSessionSnapshot?.()
    const notesUiState = await controller.captureSettingsReturnState()
    if (!notesUiState || !isCurrentSession(started)) return

    if (typeof globalThis.location !== "undefined") {
      saveSettingsReturnState({
        returnPath: `${globalThis.location.pathname}${globalThis.location.search}${globalThis.location.hash}`,
        notesUiState,
      }, controller.user.id)
    }

    router.push(destination)
  }, [controller, getSessionSnapshot, isCurrentSession, router, tagMutationInProgress])

  const handleBackFromNote = React.useCallback(async () => {
    const started = getSessionSnapshot?.()
    const settingsReturnPath = controller.user?.id ? readActiveSettingsNoteReturnPath(controller.user.id) : null
    if (settingsReturnPath) {
      if (!(await controller.captureSettingsReturnState()) || !isCurrentSession(started)) return
      consumeActiveSettingsNoteReturnPath(controller.user!.id)
      router.push(settingsReturnPath)
      return
    }
    await handleSelectNote(null)
  }, [controller, getSessionSnapshot, handleSelectNote, isCurrentSession, router])

  useAppBackHandler(APP_BACK_PRIORITY.navigation, async () => {
    if (tagMutationInProgress) return true
    if (isMobile && showEditor) await handleBackFromNote()
    else if (isSearchPanelOpen) setIsSearchPanelOpen(false)
    else if (selectionMode) exitSelectionMode()
    else if (showEditor) await handleBackFromNote()
    else if (activeMainView !== "notes") setActiveMainView("notes")
    else return false
    return true
  })

  const handleSelectTagFromTagsPage = React.useCallback((tag: string) => {
    if (tagMutationInProgress) return
    // A tag chosen from the tag browser represents all notes with that tag,
    // rather than the intersection with an earlier unrelated search.
    if (isMobile) controller.handleSearch("")
    controller.handleTagClick(tag).catch(() => undefined)
    setIsSearchPanelOpen(true)
    setActiveMainView("notes")
  }, [controller, isMobile, setActiveMainView, setIsSearchPanelOpen, tagMutationInProgress])

  // Derive the next pair during the same render as a tab switch, so the
  // editor never disappears while the reconciliation effect catches up.
  let displayedSplit = splitEnabled ? split : null
  if (displayedSplit && (!tabs.some((tab) => tab.id === displayedSplit!.leftTabId) || !tabs.some((tab) => tab.id === displayedSplit!.rightTabId))) {
    displayedSplit = null
  } else if (displayedSplit && activeTabId !== displayedSplit.leftTabId && activeTabId !== displayedSplit.rightTabId) {
    displayedSplit = displayedSplit.focusedTabId === displayedSplit.leftTabId
      ? { ...displayedSplit, leftTabId: activeTabId, focusedTabId: activeTabId }
      : { ...displayedSplit, rightTabId: activeTabId, focusedTabId: activeTabId }
  }
  const showBothPanes = Boolean(displayedSplit && !isMobile && workspaceWidth >= MIN_SPLIT_WORKSPACE_WIDTH)
  // A preference change can arrive from another browser tab during typing.
  // Keep paired sessions mounted while presenting only the focused one.
  const retainedSplit = !splitEnabled && split
    && (activeTabId === split.leftTabId || activeTabId === split.rightTabId)
    && tabs.some(tab => tab.id === split.leftTabId) && tabs.some(tab => tab.id === split.rightTabId) ? split : null
  const mountedSplit = displayedSplit ?? retainedSplit
  const paneIds = mountedSplit ? [mountedSplit.leftTabId, mountedSplit.rightTabId] : [activeTabId]

  return (
    <NoteDragProvider ownerId={user?.id ?? null} enabled={showBothPanes} tabsEnabled={!isMobile}>
    <MobileWorkspace
      viewKey={`${activeMainView}:${activeTabId}:${selectedNote?.id ?? "list"}:${isEditing}:${isSearchPanelOpen}`}
      className="flex h-[100dvh] max-h-[100dvh] min-h-[100svh] bg-muted/20 overflow-hidden relative"
      data-focus={focusMode}
      data-testid="notes-shell"
    >
      {/* Main Navigation Rail (Desktop Dock & Mobile Bottom Bar) */}
      <NavRail
        activeView={activeMainView}
        searchActive={isMobile && isSearchPanelOpen && activeMainView === "notes" && !showEditor}
        onSelectView={(view) => {
          if (view === "settings") {
            void handleOpenSettings()
          } else {
            void handleSelectMainView(view)
          }
        }}
        onOpenSearch={() => void handleOpenSearchPanel()}
        onOpenSettings={() => void handleOpenSettings()}
      />

      {activeMainView === "trash" ? (
        <TrashPage
          key={user?.id}
          isOffline={isOffline}
          loadPending={controller.loadPendingTrash}
          onChanged={refreshAfterTrash}
          refreshToken={trashRevision}
          noteListLayout={noteListLayout}
          onChangeNoteListLayout={handleChangeNoteListLayout}
          onOpenSettings={() => void handleOpenSettings()}
          onSignOut={handleSignOut}
        />
      ) : activeMainView === "tags" ? (
        <main className="flex-1 flex min-h-0 flex-col h-full overflow-hidden">
          <DeviceSyncStatus isOffline={isOffline} pendingCount={pendingCount} failedCount={failedCount} syncStateReady={syncStateReady} storageReadError={storageReadError} legacyUnverifiedCount={legacyUnverifiedCount} unqueuedLocalCount={unqueuedLocalCount} unavailableRemoteEdits={unavailableRemoteEdits} legacyClaimBlocked={legacyClaimBlocked} localCleanupCount={localCleanupCount} onRetryLocalDeletion={() => void retryLocalDeletion?.()} restoredNoteCheck={restoredNoteCheck} onRetryRestoredNoteCheck={retryRestoredNoteCheck} onRetryLocalVerification={() => void retryLocalVerification?.()} />
          <TagsPage
            notes={notes}
            onSelectTag={handleSelectTagFromTagsPage}
            onRenameTag={handleRenameTag}
            onDeleteTag={handleDeleteTag}
            managementBlockReason={tagManagementBlockReason}
            managementNotice={tagCoverageNotice}
            checkingNotes={checkingTagCoverage}
            loadingMoreNotes={notesQuery.isFetchingNextPage}
            onCheckNotes={!isOffline && checkTagCoverage ? () => void checkTagCoverage() : undefined}
            onLoadMoreNotes={!isOffline && notesQuery.hasNextPage && loadMoreTagNotes ? () => void loadMoreTagNotes() : undefined}
          />
        </main>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <DeviceSyncStatus isOffline={isOffline} pendingCount={pendingCount} failedCount={failedCount} syncStateReady={syncStateReady} storageReadError={storageReadError} legacyUnverifiedCount={legacyUnverifiedCount} unqueuedLocalCount={unqueuedLocalCount} unavailableRemoteEdits={unavailableRemoteEdits} legacyClaimBlocked={legacyClaimBlocked} localCleanupCount={localCleanupCount} onRetryLocalDeletion={() => void retryLocalDeletion?.()} restoredNoteCheck={restoredNoteCheck} onRetryRestoredNoteCheck={retryRestoredNoteCheck} onRetryLocalVerification={() => void retryLocalVerification?.()} />
          <div className="relative flex min-h-0 flex-1 flex-col">
          <MobileNotesTabMenu
            tabs={tabs}
            activeTabId={activeTabId}
            showActiveTabTitle={showEditor}
            addTabDisabled={!workspaceHydrated || !canAddTab || splitOpening || Boolean(pendingSplit)}
            addTabCapacityPending={!workspaceHydrated}
            maximumTabCount={MAX_NOTE_WORKSPACE_TABS}
            onAddTab={() => void addTab?.()}
            onActivateTab={(tabId) => void activateTab?.(tabId)}
            onCloseTab={(tabId) => void closeTab?.(tabId)}
          />
          <div className="flex min-h-0 min-w-0 flex-1">
            <Sidebar
              user={user!}
              filterByTag={filterByTag}
              notesDisplayed={notesDisplayed}
              notesTotal={notesTotal}
              pendingCount={pendingCount}
              failedCount={failedCount}
              syncStateReady={syncStateReady}
              storageReadError={storageReadError}
              legacyUnverifiedCount={legacyUnverifiedCount}
              unqueuedLocalCount={unqueuedLocalCount}
              unavailableRemoteEdits={unavailableRemoteEdits}
              legacyClaimBlocked={legacyClaimBlocked}
              localCleanupCount={localCleanupCount}
              restoredNoteCheck={restoredNoteCheck}
              isOffline={isOffline}
              selectionMode={selectionMode}
              selectedCount={selectedCount}
              bulkDeleting={bulkDeleting}
              onEnterSelectionMode={enterSelectionMode}
              onExitSelectionMode={exitSelectionMode}
              onSelectAll={selectAllVisible}
              onBulkDelete={deleteSelectedNotes}
              onClearTagFilter={handleClearTagFilter}
              onOpenSettings={() => void handleOpenSettings()}
              onCreateNote={() => void handleCreateNote()}
              createNoteDestination={showBothPanes ? (activeTabId === displayedSplit?.leftTabId ? "left" : "right") : undefined}
              onSignOut={handleSignOut}
              noteListLayout={noteListLayout}
              onChangeNoteListLayout={handleChangeNoteListLayout}
              onOpenSearch={() => void handleOpenSearchPanel()}
              className={isSearchPanelOpen ? "hidden md:hidden" : showEditor ? "hidden md:flex" : "w-full"}
              data-testid="sidebar-container"
            >
              <ListPane controller={controller} layout={noteListLayout} />
            </Sidebar>

            {isSearchPanelOpen && (
              <SearchResultsPanel
                ref={searchPanelRef}
                controller={controller}
                hasGeminiApiKey={hasGeminiApiKey}
                onOpenInContext={handleOpenInContext}
                onOpenAIIndex={() => void handleOpenSettings("/settings?tab=ai-index")}
                onClose={() => setIsSearchPanelOpen(false)}
                className={cn(showEditor ? "hidden md:flex" : "w-full min-w-[300px] md:min-w-0")}
              />
            )}

            <main
              className={cn(
                "flex-1 flex min-h-0 min-w-0 flex-col h-full overflow-hidden",
                !showEditor ? "hidden md:flex" : "w-full"
              )}
              data-note-workspace
              data-testid="editor-container"
            >
              <NotesTabStrip
                focusMode={focusMode}
                onToggleFocus={showEditor ? () => setFocusMode(current => !current) : undefined}
                tabs={tabs}
                activeTabId={activeTabId}
                addTabDisabled={!workspaceHydrated || !canAddTab || splitOpening || Boolean(pendingSplit)}
                addTabCapacityPending={!workspaceHydrated}
                maximumTabCount={MAX_NOTE_WORKSPACE_TABS}
                onAddTab={() => void addTab?.()}
                onActivateTab={(tabId) => void activateTab?.(tabId)}
                onReorderTab={controller.reorderTab}
                onCloseTab={(tabId) => void closeTab?.(tabId)}
                onToggleSplit={splitEnabled ? () => void handleToggleSplit() : undefined}
                splitView={Boolean(splitEnabled && split)}
                splitDisabled={splitOpening || Boolean(pendingSplit) || (!split && (!workspaceHydrated || (!canAddTab && tabs.length < 2)))}
              />
              {displayedSplit && !showBothPanes && !isMobile && (
                <div className="border-b border-border/50 bg-muted/20 px-4 py-2 text-xs text-muted-foreground" role="status">
                  Enlarge the workspace to show both notes.
                </div>
              )}
              <div ref={workspaceRef} className="flex-1 min-h-0 min-w-0 flex">
                {paneIds.map((tabId, index) => {
                  const tab = tabs.find((item) => item.id === tabId)
                  const active = tabId === activeTabId
                  const label = index === 0 ? "left" : "right"
                  const Pane = controller.paneSaveServices && tab ? WorkspaceEditorPane : EditorPane
                  return (
                    <section
                      key={tabId}
                      aria-label={displayedSplit ? `${label === "left" ? "Left" : "Right"} note pane` : undefined}
                      data-testid={displayedSplit ? `split-pane-${label}` : undefined}
                      data-split-pane={displayedSplit ? label : undefined}
                      data-active-pane={active ? "true" : undefined}
                      data-drop-target={dropTarget === tabId ? "true" : undefined}
                      onDragOverCapture={event => {
                        if (!showBothPanes || !isNoteDrag(event.dataTransfer)) return
                        event.preventDefault()
                        event.stopPropagation()
                        event.dataTransfer.dropEffect = event.dataTransfer.effectAllowed === "move" ? "move" : "copy"
                        setDropTarget(tabId)
                      }}
                      onDragLeave={event => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(current => current === tabId ? null : current)
                      }}
                      onDropCapture={event => {
                        if (!showBothPanes || !isNoteDrag(event.dataTransfer)) return
                        event.preventDefault()
                        event.stopPropagation()
                        setDropTarget(null)
                        const payload = user && readNoteDrag(event.dataTransfer, user.id)
                        if (payload) void controller.openDraggedNoteInPane(payload, tabId)
                      }}
                      tabIndex={displayedSplit ? 0 : -1}
                      onClickCapture={() => {
                        if (displayedSplit) void handleActivatePane(tabId)
                      }}
                      onFocusCapture={(event) => {
                        if (displayedSplit && !event.currentTarget.contains(event.relatedTarget as Node | null)) void handleActivatePane(tabId)
                      }}
                      className={cn("relative flex min-h-0 min-w-0 flex-1 flex-col", displayedSplit && index === 1 && showBothPanes && "border-l border-border", !showBothPanes && !active && "hidden")}
                    >
                      {dropTarget === tabId && (
                        <div className="pointer-events-none absolute inset-1 z-50 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/5">
                          <span className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-sm">Open note in {label} pane</span>
                        </div>
                      )}
                      {
                        displayedSplit && tab && !tab.note && tab.mode !== "editing" ? <SplitEmptyPane /> : (
                          <Pane
                            controller={controller}
                            tab={tab}
                            visible={showBothPanes || active}
                            onBack={() => { void handleBackFromNote().catch(() => undefined) }}
                            noteEditorRef={noteEditorRef}
                            wordpressConfigured={wordpressConfigured}
                            pendingChunkFocus={pendingChunkFocus}
                            onPendingChunkFocusApplied={handlePendingChunkFocusApplied}
                            onReaderScroll={(scrollTop, node) => recordViewScroll(tabId, tab?.noteId ?? null, scrollTop, node)}
                            registerViewScrollSurface={registerViewScrollSurface}
                          />
                        )
                      }
                    </section>
                  )
                })}
              </div>
            </main>
          </div>
          </div>
        </div>
      )}

      <DeleteNoteDialog controller={controller} />
      <DiscardFailedSaveDialog controller={controller} />
      <SignOutGuardDialog phase={controller.signOutPhase ?? 'idle'}
        pendingSave={controller.hasPendingWorkspaceWrites}
        onCancel={controller.cancelSignOut ?? (() => {})}
        onDiscard={() => void controller.discardAndSignOut?.()} />
    </MobileWorkspace>
    </NoteDragProvider>
  )
}


function ListPane({ controller, layout }: { controller: NoteAppController; layout: NoteListLayout }) {
  const {
    notes,
    notesQuery,
    selectedNote,
    handleSelectNote,
    selectionMode,
    selectedNoteIds,
    toggleNoteSelection,
    handleTagClick,
  } = controller

  // The local overlay may contain only the last edited note, not a complete page.
  const displayNotes = notesQuery.isLoading && !controller.isOffline ? [] : notes

  return (
    <PullToRefresh onRefresh={controller.refreshNotes}>
      <NoteList
        layout={layout}
        notes={displayNotes as NoteRecord[]}
        isLoading={notesQuery.isLoading}
        selectedNoteId={selectedNote?.id}
        selectionMode={selectionMode}
        selectedIds={selectedNoteIds}
        onToggleSelect={(note) => toggleNoteSelection(note.id)}
        onSelectNote={(note) => handleSelectNote(note)}
        onDeleteNote={controller.handleDeleteNote}
        onTagClick={handleTagClick}
        onLoadMore={() => notesQuery.fetchNextPage()}
        hasMore={notesQuery.hasNextPage}
        isFetchingNextPage={notesQuery.isFetchingNextPage}
      />
    </PullToRefresh>
  )
}

function WorkspaceEditorPane(props: React.ComponentProps<typeof EditorPane>) {
  const tab = props.tab ?? props.controller.activeTab
  const controller = useNotePaneSession(tab, props.controller)
  const editorRef = React.useRef<NoteEditorHandle | null>(null)
  const focused = tab.id === props.controller.activeTabId
  const register = props.controller.registerPaneEditorRef
  React.useLayoutEffect(() => {
    register(tab.id, editorRef)
    return () => register(tab.id, null)
  }, [register, tab.id])
  React.useImperativeHandle<NoteEditorHandle | null, NoteEditorHandle | null>(focused ? props.noteEditorRef : undefined, () => editorRef.current)
  return <EditorPane {...props} controller={controller} noteEditorRef={editorRef} focused={focused} />
}

function EditorPane({
  controller,
  tab,
  visible,
  focused = true,
  onBack,
  noteEditorRef,
  wordpressConfigured,
  pendingChunkFocus,
  onPendingChunkFocusApplied,
  onReaderScroll,
  registerViewScrollSurface,
}: {
  controller: NoteAppController
  tab?: NoteWorkspaceTab
  visible: boolean
  focused?: boolean
  onBack: () => void
  noteEditorRef: React.RefObject<NoteEditorHandle | null>
  wordpressConfigured: boolean
  pendingChunkFocus: PendingChunkFocus | null
  onPendingChunkFocusApplied: (requestId: string) => void
  onReaderScroll: (scrollTop: number, node: HTMLElement) => boolean | void
  registerViewScrollSurface: RegisterViewScrollSurface
}) {
  const {
    saving,
    autoSaving,
    lastSavedAt,
    handleSaveNote,
    handleReadNote,
    handleEditNote,
    handleDeleteNote,
    handleRemoveTagFromNote,
    notes,
  } = controller
  const activeTab = tab ?? controller.activeTab
  const activeTabId = activeTab.id
  const isEditing = controller.isEditing
  const selectedNote = controller.selectedNote
  const noteVersions = controller.noteVersions
  const versionHistory = focused && selectedNote && noteVersions ? {
    restoreBlockedReason: noteVersions.blockedReason(activeTabId, selectedNote.id),
    onRestore: (version: number, expectedVersion: number) => noteVersions.restore(activeTabId, selectedNote.id, version, expectedVersion),
  } : undefined

  const { user, getSessionSnapshot } = useSupabase()
  const allTagsQuery = useAllTagsQuery({ userId: user?.id, enabled: !!user })

  const availableTags = React.useMemo(() => {
    if (allTagsQuery.data?.tags && allTagsQuery.data.tags.length > 0) {
      return allTagsQuery.data.tags
    }
    const collected = notes.flatMap((note) => note.tags ?? [])
    return normalizeTagList(collected)
  }, [allTagsQuery.data, notes])

  const tagCounts = React.useMemo(() => {
    if (allTagsQuery.data?.counts && Object.keys(allTagsQuery.data.counts).length > 0) {
      return allTagsQuery.data.counts
    }
    const counts: Record<string, number> = {}
    for (const note of notes) {
      if (!note.tags) continue
      const seenInNote = new Set<string>()
      for (const rawTag of note.tags) {
        if (typeof rawTag !== 'string') continue
        const tag = normalizeTag(rawTag)
        if (tag && !seenInNote.has(tag)) {
          seenInNote.add(tag)
          counts[tag] = (counts[tag] || 0) + 1
        }
      }
    }
    return counts
  }, [allTagsQuery.data, notes])

  // The editor treats its initial* props as an external snapshot and
  // reconciles them against local typing. The live tab draft echoes every
  // keystroke back through the controller, so it must be frozen per editor
  // session (tab + note + mode) — otherwise the echo is acknowledged as an
  // external refresh and the pending autosave is cancelled before it runs.
  const sessionDraft = React.useMemo(
    () => activeTab.draft,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- session identity only; the live draft must not retrigger
    [activeTabId, activeTab.noteId, activeTab.mode],
  )

  if (!selectedNote && !isEditing) {
    return <EmptyState />
  }

  if (isEditing) {
    return (
      <NoteEditor
        ref={noteEditorRef}
        key={`workspace-tab-${activeTabId}`}
        noteId={selectedNote?.id}
        initialTitle={sessionDraft.title}
        initialDescription={sessionDraft.description}
        initialTags={sessionDraft.tags}
        initialSession={{ draft: sessionDraft, view: activeTab.view }}
        onDraftChange={controller.handleDraftChange}
        onViewSessionChange={controller.handleViewSessionChange}
        availableTags={availableTags}
        tagCounts={tagCounts}
        isSaving={saving}
        onSave={handleSaveNote}
        onRead={handleReadNote}
        onAutoSave={controller.handleAutoSave}
        getSessionSnapshot={getSessionSnapshot}
        isAutoSaving={autoSaving}
        lastSavedAt={lastSavedAt}
        wordpressConfigured={wordpressConfigured}
        versionHistory={versionHistory}
        onDelete={selectedNote ? () => handleDeleteNote(selectedNote) : undefined}
        onBack={onBack}
        pendingChunkFocus={pendingChunkFocus}
        onPendingChunkFocusApplied={onPendingChunkFocusApplied}
      />
    )
  }

  if (selectedNote) {
    return (
      <NoteView
        key={`workspace-tab-${activeTabId}-note-${selectedNote.id}`}
        note={selectedNote}
        onEdit={() => void handleEditNote(selectedNote)}
        onDelete={() => handleDeleteNote(selectedNote)}
        onTagClick={controller.handleTagClick}
        onRemoveTag={(tag) => handleRemoveTagFromNote(selectedNote.id, tag)}
        onBack={onBack}
        wordpressConfigured={wordpressConfigured}
        versionHistory={versionHistory}
        initialScrollTop={activeTab.view.scrollTop}
        onRefresh={focused ? controller.refreshSelectedNote : undefined}
        visible={visible}
        preview={!focused}
        onViewSessionChange={(view) => controller.handleTabViewSessionChange(activeTabId, activeTab.noteId, view)}
        onViewScrollCapture={onReaderScroll}
        viewTabId={activeTabId}
        registerViewScrollSurface={registerViewScrollSurface}
      />
    )
  }

  return (
    <div className="flex-1 flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
    </div>
  )
}

/**
 * Closing a tab with unsaved edits confirms before discarding them.
 */
function DiscardFailedSaveDialog({ controller }: { controller: NoteAppController }) {
  const { tabPendingClose, confirmCloseTab, cancelCloseTab } = controller

  return (
    <AlertDialog
      open={Boolean(tabPendingClose)}
      onOpenChange={(open) => {
        if (!open) cancelCloseTab?.()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
          <AlertDialogDescription>
            &quot;{tabPendingClose?.label}&quot; has unsaved changes. Closing this tab discards them.
            {tabPendingClose && controller.hasPendingWritesForTab?.(tabPendingClose.tabId) && ' A save has already started and may still finish; changes it saves will remain.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-cy="discard-failed-save-cancel">Keep editing</AlertDialogCancel>
          <AlertDialogAction
            data-cy="discard-failed-save-confirm"
            onClick={() => void confirmCloseTab?.()}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Discard and close
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function DeleteNoteDialog({ controller }: { controller: NoteAppController }) {
  const {
    deleteDialogOpen,
    setDeleteDialogOpen,
    confirmDeleteNote,
    noteToDelete,
  } = controller
  const [deleting, setDeleting] = React.useState(false)
  const deletingRef = React.useRef(false)

  const handleConfirm = async () => {
    if (deletingRef.current) return
    deletingRef.current = true
    setDeleting(true)
    try {
      await confirmDeleteNote()
    } finally {
      deletingRef.current = false
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={deleteDialogOpen} onOpenChange={(open) => {
      if (!deletingRef.current) setDeleteDialogOpen(open)
    }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Note</AlertDialogTitle>
          <AlertDialogDescription>
            Move &quot;{noteToDelete?.title}&quot; to Trash? You can restore it for 30 days before it is permanently deleted.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={(event) => {
            event.preventDefault()
            void handleConfirm()
          }} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {deleting ? 'Deleting...' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
