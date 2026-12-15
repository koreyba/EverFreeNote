"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import AuthForm from "@/components/AuthForm"
import { ThemeToggle } from "@/components/theme-toggle"
import { BrandLogo } from "@/components/BrandLogo"

interface AuthShellProps {
  enableTestAuth?: boolean
  onTestLogin: () => void
  onSkipAuth: () => void
  onGoogleAuth: () => void
}

export function AuthShell({ enableTestAuth = false, onTestLogin, onSkipAuth, onGoogleAuth }: AuthShellProps) {
  return (
    <main className="flex items-center justify-center min-h-[100dvh] bg-muted px-5 py-8">
      <div className="relative w-full max-w-md">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <Card className="w-full rounded-2xl bg-card px-1 py-3 shadow-sm sm:px-5">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center mb-4">
            <div className="flex h-16 w-16 items-center justify-center">
              <BrandLogo className="h-16 w-16" />
            </div>
          </div>
          <CardTitle className="text-[28px] tracking-tight font-bold">
            <h1 className="text-[28px] tracking-tight font-bold">EverFreeNote</h1>
          </CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            Your personal note-taking companion. Secure, simple, and synced.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <AuthForm
            enableTestAuth={enableTestAuth}
            onTestLogin={onTestLogin}
            onSkipAuth={onSkipAuth}
            onGoogleAuth={onGoogleAuth}
          />

          <p className="text-xs text-center text-muted-foreground">
            By continuing, you agree to our Terms of Service and Privacy Policy
          </p>
        </CardContent>
        </Card>
      </div>
    </main>
  )
}
