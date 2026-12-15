"use client"

import * as React from "react"
import { ArrowsClockwise, Check, CircleNotch, Copy, GlobeHemisphereWest, ShareNetwork } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { WorkspaceDialogBody, WorkspaceDialogContent, WorkspaceDialogFooter } from "@/components/ui/workspace-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PublicNoteShareService, buildPublicNoteUrl } from "@core/services/publicNoteShare"
import { resolvePublicWebOrigin } from "@ui/web/adapters/publicWebOrigin"
import { useSupabase } from "@ui/web/providers/SupabaseProvider"

type ShareNoteDialogProps = Readonly<{
  noteId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}>

export function ShareNoteDialog({ noteId, open, onOpenChange }: ShareNoteDialogProps) {
  const { supabase, user } = useSupabase()
  const service = React.useMemo(() => new PublicNoteShareService(supabase), [supabase])
  const [shareUrl, setShareUrl] = React.useState("")
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)

  React.useEffect(() => {
    setShareUrl("")
    setError(null)
    setCopied(false)
  }, [noteId])

  const generateLink = React.useCallback(async () => {
    if (!user?.id) {
      setError("Sign in again to create a share link.")
      return
    }

    // In the Android shell this is the deployed site, not the WebView's own
    // https://localhost origin, which a recipient could not open.
    const origin = resolvePublicWebOrigin()
    if (!origin) {
      setError("Public web origin is not configured for this build.")
      return
    }

    setIsLoading(true)
    setError(null)
    setCopied(false)

    try {
      const link = await service.getOrCreateViewLink(noteId, user.id)
      setShareUrl(buildPublicNoteUrl(origin, link.token))
    } catch (nextError) {
      const message = nextError instanceof Error ? nextError.message : "Could not create share link."
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }, [noteId, service, user?.id])

  React.useEffect(() => {
    if (!open) return
    if (shareUrl) return

    generateLink().catch(() => undefined)
  }, [generateLink, open, shareUrl])

  React.useEffect(() => {
    if (open) return

    setCopied(false)
    setError(null)
  }, [open])

  const copyLink = React.useCallback(async () => {
    if (!shareUrl) return

    try {
      await globalThis.navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setError(null)
    } catch {
      setCopied(false)
      setError("Could not copy automatically. Select the link and copy it manually.")
    }
  }, [shareUrl])

  const requestLink = React.useCallback(() => {
    generateLink().catch(() => undefined)
  }, [generateLink])

  const requestCopy = React.useCallback(() => {
    copyLink().catch(() => undefined)
  }, [copyLink])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <WorkspaceDialogContent
        icon={<ShareNetwork />}
        heading="Share note"
        description="Anyone with the link can view"
      >
        <WorkspaceDialogBody className="space-y-4">
          <div className="flex items-start gap-3 text-sm">
            <GlobeHemisphereWest className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <div>
              <p className="font-medium">Read-only access</p>
              <p className="mt-0.5 text-[13px] text-muted-foreground">Only the title, content and tags are visible.</p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="share-note-link">Public link</Label>
            <div className="flex gap-2">
              <Input
                id="share-note-link"
                className="h-10 bg-muted text-sm"
                value={isLoading ? "Generating link..." : shareUrl}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
                aria-describedby={error ? "share-note-error" : undefined}
              />
              <Button
                variant="outline"
                size="icon"
                className="size-10 shrink-0"
                aria-label={shareUrl ? "Get link" : "Generate"}
                title={shareUrl ? "Get link" : "Generate"}
                onClick={requestLink}
                disabled={isLoading}
              >
                {isLoading ? <CircleNotch className="animate-spin" /> : <ArrowsClockwise />}
              </Button>
            </div>
          </div>
          {error && (
            <p id="share-note-error" role="alert" className="text-sm text-destructive">{error}</p>
          )}
        </WorkspaceDialogBody>
        <WorkspaceDialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button
            onClick={requestCopy}
            disabled={!shareUrl || isLoading}
            aria-label={copied ? "Link copied" : "Copy share link"}
          >
            {copied ? <Check /> : <Copy />}
            <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
          </Button>
        </WorkspaceDialogFooter>
      </WorkspaceDialogContent>
    </Dialog>
  )
}
