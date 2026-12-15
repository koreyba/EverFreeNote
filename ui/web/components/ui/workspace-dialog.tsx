"use client"

import { useRef, type ComponentProps, type ReactNode } from "react"
import { cn } from "@ui/web/lib/utils"
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type WorkspaceDialogProps = ComponentProps<typeof DialogContent> & {
  icon: ReactNode
  heading: string
  description: ReactNode
  headerAction?: ReactNode
}

export function WorkspaceDialogContent({
  icon, heading, description, headerAction, className, children, ...props
}: WorkspaceDialogProps) {
  const titleRef = useRef<HTMLHeadingElement>(null)

  return (
    <DialogContent
      onOpenAutoFocus={(event) => {
        // Keep the keyboard closed and the first editable field unselected on open.
        if (!titleRef.current) return
        event.preventDefault()
        titleRef.current.focus()
      }}
      closeClassName="right-2 top-3 grid size-9 place-items-center rounded-lg hover:bg-muted focus:ring-1 focus:ring-offset-0 sm:right-3 sm:top-4"
      overlayClassName="bg-black/45 backdrop-blur-[2px] dark:bg-black/65"
      className={cn(
        "flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-h-[calc(100dvh-3rem)]",
        "[&_[role=checkbox]]:shadow-none [&_input]:min-w-0",
        className
      )}
      {...props}
    >
      <DialogHeader className="shrink-0 flex-row items-start gap-3 space-y-0 border-b py-4 pl-4 pr-11 text-left sm:py-5 sm:pl-6 sm:pr-14">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground [&>svg]:size-5">
          {icon}
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <DialogTitle ref={titleRef} tabIndex={-1} className="text-base leading-5 outline-none sm:text-lg sm:leading-6">
              {heading}
            </DialogTitle>
            <DialogDescription className="mt-1 text-[13px] leading-[1.4]">{description}</DialogDescription>
          </div>
          {headerAction}
        </div>
      </DialogHeader>
      {children}
    </DialogContent>
  )
}

export function WorkspaceDialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("min-h-0 overflow-y-auto overscroll-contain p-4 [overflow-wrap:anywhere] [scrollbar-width:thin] sm:px-6 sm:py-5", className)}
      {...props}
    />
  )
}

export function WorkspaceDialogFooter({ className, ...props }: ComponentProps<typeof DialogFooter>) {
  return (
    <DialogFooter
      className={cn("shrink-0 flex-row flex-wrap items-center justify-end gap-2 border-t px-4 py-3 sm:space-x-0 sm:px-6 sm:py-4 [&>button]:max-sm:h-10", className)}
      {...props}
    />
  )
}
