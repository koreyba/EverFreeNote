import React from 'react'
import { AuthShell } from '../../../../ui/web/components/features/auth/AuthShell'
import { ThemeProvider } from '../../../../ui/web/components/theme-provider'

describe('AuthShell Component', () => {
  it('renders correctly', () => {
    cy.mount(
      <ThemeProvider attribute="class" defaultTheme="light">
        <AuthShell
          onTestLogin={cy.stub().as('onTestLogin')}
          onSkipAuth={cy.stub().as('onSkipAuth')}
          onGoogleAuth={cy.stub().as('onGoogleAuth')}
        />
      </ThemeProvider>
    )

    cy.contains('EverFreeNote').should('be.visible')
    cy.contains('Your personal note-taking companion').should('be.visible')
    cy.contains('By continuing, you agree to our Terms of Service').should('be.visible')
  })

  it('passes callbacks to AuthForm', () => {
    const onTestLogin = cy.stub().as('onTestLogin')
    const onSkipAuth = cy.stub().as('onSkipAuth')
    const onGoogleAuth = cy.stub().as('onGoogleAuth')

    cy.mount(
      <ThemeProvider attribute="class" defaultTheme="light">
        <AuthShell
          enableTestAuth
          onTestLogin={onTestLogin}
          onSkipAuth={onSkipAuth}
          onGoogleAuth={onGoogleAuth}
        />
      </ThemeProvider>
    )

    cy.get('main [data-cy="auth-form"]').should('be.visible')
    cy.get('[data-cy="google-button"]').should('be.visible').click()
    cy.get('@onGoogleAuth').should('have.been.calledOnce')
    cy.get('[data-cy="test-login-button"]').click()
    cy.get('@onTestLogin').should('have.been.calledOnce')
    cy.get('[data-cy="skip-auth-button"]').click()
    cy.get('@onSkipAuth').should('have.been.calledOnce')
  })
})
