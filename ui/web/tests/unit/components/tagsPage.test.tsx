import React from 'react'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { TagsPage } from '@/components/features/tags/TagsPage'

describe('TagsPage Component', () => {
  const mockNotes = [
    { id: '1', tags: ['react', 'javascript', 'ÃÂ·ÃÂ°ÃÂ¼ÃÂµÃ‘â€šÃÂºÃÂ¸'] },
    { id: '2', tags: ['REACT', 'typescript', 'ÃÂ°Ã‘â‚¬Ã‘â€¦ÃÂ¸ÃÂ²'] },
  ]

  const mockOnSelectTag = jest.fn()
  const mockOnRenameTag = jest.fn()
  const mockOnDeleteTag = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      writable: true,
      value: jest.fn(),
    })
  })

  it('renders tag list with counts and total count header', () => {
    render(
      <TagsPage
        notes={mockNotes}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
      />
    )

    expect(screen.getByText('Tag Management')).toBeTruthy()
    expect(screen.getByRole('searchbox', { name: 'Search tags' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'All', pressed: true })).toBeTruthy()
    expect(screen.getByText('react')).toBeTruthy()
    expect(screen.getByText('(2)')).toBeTruthy()
  })

  it('filters tags when searching', () => {
    render(
      <TagsPage
        notes={mockNotes}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
      />
    )

    const searchInput = screen.getByTestId('tags-search-input')
    fireEvent.change(searchInput, { target: { value: 'script' } })

    expect(screen.getByText('javascript')).toBeTruthy()
    expect(screen.getByText('typescript')).toBeTruthy()
    expect(screen.queryByText('ÃÂ°Ã‘â‚¬Ã‘â€¦ÃÂ¸ÃÂ²')).toBeNull()
  })

  it('clears the tag search and restores all tags', () => {
    render(
      <TagsPage
        notes={mockNotes}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
      />
    )

    const searchInput = screen.getByTestId('tags-search-input')
    fireEvent.change(searchInput, { target: { value: 'script' } })

    expect(screen.getByTestId('tags-search-clear')).toBeTruthy()
    fireEvent.click(screen.getByTestId('tags-search-clear'))

    expect((searchInput as HTMLInputElement).value).toBe('')
    expect(screen.getByText('react')).toBeTruthy()
    expect(screen.getByText('typescript')).toBeTruthy()
  })

  it('triggers onSelectTag when a tag card is clicked', () => {
    render(
      <TagsPage
        notes={mockNotes}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
      />
    )

    const tagCard = screen.getByTestId('select-tag-react')
    fireEvent.click(tagCard)

    expect(mockOnSelectTag).toHaveBeenCalledWith('react')
  })

  it('keeps the newly selected letter active when switching letters', () => {
    render(
      <TagsPage
        notes={[{ tags: ['alpha', 'beta'] }]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
      />
    )

    fireEvent.click(screen.getByTestId('letter-jump-A'))
    expect(screen.getByTestId('select-tag-alpha')).toBeTruthy()
    expect(screen.queryByTestId('select-tag-beta')).toBeNull()

    fireEvent.click(screen.getByTestId('letter-jump-B'))
    expect(screen.getByTestId('select-tag-beta')).toBeTruthy()
    expect(screen.queryByTestId('select-tag-alpha')).toBeNull()
  })

  it('warns before renaming a tag into an existing tag', async () => {
    render(
      <TagsPage
        notes={[{ tags: ['react', 'javascript'] }]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
      />
    )

    fireEvent.keyDown(screen.getByTestId('tag-menu-trigger-react'), { key: 'Enter' })
    fireEvent.click(await screen.findByTestId('rename-action-react'))
    fireEvent.change(await screen.findByTestId('rename-tag-input'), { target: { value: 'javascript' } })
    fireEvent.click(screen.getByTestId('confirm-rename-tag-button'))

    expect(screen.getByRole('alert').textContent).toContain('merge the two tags')
    expect(mockOnRenameTag).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('confirm-rename-tag-button'))
    expect(mockOnRenameTag).toHaveBeenCalledWith('react', 'javascript')
  })

  it('confirms deleting a tag through the delete dialog', async () => {
    render(
      <TagsPage
        notes={[{ tags: ['react'] }]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
      />
    )

    fireEvent.keyDown(screen.getByTestId('tag-menu-trigger-react'), { key: 'Enter' })
    fireEvent.click(await screen.findByTestId('delete-action-react'))
    fireEvent.click(await screen.findByTestId('confirm-delete-tag-button'))

    expect(mockOnDeleteTag).toHaveBeenCalledWith('react')
  })

  it('clears the rename highlight after its timeout and cleans up on unmount', async () => {
    jest.useFakeTimers()
    try {
      const { rerender, unmount } = render(
        <TagsPage
          notes={[{ tags: ['alpha'] }]}
          onSelectTag={mockOnSelectTag}
          onRenameTag={mockOnRenameTag}
          onDeleteTag={mockOnDeleteTag}
        />
      )

      fireEvent.keyDown(screen.getByTestId('tag-menu-trigger-alpha'), { key: 'Enter' })
      fireEvent.click(await screen.findByTestId('rename-action-alpha'))
      fireEvent.change(await screen.findByTestId('rename-tag-input'), { target: { value: 'beta' } })
      fireEvent.click(screen.getByTestId('confirm-rename-tag-button'))
      await act(async () => {})

      rerender(
        <TagsPage
          notes={[{ tags: ['beta'] }]}
          onSelectTag={mockOnSelectTag}
          onRenameTag={mockOnRenameTag}
          onDeleteTag={mockOnDeleteTag}
        />
      )
      expect(screen.getByText('Updated')).toBeTruthy()

      act(() => {
        jest.advanceTimersByTime(2500)
      })
      expect(screen.queryByText('Updated')).toBeNull()

      const clearTimeoutSpy = jest.spyOn(global, 'clearTimeout')
      fireEvent.keyDown(screen.getByTestId('tag-menu-trigger-beta'), { key: 'Enter' })
      fireEvent.click(await screen.findByTestId('rename-action-beta'))
      fireEvent.change(await screen.findByTestId('rename-tag-input'), { target: { value: 'gamma' } })
      fireEvent.click(screen.getByTestId('confirm-rename-tag-button'))
      await act(async () => {})
      unmount()

      act(() => {
        jest.advanceTimersByTime(2500)
      })
      expect(clearTimeoutSpy).toHaveBeenCalled()
      clearTimeoutSpy.mockRestore()
    } finally {
      jest.useRealTimers()
    }
  })

  it('shows an empty state when there are no tags', () => {
    render(
      <TagsPage
        notes={[]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
      />
    )

    expect(screen.getByText('No tags found')).toBeTruthy()
  })

  it('identifies incomplete counts, blocks global actions, and can load more without blocking tag selection', () => {
    const loadMore = jest.fn()
    render(
      <TagsPage
        notes={[{ tags: ['react'] }]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
        managementBlockReason="Load all notes before managing tags."
        onLoadMoreNotes={loadMore}
      />
    )
    expect(screen.getByText(/counts are based on loaded and cached notes/i)).toBeTruthy()
    expect(screen.getByText('Load all notes before managing tags.')).toBeTruthy()
    expect((screen.getByTestId('tag-menu-trigger-react') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByTestId('select-tag-react'))
    expect(mockOnSelectTag).toHaveBeenCalledWith('react')
    fireEvent.click(screen.getByRole('button', { name: /load more notes/i }))
    expect(loadMore).toHaveBeenCalledTimes(1)
  })

  it('shows the ownerless-cache notice without disabling unrelated tag actions', () => {
    const notice = 'Some cached notes have an unknown account and are kept locally.'
    render(
      <TagsPage
        notes={[{ tags: ['react'] }]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={mockOnDeleteTag}
        managementNotice={notice}
      />
    )
    expect(screen.getByText(notice)).toBeTruthy()
    expect((screen.getByTestId('tag-menu-trigger-react') as HTMLButtonElement).disabled).toBe(false)
  })

  it('keeps the rename dialog open and shows no success highlight after an unconfirmed mutation', async () => {
    const failedRename = jest.fn().mockResolvedValue(false)
    render(
      <TagsPage
        notes={[{ tags: ['react'] }]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={failedRename}
        onDeleteTag={mockOnDeleteTag}
      />
    )
    fireEvent.keyDown(screen.getByTestId('tag-menu-trigger-react'), { key: 'Enter' })
    fireEvent.click(await screen.findByTestId('rename-action-react'))
    fireEvent.change(await screen.findByTestId('rename-tag-input'), { target: { value: 'new' } })
    fireEvent.click(screen.getByTestId('confirm-rename-tag-button'))
    await act(async () => {})
    expect(failedRename).toHaveBeenCalledWith('react', 'new')
    expect(screen.getByTestId('rename-tag-input')).toBeTruthy()
    expect(screen.queryByText('Updated')).toBeNull()
  })

  it('explains a preflight block in the rename dialog without suggesting an uncertain write', async () => {
    const message = 'No tag changes were sent by this attempt. Close the unavailable note tab and try again.'
    render(
      <TagsPage
        notes={[{ tags: ['react'] }]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={jest.fn().mockResolvedValue(message)}
        onDeleteTag={mockOnDeleteTag}
      />
    )
    fireEvent.keyDown(screen.getByTestId('tag-menu-trigger-react'), { key: 'Enter' })
    fireEvent.click(await screen.findByTestId('rename-action-react'))
    fireEvent.change(await screen.findByTestId('rename-tag-input'), { target: { value: 'new' } })
    fireEvent.click(screen.getByTestId('confirm-rename-tag-button'))
    expect((await screen.findByRole('alert')).textContent).toBe(message)
    expect(screen.queryByText(/couldn't be confirmed/i)).toBeNull()
    expect(screen.getByTestId('rename-tag-input')).toBeTruthy()
  })

  it('explains a preflight block in the delete dialog without suggesting an uncertain write', async () => {
    const message = 'No tag changes were sent by this attempt. Close the unavailable note tab and try again.'
    render(
      <TagsPage
        notes={[{ tags: ['react'] }]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={jest.fn().mockResolvedValue(message)}
      />
    )
    fireEvent.keyDown(screen.getByTestId('tag-menu-trigger-react'), { key: 'Enter' })
    fireEvent.click(await screen.findByTestId('delete-action-react'))
    fireEvent.click(await screen.findByTestId('confirm-delete-tag-button'))
    expect((await screen.findByRole('alert')).textContent).toBe(message)
    expect(screen.queryByText(/couldn't be confirmed/i)).toBeNull()
    expect(screen.getByTestId('confirm-delete-tag-button')).toBeTruthy()
  })

  it('keeps the delete confirmation open when the outcome is uncertain', async () => {
    const failedDelete = jest.fn().mockResolvedValue(false)
    render(
      <TagsPage
        notes={[{ tags: ['react'] }]}
        onSelectTag={mockOnSelectTag}
        onRenameTag={mockOnRenameTag}
        onDeleteTag={failedDelete}
      />
    )
    fireEvent.keyDown(screen.getByTestId('tag-menu-trigger-react'), { key: 'Enter' })
    fireEvent.click(await screen.findByTestId('delete-action-react'))
    fireEvent.click(await screen.findByTestId('confirm-delete-tag-button'))
    await act(async () => {})
    expect(failedDelete).toHaveBeenCalledWith('react')
    expect(screen.getByRole('alert').textContent).toContain("couldn't be confirmed")
    expect(screen.getByTestId('confirm-delete-tag-button')).toBeTruthy()
  })
})

