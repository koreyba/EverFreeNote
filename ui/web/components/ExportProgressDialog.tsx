"use client"

import { Dialog } from "@/components/ui/dialog"
import { WorkspaceDialogBody, WorkspaceDialogContent, WorkspaceDialogFooter } from "@/components/ui/workspace-dialog"
import { Progress } from "@/components/ui/progress"
import { Button } from "@/components/ui/button"
import { CheckCircle as CheckCircle2, CircleNotch as Loader2, XCircle } from "@phosphor-icons/react"

import type { ExportProgress } from "@core/enex/export-types"

type ExportProgressDialogProps = {
  open: boolean
  progress: ExportProgress
  onClose: () => void
}

export function ExportProgressDialog({ open, progress, onClose }: ExportProgressDialogProps) {
  const { currentNote, totalNotes, currentStep, message } = progress
  const percent = totalNotes > 0 ? Math.round((currentNote / totalNotes) * 100) : 0
  const isComplete = currentStep === "complete"
  const isError = message.toLowerCase().includes("error")

  return (
    <Dialog open={open} onOpenChange={isComplete ? onClose : () => {}}>
      <WorkspaceDialogContent
        className={`max-w-[460px] ${!isComplete ? "[&>button]:hidden" : ""}`}
        icon={!isComplete ? <Loader2 className="animate-spin" /> : isError ? <XCircle className="text-destructive" /> : <CheckCircle2 />}
        heading={isComplete ? (isError ? "Export completed with errors" : "Export completed") : "Export in progress"}
        description={isComplete ? "File is ready to download." : "Please keep this window open until export finishes."}
        onEscapeKeyDown={(event) => !isComplete && event.preventDefault()}
        onPointerDownOutside={(event) => !isComplete && event.preventDefault()}
      >
        <WorkspaceDialogBody className="space-y-4">
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Notes</span>
              <span className="font-medium">
                {currentNote} of {totalNotes || 0}
              </span>
            </div>
            <Progress value={percent} className="h-2" aria-label="Export progress" />
            <div className="text-center text-sm font-semibold text-primary">{percent}%</div>
          </div>
        </WorkspaceDialogBody>

        {isComplete && (
          <WorkspaceDialogFooter>
            <Button onClick={onClose}>
              Close
            </Button>
          </WorkspaceDialogFooter>
        )}
      </WorkspaceDialogContent>
    </Dialog>
  )
}
