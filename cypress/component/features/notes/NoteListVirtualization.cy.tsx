import React from 'react'
import '../../../../app/globals.css'
import { NoteList } from '../../../../ui/web/components/features/notes/NoteList'
import type { Note } from '../../../../core/types/domain'

const generateNotes = (count: number): Note[] => {
  return Array.from({ length: count }, (_, i) => ({
    id: `${i}`,
    title: `Note ${i}`,
    description: `Description ${i}`,
    tags: [],
    created_at: '2023-01-01T00:00:00Z',
    updated_at: '2023-01-01T00:00:00Z',
    user_id: 'u1'
  }))
}

describe('NoteList Virtualization', () => {
  const getBaseProps = () => ({
    isLoading: false,
    onSelectNote: cy.stub(),
    onToggleSelect: cy.stub(),
    onTagClick: cy.stub(),
    onLoadMore: cy.stub(),
    hasMore: false,
    isFetchingNextPage: false,
    ftsQuery: '',
    ftsLoading: false,
    showFTSResults: false,
    ftsHasMore: false,
    ftsLoadingMore: false,
    onLoadMoreFts: cy.stub(),
    onSearchResultClick: cy.stub(),
  })

  it('renders only visible items for large lists', () => {
    const notes = generateNotes(100)
    
    // We pass explicit height/width to NoteList to bypass AutoSizer in tests
    // This ensures we are testing the virtualization logic, not AutoSizer's behavior in Cypress
    cy.mount(
      <div data-compact>
        <div className="notes-sidebar-list">
          <NoteList {...getBaseProps()} notes={notes} height={500} width={500} />
        </div>
      </div>
    )

    // Check that we have the first note
    cy.contains('Note 0').should('be.visible')
    
    // Check that we DON'T have the last note (it shouldn't be rendered yet)
    cy.contains('Note 99').should('not.exist')
    
    // Verify DOM node count. 
    // Assuming row height is around 50-100px, 500px height should render ~5-10 items + overscan (5).
    // So we expect < 20 items.
    cy.get('[data-testid="note-card"]').should('have.length.lt', 20)
  })

  it('renders new items on scroll', () => {
    const notes = generateNotes(100)
    
    cy.mount(
      <div data-compact>
        <div className="notes-sidebar-list">
          <NoteList {...getBaseProps()} notes={notes} height={500} width={500} />
        </div>
      </div>
    )

    cy.contains('Note 0').should('be.visible')
    cy.contains('Note 99').should('not.exist')

    // react-window replaces estimated offsets after it measures the first rows.
    // Scrolling against the estimate can leave the viewport one card short.
    cy.get('[role="list"] > [role="listitem"]').should($rows => {
      const first = $rows[0].getBoundingClientRect()
      const second = $rows[1].getBoundingClientRect()
      expect(second.top, 'measured row offset').to.be.closeTo(first.bottom, 1)
    })
    cy.get('[role="list"]').scrollTo('bottom', { duration: 100 })
    cy.contains('Note 99').should('be.visible')
    cy.contains('Note 0').should('not.exist')
  })

  it('virtualizes two-column tiles and loads more near the end', () => {
    cy.viewport(390, 844)
    const props = getBaseProps()
    cy.wrap(props.onLoadMore).as('loadMore')
    cy.mount(
      <div data-compact>
        <div className="notes-sidebar-list">
          <NoteList {...props} notes={generateNotes(101)} layout="grid" hasMore height={500} width={390} />
        </div>
      </div>
    )

    cy.contains('Note 0').should('be.visible')
    cy.contains('Note 100').should('not.exist')
    cy.get('[data-testid="note-card"]').should('have.length.lt', 30)
    cy.get('[role="list"]').scrollTo('bottom', { duration: 100 })
    cy.contains('Note 100').should('be.visible')
    cy.contains('Note 0').should('not.exist')
    cy.get('@loadMore').should('have.been.called')
  })
})
