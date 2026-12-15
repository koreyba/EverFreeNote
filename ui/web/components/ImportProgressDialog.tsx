"use client"

import { Dialog } from "@/components/ui/dialog"
import { WorkspaceDialogBody, WorkspaceDialogContent, WorkspaceDialogFooter } from "@/components/ui/workspace-dialog"
import { Progress } from "@/components/ui/progress"
import { Button } from "@/components/ui/button"
import { CheckCircle as CheckCircle2, CircleNotch as Loader2, XCircle } from "@phosphor-icons/react"

import type { ImportProgress, ImportResult } from "@core/enex/types"

type ImportProgressDialogProps = {
  open: boolean
  progress: ImportProgress
  result: ImportResult | null
  onClose: () => void
}

export function ImportProgressDialog({
  open,
  progress,
  result,
  onClose,
}: ImportProgressDialogProps) {
  const { currentFile, totalFiles, currentNote, totalNotes, fileName } = progress

  const fileProgress = totalFiles > 0 ? (currentFile / totalFiles) * 100 : 0
  const noteProgress = totalNotes > 0 ? (currentNote / totalNotes) * 100 : 0

  const isComplete = result !== null
  const isInProgress = !isComplete && open

  return (
    <Dialog open={open} onOpenChange={isComplete ? onClose : () => {}}>
      <WorkspaceDialogContent
        className={`max-w-[460px] ${!isComplete ? "[&>button]:hidden" : ""}`}
        icon={isInProgress ? <Loader2 className="animate-spin" /> : result?.errors && !result.success ? <XCircle className="text-destructive" /> : <CheckCircle2 />}
        heading={isComplete ? "Import Complete" : "Importing ENEX file"}
        description={isInProgress ? "Please wait while we import your notes..." : "Your import has finished."}
        onEscapeKeyDown={(event) => isInProgress && event.preventDefault()}
        onPointerDownOutside={(event) => isInProgress && event.preventDefault()}
      >
        {isInProgress && (
          <WorkspaceDialogBody className="space-y-4">
            {/* File Progress */}
            {totalFiles > 1 && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Files</span>
                  <span className="font-medium">
                    {currentFile} of {totalFiles}
                  </span>
                </div>
                <Progress value={fileProgress} className="h-2" aria-label="File import progress" />
              </div>
            )}

            {/* Current File Name */}
            {fileName && (
              <div className="text-sm">
                <span className="text-muted-foreground">Current file: </span>
                <span className="font-medium truncate block">{fileName}</span>
              </div>
            )}

            {/* Note Progress */}
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Notes</span>
                <span className="font-medium">
                  {currentNote} of {totalNotes}
                </span>
              </div>
              <Progress value={noteProgress} className="h-2" aria-label="Note import progress" />
            </div>

            {/* Progress Percentage */}
            <div className="text-center">
              <span className="text-2xl font-bold text-primary">
                {Math.round(noteProgress)}%
              </span>
            </div>
          </WorkspaceDialogBody>
        )}

        {isComplete && result && (
          <WorkspaceDialogBody className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg bg-secondary p-3 text-center">
                <div className="text-2xl font-bold text-secondary-foreground">
                  {result.success}
                </div>
                <div className="text-sm text-muted-foreground">Successful</div>
              </div>
              <div className="rounded-lg bg-muted p-3 text-center">
                <div className="text-2xl font-bold">
                  {result.errors}
                </div>
                <div className="text-sm text-muted-foreground">Failed</div>
              </div>
            </div>

            {result.message && (
              <p className="text-sm text-muted-foreground text-center">
                {result.message}
              </p>
            )}

            {result.failedNotes && result.failedNotes.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                  View failed notes ({result.failedNotes.length})
                </summary>
                <div className="mt-2 space-y-1 max-h-40 overflow-y-auto">
                  {result.failedNotes.map((failed, index) => (
                    <div key={index} className="p-2 bg-muted/50 rounded-xl text-xs">
                      <div className="font-medium">{failed.title}</div>
                      <div className="text-muted-foreground">{failed.error}</div>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </WorkspaceDialogBody>
        )}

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
