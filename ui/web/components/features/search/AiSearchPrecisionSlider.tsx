import { Slider } from "@/components/ui/slider"
import {
  RAG_SEARCH_THRESHOLD_MAX,
  RAG_SEARCH_THRESHOLD_MIN,
  RAG_SEARCH_THRESHOLD_STEP,
} from "@core/rag/searchSettings"
import { cn } from "@ui/web/lib/utils"

interface AiSearchPrecisionSliderProps {
  value: number
  disabled?: boolean
  topK: number
  onChange: (value: number) => void
  onCommit: (value: number) => void
}

export function AiSearchPrecisionSlider({
  value,
  disabled = false,
  topK,
  onChange,
  onCommit,
}: AiSearchPrecisionSliderProps) {
  return (
    <div className={cn("space-y-2 px-1 pb-1", disabled && "opacity-70")}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium">Precision <span className="ml-1 tabular-nums text-secondary-foreground">{value.toFixed(2)}</span></span>
        <span className="text-muted-foreground">Top K {topK}</span>
      </div>
      <Slider
        min={RAG_SEARCH_THRESHOLD_MIN}
        max={RAG_SEARCH_THRESHOLD_MAX}
        step={RAG_SEARCH_THRESHOLD_STEP}
        value={[value]}
        onValueChange={(values) => onChange(values[0] ?? value)}
        onValueCommit={(values) => onCommit(values[0] ?? value)}
        disabled={disabled}
        aria-label="Precision"
      />

      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>More results</span>
        <span>Closer matches</span>
      </div>
    </div>
  )
}
