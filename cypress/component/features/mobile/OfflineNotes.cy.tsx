import React from 'react'
import { Capacitor } from '@capacitor/core'
import type { CachedNote } from '@core/types/offline'
import { createClient, type User } from '@supabase/supabase-js'
import { Toaster } from 'sonner'
import '../../../../app/globals.css'
import { useNoteAppController } from '@ui/web/hooks/useNoteAppController'
import { NotesShell } from '@ui/web/components/features/notes/NotesShell'
import { SupabaseTestProvider } from '@ui/web/providers/SupabaseProvider'
import { webOfflineStorageAdapter } from '@ui/web/adapters/offlineStorage'
import { dispatchAppBack } from '@ui/web/lib/appBack'

const user = { id: 'offline-test-user', email: 'offline@example.invalid' } as User

function AppUnderTest() {
  const controller = useNoteAppController()
  if (!controller.user) return <div>Restoring session</div>
  return <><NotesShell controller={controller} /><Toaster /><output data-cy="queue-state">{controller.pendingCount + controller.failedCount}</output></>
}

describe('Durable offline notes in the shared Android UI', { retries: 0 }, () => {
  afterEach(() => {
    cy.window().then(win => Reflect.deleteProperty(win.navigator, 'onLine'))
  })

  it('opens a newly saved offline draft in reading mode without losing its selection', () => {
    cy.viewport(390, 844)
    const client = createClient('https://offline-read.invalid', 'test-public-key', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    cy.intercept('https://offline-read.invalid/**', req => req.destroy())
    cy.clearLocalStorage()
    cy.window().then(win => win.sessionStorage.clear())
    cy.then(() => webOfflineStorageAdapter.clearAll())
    cy.mount(<SupabaseTestProvider supabase={client} user={user}><AppUnderTest /></SupabaseTestProvider>)
    cy.contains('button', 'New Note').click()
    cy.clock(Date.now(), ['setTimeout', 'clearTimeout'])
    cy.get('[placeholder="Note title"]').type('Offline read transition')
    cy.get('.tiptap').type('Keep this saved text')
    cy.get('[data-cy="note-read-button"]').click()
    cy.get('[data-cy="note-edit-button"]').should('be.visible')
    cy.get('[data-cy="note-more-button"]').click()
    cy.get('[data-cy="delete-note-menu-item"]').should('be.visible')
    cy.press(Cypress.Keyboard.Keys.ESC)
    cy.contains('Keep this saved text').should('be.visible')
    cy.then(() => webOfflineStorageAdapter.loadNotes()).should(notes => {
      expect(notes).to.have.length(1)
      expect(notes[0].title).to.equal('Offline read transition')
      expect(notes[0].description).to.contain('Keep this saved text')
    })
  })

  it('creates with a stale online flag, reopens from IndexedDB, and syncs the same ID after reconnect', () => {
    cy.viewport(390, 844)
    let online = false
    const remoteNotes = new Map<string, Record<string, unknown>>()
    let localId: string
    let createQueueId: string
    const acknowledge = cy.spy(webOfflineStorageAdapter, 'removeQueueItems')
    const client = createClient('https://offline-test.invalid', 'test-public-key', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    cy.stub(client.auth, 'getSession').resolves({ data: { session: { user } }, error: null })
    cy.stub(client.auth, 'onAuthStateChange').returns({ data: { subscription: { unsubscribe: cy.stub() } } })
    cy.intercept('https://offline-test.invalid/**', (req) => {
      if (!online) { req.destroy(); return }
      const path = new URL(req.url).pathname
      if (req.method === 'POST' && path.endsWith('/rpc/trash_notes')) {
        req.alias = 'trashSavedNote'
        const notes = req.body.p_notes as Array<{ id: string }>
        for (const { id } of notes) remoteNotes.delete(id)
        req.reply({ statusCode: 200, body: notes.map(({ id }) => ({ id, status: 'trashed' })), delay: 500 })
      } else if (req.method === 'POST' && path.endsWith('/rpc/cleanup_my_trash')) {
        req.reply({ body: 0 })
      } else if (req.url.includes('/rest/v1/notes')) {
        if (req.method === 'POST') {
          const row = req.body[0]
          remoteNotes.set(row.id, { ...row, created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          req.reply({ statusCode: 201, body: remoteNotes.get(row.id) })
        } else if (req.method === 'PATCH') {
          const id = new URL(req.url).searchParams.get('id')?.replace('eq.', '') ?? ''
          remoteNotes.set(id, { ...remoteNotes.get(id), ...req.body, id })
          req.reply({ body: remoteNotes.get(id) })
        } else req.reply({ body: [...remoteNotes.values()], headers: { 'content-range': `0-0/${remoteNotes.size}` } })
      } else req.reply({ body: [] })
    })
    const mountApp = () => cy.mount(<SupabaseTestProvider supabase={client} user={user}><AppUnderTest /></SupabaseTestProvider>)
    cy.then(() => webOfflineStorageAdapter.clearAll())
    cy.clearLocalStorage()
    mountApp()
    cy.contains('button', 'New Note').click()
    cy.get('[placeholder="Note title"]').type('Saved without internet')
    cy.get('.tiptap').type('My offline text')
    cy.get('[data-cy="note-save-button"]').click()
    cy.then(() => webOfflineStorageAdapter.loadNotes()).should((notes) => {
      expect(notes).to.have.length(1)
      expect(notes[0].title).to.equal('Saved without internet')
      expect(notes[0].description).to.contain('My offline text')
      localId = notes[0].id
    })
    cy.get('[data-sonner-toast][data-type="error"]').should('not.exist')
    cy.then(() => dispatchAppBack())
    cy.contains('[data-testid="note-card"]', 'Saved without internet').should('be.visible')
    // Remount the complete app with a fresh query cache; only browser storage survives.
    mountApp()
    cy.get('[aria-label="Note title"]').should('be.visible').and('have.value', 'Saved without internet')
    cy.contains('My offline text').should('be.visible')
    cy.then(() => webOfflineStorageAdapter.getQueue()).should(queue => {
      expect(queue, JSON.stringify(queue)).to.have.length(1)
      expect(queue[0].noteId).to.equal(localId)
      createQueueId = queue[0].id
    })
    cy.then(() => {
      online = true
      window.dispatchEvent(new Event('online'))
    })
    // A reconnect can overlap the failed request; the foreground retry runs every 15 seconds.
    cy.wrap(remoteNotes, { timeout: 20000 }).should((notes) => {
      expect(notes.size).to.equal(1)
      expect(notes.get(localId)?.title).to.equal('Saved without internet')
      expect(notes.get(localId)?.description).to.contain('My offline text')
    })
    // The intercept sees the request before the sync manager commits its queue
    // acknowledgement. Wait for that exact IDB transaction, not an initial UI zero.
    cy.wrap(acknowledge).should(spy => expect(spy).to.have.been.calledWith([createQueueId]))
    cy.then(() => Promise.all(acknowledge.getCalls()
      .filter(call => call.args[0].includes(createQueueId))
      .map(call => call.returnValue)))
    cy.get('[data-cy="queue-state"]').should('have.text', '0')
    cy.then(() => webOfflineStorageAdapter.getQueue()).should(queue => expect(queue, JSON.stringify(queue)).to.have.length(0))
    cy.get('[data-sonner-toast][data-type="error"]').should('not.exist')
    cy.get('[data-cy="note-read-button"]').click()
    cy.get('[data-cy="queue-state"]').should('have.text', '0')
    const cleanup = cy.spy(webOfflineStorageAdapter, 'removeSyncedTombstones')
    cy.window().then(win => {
      online = false
      Object.defineProperty(win.navigator, 'onLine', { configurable: true, value: false })
      win.dispatchEvent(new win.Event('offline'))
    })
    cy.get('[data-testid="device-sync-status"]').should('contain.text', 'Offline')
    cy.get('[data-cy="note-more-button"]').click()
    cy.get('[data-cy="delete-note-menu-item"]').click()
    cy.get('[role="alertdialog"]').contains('button', 'Delete').click()
    cy.get('[role="alertdialog"]').should('not.exist')
    // The dialog closes on click; the reading pane clears only after durable deletion.
    cy.contains('No Note Selected').should('be.visible')
    cy.get('[data-testid="note-card"]').should('not.exist')
    cy.then(() => webOfflineStorageAdapter.getQueue()).should(queue => {
      expect(queue).to.have.length(1)
      expect(queue[0]).to.include({ noteId: localId, operation: 'delete' })
      expect(queue[0].payload.description).to.contain('My offline text')
    })
    cy.window().then(win => {
      online = true
      Reflect.deleteProperty(win.navigator, 'onLine')
      win.dispatchEvent(new win.Event('online'))
    })
    // A queued deletion hides the card before its tombstone is acknowledged.
    cy.wait('@trashSavedNote', { requestTimeout: 20000 }).then(({ request, response }) => {
      expect(response?.statusCode).to.equal(200)
      expect(request.body.p_notes).to.have.length(1)
      const [archived] = request.body.p_notes
      expect(archived.id).to.equal(localId)
      expect(archived.operation_id).to.be.a('string').and.not.be.empty
      expect(archived.snapshot.title).to.equal('Saved without internet')
      expect(archived.snapshot.description).to.contain('My offline text')
    })
    cy.get('[data-cy="queue-state"]').should('have.text', '0')
    cy.then(() => webOfflineStorageAdapter.getQueue()).should('have.length', 0)
    // Queue acknowledgement precedes the asynchronous tombstone cleanup.
    cy.wrap(cleanup).should('have.been.called')
    cy.then(() => Promise.all(cleanup.getCalls().map(call => call.returnValue)))
    cy.then(() => webOfflineStorageAdapter.loadNotes()).should(notes => expect(notes, JSON.stringify(notes)).to.have.length(0))
    mountApp()
    cy.contains('Saved without internet').should('not.exist')
  })
})


describe('Refresh reconciles persisted cache before reopening notes', { retries: 0 }, () => {
  const cached = (id: string, extra: Partial<CachedNote> = {}): CachedNote => ({
    id, user_id: user.id, title: id, description: '<p>Available offline</p>', tags: [],
    created_at: '2026-09-22T10:00:00Z', updated_at: '2026-09-22T10:00:00Z',
    updatedAt: '2026-09-22T10:00:00Z', status: 'synced', ...extra,
  })

  it('retains and warns about server-missing local copies after a list swipe', () => {
    cy.viewport(390, 844)
    cy.stub(Capacitor, 'isNativePlatform').returns(true)
    cy.stub(Capacitor, 'getPlatform').returns('android')
    let listRequests = 0
    let existenceRequests = 0
    const client = createClient('https://cache-refresh.invalid', 'test-public-key', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    cy.intercept('https://cache-refresh.invalid/rest/v1/**', req => {
      const url = new URL(req.url)
      if (url.searchParams.get('select') === 'id') {
        existenceRequests++
        expect(url.searchParams.get('user_id')).to.equal(`eq.${user.id}`)
        req.reply({ body: [{ id: 'Older cached note' }], headers: { 'content-range': '0-0/1', 'access-control-expose-headers': 'content-range' } })
      } else if (url.searchParams.has('offset')) {
        listRequests++
        if (listRequests === 1) req.alias = 'initialCacheList'
        req.reply({ delay: listRequests === 1 ? 5000 : 0, body: [], headers: { 'content-range': '0-0/0', 'access-control-expose-headers': 'content-range' } })
      } else req.reply({ body: [] })
    })
    cy.clearLocalStorage()
    cy.then(() => webOfflineStorageAdapter.clearAll())
    cy.then(() => webOfflineStorageAdapter.saveNotes([
      cached('Deleted one'), cached('Deleted two'), cached('Older cached note'), cached('My offline draft', { status: 'pending' }),
    ]))
    const mountApp = () => cy.mount(<SupabaseTestProvider supabase={client} user={user}><AppUnderTest /></SupabaseTestProvider>)
    mountApp()
    // Online startup keeps the skeleton until the first page arrives, even with cached notes.
    cy.wrap(null).should(() => expect(listRequests).to.equal(1))
    cy.wait('@initialCacheList')
    cy.contains('[data-testid="note-card"]', 'Deleted one').should('be.visible')
    cy.contains('[data-testid="note-card"]', 'Deleted two').should('be.visible')
    cy.get('[data-cy="pull-to-refresh"]').filter(':visible')
      .trigger('touchstart', { touches: [{ clientX: 80, clientY: 200 }] })
      .trigger('touchmove', { touches: [{ clientX: 80, clientY: 350 }] })
      .trigger('touchend', { touches: [] })
    cy.wrap(null).should(() => expect(listRequests).to.equal(2))
    cy.wrap(null).should(() => expect(existenceRequests).to.equal(1))
    cy.contains('[data-testid="note-card"]', 'Deleted one').should('be.visible')
    cy.contains('[data-testid="note-card"]', 'Deleted two').should('be.visible')
    cy.contains('[data-testid="note-card"]', 'Older cached note').should('be.visible')
    cy.contains('[data-testid="note-card"]', 'My offline draft').should('be.visible')
    cy.get('[data-testid="device-sync-status"]').should('contain.text', 'A local note is unavailable on the server')
    cy.then(() => expect(existenceRequests).to.equal(1))
    cy.then(() => webOfflineStorageAdapter.loadNotes()).should(notes => {
      expect(notes.map(note => note.id).sort()).to.deep.equal(['Deleted one', 'Deleted two', 'My offline draft', 'Older cached note'])
      expect(notes.every(note => note.user_id === user.id)).to.equal(true)
      expect(notes.find(note => note.id === 'My offline draft')?.status).to.equal('pending')
    })
    mountApp()
    cy.contains('[data-testid="note-card"]', 'Older cached note').should('be.visible')
    cy.contains('[data-testid="note-card"]', 'Deleted one').should('be.visible')
    cy.contains('[data-testid="note-card"]', 'Deleted two').should('be.visible')
  })

  it('checks the persisted revision and queued edits atomically before removing confirmed deletions', () => {
    const snapshots = [cached('gone'), cached('edited'), cached('queued'), cached('newer'), cached('other-owner')]
    cy.then(() => webOfflineStorageAdapter.clearAll())
    cy.then(() => webOfflineStorageAdapter.saveNotes(snapshots))
    cy.then(() => webOfflineStorageAdapter.saveNote(cached('edited', { status: 'pending', title: 'Do not lose this edit' })))
    cy.then(() => webOfflineStorageAdapter.saveNote(cached('newer', { updatedAt: '2026-09-22T11:00:00Z' })))
    cy.then(() => webOfflineStorageAdapter.saveNote(cached('other-owner', { user_id: 'another-user' })))
    cy.then(() => webOfflineStorageAdapter.upsertQueueItem({ id: 'queued-op', noteId: 'queued', operation: 'update', payload: { user_id: user.id }, clientUpdatedAt: snapshots[0].updatedAt, status: 'pending' }))
    cy.then(() => webOfflineStorageAdapter.removeSyncedNotes?.(snapshots)).should('deep.equal', ['gone'])
    cy.then(() => webOfflineStorageAdapter.loadNotes()).should(notes => {
      expect(notes.map(note => note.id).sort()).to.deep.equal(['edited', 'newer', 'other-owner', 'queued'])
    })
    cy.then(() => webOfflineStorageAdapter.getQueue()).should('have.length', 1)
    cy.then(() => webOfflineStorageAdapter.clearAll())
  })
})


describe('Server-missing notes after a real local save', { retries: 0 }, () => {
  function verifyLocalCopyAfterCreate(initiallyOnline: boolean) {
    cy.viewport(390, 844)
    cy.stub(Capacitor, 'isNativePlatform').returns(true)
    cy.stub(Capacitor, 'getPlatform').returns('android')
    let online = initiallyOnline
    const remote = new Map<string, Record<string, unknown>>()
    let localId: string
    let existenceRequests = 0
    const client = createClient('https://created-refresh.invalid', 'test-public-key', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    cy.intercept('https://created-refresh.invalid/rest/v1/**', req => {
      if (!online) { req.destroy(); return }
      const url = new URL(req.url)
      if (!url.pathname.endsWith('/notes')) { req.reply({ body: [] }); return }
      if (req.method === 'POST') {
        const row = req.body[0]
        remote.set(row.id, { ...row, created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        req.reply({ statusCode: 201, body: remote.get(row.id) })
      } else if (req.method === 'PATCH') {
        const id = url.searchParams.get('id')?.replace('eq.', '') ?? ''
        remote.set(id, { ...remote.get(id), ...req.body, id })
        req.reply({ body: remote.get(id) })
      } else {
        const rows = [...remote.values()]
        if (url.searchParams.get('select') === 'id') existenceRequests++
        req.reply({ body: url.searchParams.get('select') === 'id' ? rows.map(row => ({ id: row.id })) : rows,
          headers: { 'content-range': `0-0/${rows.length}`, 'access-control-expose-headers': 'content-range' } })
      }
    })
    cy.clearLocalStorage()
    cy.window().then(win => win.sessionStorage.clear())
    cy.then(() => webOfflineStorageAdapter.clearAll())
    const mountApp = () => cy.mount(<SupabaseTestProvider supabase={client} user={user}><AppUnderTest /></SupabaseTestProvider>)
    mountApp()
    cy.contains('button', 'New Note').click()
    cy.get('[placeholder="Note title"]').type('Created here, deleted elsewhere')
    cy.get('.tiptap').type('Saved content')
    cy.get('[data-cy="note-save-button"]').click()
    cy.then(() => dispatchAppBack())
    cy.contains('[data-testid="note-card"]', 'Created here, deleted elsewhere').should('be.visible')
    cy.then(() => {
      online = true
      window.dispatchEvent(new Event('online'))
    })
    cy.wrap(remote, { timeout: 20000 }).should(rows => {
      expect(rows.size).to.equal(1)
      localId = [...rows.keys()][0]
    })
    cy.get('[data-cy="queue-state"]').should('have.text', '0')
    cy.then(() => webOfflineStorageAdapter.loadNotes()).should(notes => {
      expect(notes).to.have.length(1)
      expect(notes[0].status).to.equal('synced')
    })
    cy.then(() => { remote.delete(localId); existenceRequests = 0 })
    cy.get('[data-cy="pull-to-refresh"]').filter(':visible')
      .trigger('touchstart', { touches: [{ clientX: 80, clientY: 200 }] })
      .trigger('touchmove', { touches: [{ clientX: 80, clientY: 350 }] })
      .trigger('touchend', { touches: [] })
    cy.wrap(null).should(() => expect(existenceRequests).to.be.greaterThan(0))
    cy.contains('[data-testid="note-card"]', 'Created here, deleted elsewhere').should('be.visible')
    cy.get('[data-testid="device-sync-status"]').should('contain.text', 'A local note is unavailable on the server')
    cy.then(() => webOfflineStorageAdapter.loadNotes()).should(notes => {
      expect(notes).to.have.length(1)
      expect(notes[0]).to.include({ id: localId, user_id: user.id, title: 'Created here, deleted elsewhere', status: 'synced' })
      expect(notes[0].description).to.contain('Saved content')
    })
    cy.then(() => webOfflineStorageAdapter.getQueue()).should('have.length', 0)
    mountApp()
    // The workspace restores the open editor rather than the mobile list.
    cy.get('[placeholder="Note title"]').should('have.value', 'Created here, deleted elsewhere')
    cy.get('.tiptap').should('contain.text', 'Saved content')
    cy.then(() => dispatchAppBack())
    cy.contains('[data-testid="note-card"] button', 'Created here, deleted elsewhere').should('be.visible').click()
    cy.contains('Saved content').should('be.visible')
    cy.then(() => {
      expect(remote.size, 'the missing server note was not silently recreated').to.equal(0)
      return webOfflineStorageAdapter.loadNotes()
    }).should(notes => {
      expect(notes).to.have.length(1)
      expect(notes[0]).to.include({ id: localId, user_id: user.id, status: 'synced' })
      expect(notes[0].description).to.contain('Saved content')
    })
    cy.then(() => webOfflineStorageAdapter.getQueue()).should('have.length', 0)
  }

  it('retains an online-created saved note when its editor tab remains open', () => {
    verifyLocalCopyAfterCreate(true)
  })

  it('retains an offline-created note after synchronization when its editor tab remains open', () => {
    verifyLocalCopyAfterCreate(false)
  })
})
