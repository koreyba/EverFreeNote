import React from 'react'
import type { SupabaseClient, User } from '@supabase/supabase-js'

import { Sidebar } from '../../../../ui/web/components/features/notes/Sidebar'
import { SupabaseTestProvider } from '../../../../ui/web/providers/SupabaseProvider'

describe('Sidebar Component', () => {
  const mockUser: User = {
    id: 'user1',
    email: 'test@example.com',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: new Date().toISOString(),
  }

  const createSelectionProps = () => ({
    notesDisplayed: 0,
    notesTotal: 0,
    selectionMode: false,
    selectedCount: 0,
    bulkDeleting: false,
    isOffline: false,
    onEnterSelectionMode: cy.stub(),
    onExitSelectionMode: cy.stub(),
    onSelectAll: cy.stub(),
    onClearSelection: cy.stub(),
    onBulkDelete: cy.stub(),
  })

  const createMockSupabase = (user: User | null) => {
    return {
      auth: {
        getUser: cy.stub().resolves({ data: { user } }),
        signOut: cy.stub().resolves({ error: null }),
      },
      storage: {
        from: cy.stub().returns({
          upload: cy.stub().resolves({ data: { path: '' }, error: null }),
          getPublicUrl: cy.stub().returns({ data: { publicUrl: 'https://example.com' }, error: null }),
        }),
      },
    } as unknown as SupabaseClient
  }

  const wrapWithProvider = (node: React.ReactNode, user: User | null = mockUser) => (
    <SupabaseTestProvider supabase={createMockSupabase(user)} user={user}>
      {node}
    </SupabaseTestProvider>
  )

  const createBaseProps = () => ({
    user: mockUser,
    filterByTag: null,
    onOpenSearch: cy.stub(),
    onOpenSettings: cy.stub(),
    onClearTagFilter: cy.stub(),
    onCreateNote: cy.stub(),
    onSignOut: cy.stub(),
    ...createSelectionProps(),
    children: <div data-testid="note-list">Note List Content</div>,
  })

  it('renders correctly', () => {
    cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} />))

    cy.contains('EverFreeNote').should('be.visible')
    cy.contains('test@example.com').should('be.visible')
    cy.contains('New Note').should('be.visible')
    cy.get('[title="0 of 0 notes"]').should('be.visible')
    cy.get('[data-testid="note-list"]').should('be.visible')
  })

  it('shows provided displayed/total counts', () => {
    cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} notesDisplayed={5} notesTotal={12} />))

    cy.get('[title="5 of 12 notes"]').should('be.visible')
  })

  it('does not render legacy Select Notes button when selection mode is off', () => {
    cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} selectionMode={false} />))

    cy.contains('Select Notes').should('not.exist')
    cy.contains('Select all').should('not.exist')
    cy.contains(/^Delete \(\d+\)$/).should('not.exist')
  })

  it('shows only the known displayed count when the total is unavailable', () => {
    cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} notesDisplayed={5} notesTotal={undefined} />))

    cy.get('[title="5 notes shown"]').should('be.visible')
  })

  it('opens search panel when trigger is clicked', () => {
    const onOpenSearch = cy.spy().as('onOpenSearch')
    cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} onOpenSearch={onOpenSearch} />))

    cy.contains('Search notes').click()
    cy.get('@onOpenSearch').should('have.been.calledOnce')
  })

  it('renders search trigger as focusable button for keyboard accessibility', () => {
    const onOpenSearch = cy.stub().as('onOpenSearch')
    cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} onOpenSearch={onOpenSearch} />))

    cy.get('[data-testid="sidebar-search-trigger"]')
      .should('have.prop', 'tagName', 'BUTTON')
      .focus()
      .should('have.focus')
    cy.get('@onOpenSearch').should('not.have.been.called')
  })

  it('keeps static search hint when tag filter is active', () => {
    const onClearTagFilter = cy.spy().as('onClearTagFilter')
    cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} filterByTag="work" onClearTagFilter={onClearTagFilter} />))

    cy.contains('Search notes').should('be.visible')
    cy.contains('Search in "work" notes...').should('not.exist')
    cy.get('@onClearTagFilter').should('not.have.been.called')
  })

  it('handles primary actions', () => {
    const onCreateNote = cy.spy().as('onCreateNote')
    const onSignOut = cy.spy().as('onSignOut')
    const onOpenSettings = cy.spy().as('onOpenSettings')

    cy.mount(
      wrapWithProvider(
        <Sidebar
          {...createBaseProps()}
          onCreateNote={onCreateNote}
          onSignOut={onSignOut}
          onOpenSettings={onOpenSettings}
        />
      )
    )

    cy.contains('New Note').click()
    cy.get('@onCreateNote').should('have.been.calledOnce')

    cy.get('button[aria-label="Open settings page"]').click()
    cy.get('@onOpenSettings').should('have.been.calledOnce')

    cy.get('[data-cy="sign-out-button"]').click()
    cy.get('@onSignOut').should('have.been.calledOnce')
  })

  it('renders selection actions only in selection mode and confirms before bulk delete', () => {
    const onBulkDelete = cy.spy().as('onBulkDelete')

    cy.mount(
      wrapWithProvider(
        <Sidebar
          {...createBaseProps()}
          selectionMode
          selectedCount={1}
          notesDisplayed={3}
          onBulkDelete={onBulkDelete}
        />
      )
    )

    cy.contains('button', 'Select all').should('be.visible')
    cy.get('[data-testid="selection-mode-delete"][aria-label="Move to Trash"]').click()
    cy.get('@onBulkDelete').should('not.have.been.called')

    cy.contains('Move selected notes to Trash').should('be.visible')
    cy.get('input[placeholder="1"]').clear().type('1')
    cy.get('[role="alertdialog"]')
      .contains('button', /^Delete$/)
      .click({ force: true })

    cy.get('@onBulkDelete').should('have.been.calledOnce')
  })

  describe('Sync Status Indicator', () => {
    it('shows green for a checked empty local queue without claiming remote synchronization', () => {
      cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} isOffline={false} pendingCount={0} failedCount={0} />))

      cy.get('[title="This account on this device: No waiting or failed changes reported"]').should('exist')
        .and('have.class', 'bg-emerald-500')
    })

    it('shows waiting changes for the current account', () => {
      cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} isOffline={false} pendingCount={3} failedCount={0} />))

      cy.get('[title="This account on this device: 3 waiting"]').should('exist')
      cy.get('[title="This account on this device: 3 waiting"]').should('have.class', 'bg-amber-500')
    })

    it('shows failed changes for the current account', () => {
      cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} isOffline={false} pendingCount={0} failedCount={2} />))

      cy.get('[title="This account on this device: 2 failed"]').should('exist')
      cy.get('[title="This account on this device: 2 failed"]').should('have.class', 'bg-destructive')
    })

    it('shows offline mode when isOffline is true', () => {
      cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} isOffline pendingCount={0} failedCount={0} />))

      cy.get('[title="Device: Offline"]').should('exist')
      cy.get('[title="Device: Offline"]').should('have.class', 'bg-amber-500')
    })

    it('reports offline, failed, and waiting changes together', () => {
      cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} isOffline pendingCount={5} failedCount={3} />))

      cy.get('[title="Device: Offline · This account on this device: 3 failed · 5 waiting"]').should('exist')
    })

    it('reports failed and waiting changes together', () => {
      cy.mount(wrapWithProvider(<Sidebar {...createBaseProps()} isOffline={false} pendingCount={5} failedCount={2} />))

      cy.get('[title="This account on this device: 2 failed · 5 waiting"]').should('exist')
    })
  })
})
