"use client"

import * as React from "react"
import { FileText, FolderOpen, UploadSimple, X } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { WorkspaceDialogBody, WorkspaceDialogContent, WorkspaceDialogFooter } from "@/components/ui/workspace-dialog"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Checkbox } from "@/components/ui/checkbox"
import type { DuplicateStrategy } from "@core/enex/types"
import {
  DEFAULT_IMPORT_SETTINGS,
  DUPLICATE_STRATEGY_OPTIONS,
  IMPORT_SETTINGS_COPY,
} from "@core/enex/import-shared"

type ImportDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImport: (
    files: File[],
    settings: { duplicateStrategy: DuplicateStrategy; skipFileDuplicates: boolean }
  ) => void
}

export function ImportDialog({ open, onOpenChange, onImport }: ImportDialogProps) {
  const [isDragging, setIsDragging] = React.useState(false)
  const [duplicateStrategy, setDuplicateStrategy] =
    React.useState<DuplicateStrategy>(DEFAULT_IMPORT_SETTINGS.duplicateStrategy)
  const [skipFileDuplicates, setSkipFileDuplicates] =
    React.useState(DEFAULT_IMPORT_SETTINGS.skipFileDuplicates)
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([])

  React.useEffect(() => {
    if (open) {
      setSkipFileDuplicates(false)
    }
  }, [open])

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)

    const files = Array.from(event.dataTransfer?.files || []).filter((file) =>
      file.name.toLowerCase().endsWith(".enex")
    )
    setSelectedFiles(files)
  }

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []).filter((file) =>
      file.name.toLowerCase().endsWith(".enex")
    )
    setSelectedFiles(files)
  }

  const handleImport = () => {
    if (selectedFiles.length === 0) return
    onImport(selectedFiles, { duplicateStrategy, skipFileDuplicates })
    setSelectedFiles([])
    onOpenChange(false)
  }

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((files) => files.filter((_, i) => i !== index))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <WorkspaceDialogContent
        icon={<UploadSimple />}
        heading="Import ENEX file"
        description="Bring notes and tags from Evernote into your library."
      >
        <WorkspaceDialogBody className="space-y-5">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`relative rounded-xl border border-dashed py-5 text-center transition-colors focus-within:ring-2 focus-within:ring-ring ${
              isDragging ? "border-primary! bg-secondary" : "border-primary/40! bg-muted hover:bg-secondary/60"
            }`}
          >
            <input
              type="file"
              multiple
              accept=".enex"
              aria-label="Upload ENEX file"
              onChange={handleFileSelect}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
            <FolderOpen aria-hidden="true" className="mx-auto mb-2 size-7 text-primary" />
            <p className="text-sm font-semibold">
              {isDragging ? "Drop files here" : "Drag & drop .enex files"}
            </p>
            <p className="mt-1 text-[13px] text-muted-foreground">or <span className="font-medium text-primary underline underline-offset-2">browse files</span></p>
          </div>

          {selectedFiles.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold">Selected files ({selectedFiles.length})</p>
              <div className="max-h-32 divide-y overflow-y-auto rounded-lg border px-3">
                {selectedFiles.map((file, index) => (
                  <div key={index} className="flex items-center gap-2 py-1 text-sm">
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 truncate" title={file.name}>{file.name}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveFile(index)}
                      aria-label={`Remove ${file.name}`}
                    >
                      <X />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p id="duplicate-question" className="text-sm font-semibold">{IMPORT_SETTINGS_COPY.duplicateQuestion}</p>
            <RadioGroup
              aria-labelledby="duplicate-question"
              value={duplicateStrategy}
              onValueChange={(value: DuplicateStrategy) => setDuplicateStrategy(value)}
              className="gap-0 divide-y overflow-hidden rounded-xl border"
            >
              {DUPLICATE_STRATEGY_OPTIONS.map((option) => (
                <Label
                  key={option.value}
                  htmlFor={option.value}
                  className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm font-normal leading-5 hover:bg-muted has-[[data-state=checked]]:bg-secondary has-[[data-state=checked]]:font-medium has-[[data-state=checked]]:text-secondary-foreground"
                >
                  <RadioGroupItem value={option.value} id={option.value} className="shrink-0 border-muted-foreground/50! data-[state=checked]:border-primary!" />
                  {option.label}
                </Label>
              ))}
            </RadioGroup>
            <Label htmlFor="skip-file-duplicates" className="flex min-h-10 cursor-pointer items-center gap-3 px-3 text-sm font-normal leading-5">
              <Checkbox
                id="skip-file-duplicates"
                checked={skipFileDuplicates}
                onCheckedChange={(checked) => setSkipFileDuplicates(Boolean(checked))}
              />
              {IMPORT_SETTINGS_COPY.skipFileDuplicatesLabel}
            </Label>
          </div>
        </WorkspaceDialogBody>

        <WorkspaceDialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleImport} disabled={selectedFiles.length === 0}>
            <UploadSimple />
            Import {selectedFiles.length > 0 && `(${selectedFiles.length})`}
          </Button>
        </WorkspaceDialogFooter>
      </WorkspaceDialogContent>
    </Dialog>
  )
}
