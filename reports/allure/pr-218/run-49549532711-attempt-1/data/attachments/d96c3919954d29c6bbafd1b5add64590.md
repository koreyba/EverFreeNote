# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: notes.export-import.spec.ts >> notes export/import >> export and import selected notes from enex file
- Location: tests/notes.export-import.spec.ts:52:7

# Error details

```
Test timeout of 90000ms exceeded.
```

```
Error: locator.click: Test timeout of 90000ms exceeded.
Call log:
  - waiting for locator('aside button').filter({ hasText: 'Export .enex file' }).first()

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - alert [ref=e2]
  - generic [ref=e3]:
    - navigation "Main Navigation" [ref=e4]:
      - generic [ref=e5]:
        - img "EverFreeNote" [ref=e7]
        - generic [ref=e8]:
          - button "Notes" [ref=e9] [cursor=pointer]:
            - img
          - button "Tags" [ref=e10] [cursor=pointer]:
            - img
          - button "Trash" [ref=e11] [cursor=pointer]:
            - img
      - generic [ref=e12]:
        - button "Expand panel" [ref=e13] [cursor=pointer]:
          - img
        - button "Toggle theme" [ref=e14] [cursor=pointer]:
          - img
          - generic [ref=e15]: Toggle theme
        - button "Search" [ref=e16] [cursor=pointer]:
          - img
        - button "Settings" [ref=e17] [cursor=pointer]:
          - img
    - main [ref=e18]:
      - generic [ref=e20]:
        - generic [ref=e22]:
          - heading "Settings" [level=1] [ref=e24]
          - button "Close settings" [ref=e26] [cursor=pointer]:
            - img
        - generic [ref=e27]:
          - navigation "Settings sections" [ref=e28]:
            - button "My Account" [ref=e29] [cursor=pointer]:
              - img [ref=e30]
              - text: My Account
            - button "Import .enex file" [ref=e32] [cursor=pointer]:
              - img [ref=e33]
              - text: Import .enex file
            - button "Export .enex file" [ref=e35] [cursor=pointer]:
              - img [ref=e36]
              - text: Export .enex file
            - button "WordPress settings" [ref=e38] [cursor=pointer]:
              - img [ref=e39]
              - text: WordPress settings
            - button "Indexing (RAG)" [ref=e41] [cursor=pointer]:
              - img [ref=e42]
              - text: Indexing (RAG)
            - button "AI Index" [ref=e44] [cursor=pointer]:
              - img [ref=e45]
              - text: AI Index
          - generic [ref=e48]:
            - generic [ref=e50]:
              - img [ref=e52]
              - generic [ref=e54]:
                - heading "My Account" [level=2] [ref=e55]
                - paragraph [ref=e56]: Email, browser preferences, and account management.
            - generic [ref=e58]:
              - generic [ref=e60]:
                - generic [ref=e61]:
                  - heading "Workspace" [level=3] [ref=e62]
                  - generic [ref=e63]: Split view
                  - paragraph [ref=e64]: Open two notes side by side on desktop. This setting applies to this browser.
                - switch "Split view" [ref=e65] [cursor=pointer]
              - generic [ref=e66]:
                - generic [ref=e67]:
                  - paragraph [ref=e68]: Email
                  - paragraph [ref=e69]: test@example.com
                - generic [ref=e70]:
                  - generic [ref=e71]:
                    - heading "Signed in on this device" [level=3] [ref=e72]
                    - paragraph [ref=e73]: Signing out leaves your account and notes untouched.
                  - button "Sign out" [ref=e74] [cursor=pointer]:
                    - img
                    - text: Sign out
                - generic [ref=e75]:
                  - heading "Permanent action" [level=3] [ref=e76]
                  - paragraph [ref=e77]: This will permanently delete your account and all notes. Export your notes before deleting the account if you need a copy.
                - generic [ref=e78]:
                  - checkbox "I understand that my account and all notes will be permanently deleted." [ref=e79] [cursor=pointer]
                  - generic [ref=e80]: I understand that my account and all notes will be permanently deleted.
                - generic [ref=e81]:
                  - button "Delete account" [disabled]
  - region "Notifications alt+T"
```

# Test source

```ts
  1  | import type { Locator, Page } from '@playwright/test';
  2  | 
  3  | /**
  4  |  * Settings route with section navigation for account, import, export, and integrations.
  5  |  */
  6  | export class SettingsView {
  7  |   readonly page: Page;
  8  |   readonly heading: Locator;
  9  |   readonly backButton: Locator;
  10 |   readonly closeButton: Locator;
  11 |   readonly tabHeading: Locator;
  12 |   readonly saveSettingsButton: Locator;
  13 |   readonly saveApiKeyButton: Locator;
  14 |   readonly aiIndexSearchInput: Locator;
  15 | 
  16 |   constructor(page: Page) {
  17 |     this.page = page;
  18 |     this.heading = page.getByRole('heading', { name: 'Settings', level: 1 });
  19 |     this.backButton = page.getByRole('button', { name: 'Back' });
  20 |     this.closeButton = page.getByRole('button', { name: 'Close settings' });
  21 |     this.tabHeading = page.locator('section h2').first();
  22 |     this.saveSettingsButton = page.getByRole('button', { name: 'Save settings' });
  23 |     this.saveApiKeyButton = page.getByRole('button', { name: 'Save API key' });
  24 |     this.aiIndexSearchInput = page.getByPlaceholder('Search notes...');
  25 |   }
  26 | 
  27 |   getSidebarTab(label: string) {
  28 |     return this.page.locator('aside button').filter({ hasText: label }).first();
  29 |   }
  30 | 
  31 |   getPrimaryActionButton(label: string) {
  32 |     return this.page
  33 |       .locator('button:visible')
  34 |       .filter({ hasText: new RegExp(`^${escapeRegExp(label)}$`) });
  35 |   }
  36 | 
  37 |   async openTab(label: string) {
> 38 |     await this.getSidebarTab(label).click();
     |                                     ^ Error: locator.click: Test timeout of 90000ms exceeded.
  39 |   }
  40 | 
  41 |   async goBackToWorkspace() {
  42 |     await this.backButton.click();
  43 |   }
  44 | }
  45 | 
  46 | function escapeRegExp(value: string) {
  47 |   return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  48 | }
  49 | 
```