import { ArrowUpRight } from "@phosphor-icons/react"
import { ChunkSnippet } from './ChunkSnippet'
import { SearchScore } from "@/components/features/search/SearchScore"
import { getRagChunkBodyLength } from '@core/rag/chunkTemplate'
import type { RagChunk } from '@core/types/ragSearch'
import { useNoteDragSource } from '@ui/web/providers/NoteDragProvider'

interface ChunkSearchItemProps {
  chunk: RagChunk
  onOpenInContext: (noteId: string, charOffset: number, chunkLength: number) => void
  highlightQuery?: string
}

export function ChunkSearchItem({ chunk, onOpenInContext, highlightQuery = '' }: ChunkSearchItemProps) {
  const drag = useNoteDragSource()
  const chunkText = chunk.bodyContent ?? chunk.content ?? ''
  const chunkLength = Math.max(1, getRagChunkBodyLength(chunkText))
  const handleOpen = () => onOpenInContext(chunk.noteId, chunk.charOffset, chunkLength)

  return (
    <div
      role="listitem"
      draggable={drag.enabled}
      onDragStart={event => drag.start(event, { noteId: chunk.noteId })}
      className="search-result group relative overflow-hidden rounded-xl border border-input bg-card transition-colors hover:border-primary/45"
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open fragment from "${chunk.noteTitle || 'Untitled'}" in context`}
        className="relative p-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50"
        onClick={handleOpen}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          handleOpen()
        }}
      >
        <ArrowUpRight className="absolute bottom-2.5 right-2.5 h-3 w-3 text-primary opacity-0 group-hover:opacity-60 transition-opacity" />

        {/* Note title + score */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 className="text-sm font-semibold leading-snug text-foreground flex-1 line-clamp-2">
            {chunk.noteTitle || 'Untitled'}
          </h3>
          <SearchScore value={chunk.similarity} />
        </div>

        {/* Snippet — primary content */}
        <ChunkSnippet
          content={chunkText}
          className="text-[13px] leading-relaxed text-muted-foreground"
          highlightQuery={highlightQuery}
        />

      </div>
    </div>
  )
}
