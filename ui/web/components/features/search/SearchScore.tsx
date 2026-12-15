export function SearchScore({ value }: { value: number }) {
  const match = value >= 0.8 ? "high" : value >= 0.65 ? "medium" : "low"

  return (
    <span
      className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground data-[match=high]:bg-secondary data-[match=high]:text-secondary-foreground data-[match=medium]:bg-amber-50 data-[match=medium]:text-amber-800 dark:data-[match=medium]:bg-amber-950 dark:data-[match=medium]:text-amber-200"
      data-match={match}
      title="Relevance"
    >
      {Math.round(value * 100)}%
    </span>
  )
}
