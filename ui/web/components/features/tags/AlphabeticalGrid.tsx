"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@ui/web/lib/utils"

interface AlphabeticalGridProps {
  readonly availableLetters: string[]
  readonly selectedLetter: string | null
  readonly onSelectLetter: (letter: string | null) => void
  readonly onJumpToLetter?: (letter: string) => void
  readonly className?: string
}

export function AlphabeticalGrid({
  availableLetters,
  selectedLetter,
  onSelectLetter,
  onJumpToLetter,
  className,
}: AlphabeticalGridProps) {
  const handleClickLetter = (letter: string) => {
    onSelectLetter(letter)
    if (onJumpToLetter) {
      onJumpToLetter(letter)
    }
  }

  return (
    <div
      data-testid="alphabetical-grid"
      className={cn(
        "flex items-center gap-1.5 py-1 overflow-x-auto scrollbar-none max-w-full touch-pan-x sm:flex-wrap",
        className
      )}
    >
      <Button
        aria-pressed={selectedLetter === null}
        variant={selectedLetter === null ? "default" : "ghost"}
        size="sm"
        onClick={() => onSelectLetter(null)}
        className="h-10 md:h-8 text-sm px-3 rounded-lg shrink-0 font-medium transition-all"
      >
        All
      </Button>

      {availableLetters.map((letter) => {
        const isSelected = selectedLetter === letter
        return (
          <Button
            key={letter}
            aria-pressed={isSelected}
            variant={isSelected ? "default" : "ghost"}
            size="sm"
            onClick={() => handleClickLetter(letter)}
            className={cn(
              "h-10 md:h-8 min-w-10 md:min-w-8 text-sm px-2.5 rounded-lg shrink-0 font-medium transition-all",
              isSelected && "shadow-sm"
            )}
            data-testid={`letter-jump-${letter}`}
          >
            {letter}
          </Button>
        )
      })}
    </div>
  )
}
