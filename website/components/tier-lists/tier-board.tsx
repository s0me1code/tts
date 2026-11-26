"use client"

import * as React from "react"
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import type { VoiceCard } from "@/db/voice-types"
import type { Visibility } from "@/db/schema"
import {
  TIER_COLORS,
  TIER_LIST_TIERS,
  dragSourceId,
  emptyTierBoard,
  moveVoice,
  removeVoice,
  resolveDrop,
  tierLabel,
  type DragSource,
  type DropTarget,
  type TierBoard,
  type TierListTier,
} from "@/lib/tier-list"

const GENDER_TAGS = ["Female", "Male"] as const

function voiceMatches(
  voice: VoiceCard,
  search: string,
  genders: Set<string>
): boolean {
  const q = search.trim().toLowerCase()
  if (q && !voice.name.toLowerCase().includes(q)) return false
  if (genders.size > 0 && !voice.tags.some((tag) => genders.has(tag))) {
    return false
  }
  return true
}

function VoiceChip({
  voice,
  className,
  testId,
  trailing,
}: {
  voice: VoiceCard
  className?: string
  testId?: string
  trailing?: React.ReactNode
}) {
  return (
    <div className={className} data-testid={testId}>
      {trailing}
      <p className={cn("font-medium text-foreground", trailing && "pr-5")}>
        {voice.name}
      </p>
      <p className="text-xs text-muted-foreground">{voice.modelName}</p>
    </div>
  )
}

function BankCard({
  voice,
  disabled,
}: {
  voice: VoiceCard
  disabled?: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `bank:${voice.id}`,
      data: { from: "bank", id: voice.id } satisfies DragSource,
      disabled,
    })

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
      }}
      className={cn(
        "cursor-grab rounded-lg border border-border bg-card px-2.5 py-2 text-sm shadow-sm active:cursor-grabbing",
        isDragging && "opacity-40",
        disabled && "cursor-default opacity-60"
      )}
      {...attributes}
      {...listeners}
      data-testid={`tier-bank-${voice.engineVoiceId}`}
    >
      <p className="font-medium text-foreground">{voice.name}</p>
      <p className="text-xs text-muted-foreground">{voice.modelName}</p>
    </div>
  )
}

function RosterCard({
  voice,
  disabled,
  onRemove,
}: {
  voice: VoiceCard
  disabled?: boolean
  onRemove?: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({
      id: `roster:${voice.id}`,
      data: { from: "roster", id: voice.id } satisfies DragSource,
      disabled,
    })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={cn(
        "relative w-40 cursor-grab rounded-lg border border-border bg-background px-2.5 py-2 text-sm shadow-sm active:cursor-grabbing",
        isDragging && "opacity-40",
        disabled && "cursor-default"
      )}
      {...attributes}
      {...listeners}
      data-testid={`tier-roster-${voice.engineVoiceId}`}
    >
      {!disabled && onRemove ? (
        <button
          type="button"
          className="absolute top-1 right-1 rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={`Remove ${voice.name}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            onRemove()
          }}
        >
          <HugeiconsIcon
            icon={Cancel01Icon}
            strokeWidth={2}
            className="size-3.5"
          />
        </button>
      ) : null}
      <p className="pr-5 font-medium text-foreground">{voice.name}</p>
      <p className="text-xs text-muted-foreground">{voice.modelName}</p>
    </div>
  )
}

function TierRow({
  tier,
  board,
  voicesById,
  readOnly,
  onRemove,
}: {
  tier: TierListTier
  board: TierBoard
  voicesById: Record<string, VoiceCard>
  readOnly: boolean
  onRemove: (id: string) => void
}) {
  const ids = board[tier]
  const { setNodeRef, isOver } = useDroppable({
    id: `tier:${tier}`,
    data: { zone: "tier", tier } satisfies DropTarget,
    disabled: readOnly,
  })

  return (
    <div className="flex min-h-16 overflow-hidden rounded-lg border border-border">
      <div
        className={cn(
          "flex w-16 shrink-0 items-center justify-center text-lg font-bold",
          TIER_COLORS[tier],
          tier === "unranked" && "text-xs font-medium"
        )}
      >
        {tierLabel(tier)}
      </div>
      <SortableContext
        id={tier}
        items={ids.map((id) => `roster:${id}`)}
        strategy={rectSortingStrategy}
      >
        <div
          ref={setNodeRef}
          className={cn(
            "flex flex-1 flex-wrap content-start gap-1.5 p-1.5 transition-colors",
            isOver && !readOnly && "bg-primary/5"
          )}
        >
          {ids.length === 0 ? (
            <span className="self-center px-2 text-xs text-muted-foreground">
              {tier === "unranked"
                ? "Drop voices from the bank here"
                : "Empty"}
            </span>
          ) : null}
          {ids.map((id) => {
            const voice = voicesById[id]
            if (!voice) return null
            return (
              <RosterCard
                key={id}
                voice={voice}
                disabled={readOnly}
                onRemove={() => onRemove(id)}
              />
            )
          })}
        </div>
      </SortableContext>
    </div>
  )
}

/** SSR-safe shell: no dnd-kit hooks (avoids DndDescribedBy id mismatches). */
function TierBoardStatic({
  bankVoices,
  board,
  voicesById,
  readOnly,
  search,
  genders,
  onSearch,
  onToggleGender,
}: {
  bankVoices: VoiceCard[]
  board: TierBoard
  voicesById: Record<string, VoiceCard>
  readOnly: boolean
  search: string
  genders: Set<string>
  onSearch: (value: string) => void
  onToggleGender: (tag: string) => void
}) {
  return (
    <div className="grid min-h-0 flex-1 gap-4 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border">
        <div className="border-b border-border px-3 py-2">
          <h2 className="font-heading text-base font-medium">Voice bank</h2>
          <p className="text-xs text-muted-foreground">Drag voices onto tiers</p>
          {!readOnly ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <Input
                value={search}
                onChange={(event) => onSearch(event.target.value)}
                placeholder="Search voices"
                className="h-8"
              />
              {GENDER_TAGS.map((tag) => {
                const selected = genders.has(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onToggleGender(tag)}
                    className={cn(
                      "rounded-md px-2 py-1 text-xs",
                      selected
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {tag}
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
          {bankVoices.map((voice) => (
            <VoiceChip
              key={voice.id}
              voice={voice}
              testId={`tier-bank-${voice.engineVoiceId}`}
              className="rounded-lg border border-border bg-card px-2.5 py-2 text-sm shadow-sm"
            />
          ))}
        </div>
      </section>

      <section className="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
        {TIER_LIST_TIERS.map((tier) => {
          const ids = board[tier]
          return (
            <div
              key={tier}
              className="flex min-h-16 overflow-hidden rounded-lg border border-border"
            >
              <div
                className={cn(
                  "flex w-16 shrink-0 items-center justify-center text-lg font-bold",
                  TIER_COLORS[tier],
                  tier === "unranked" && "text-xs font-medium"
                )}
              >
                {tierLabel(tier)}
              </div>
              <div className="flex flex-1 flex-wrap content-start gap-1.5 p-1.5">
                {ids.length === 0 ? (
                  <span className="self-center px-2 text-xs text-muted-foreground">
                    {tier === "unranked"
                      ? "Drop voices from the bank here"
                      : "Empty"}
                  </span>
                ) : null}
                {ids.map((id) => {
                  const voice = voicesById[id]
                  if (!voice) return null
                  return (
                    <VoiceChip
                      key={id}
                      voice={voice}
                      testId={`tier-roster-${voice.engineVoiceId}`}
                      className="relative w-40 rounded-lg border border-border bg-background px-2.5 py-2 text-sm shadow-sm"
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </section>
    </div>
  )
}

function TierBoardDnD({
  bankVoices,
  board,
  voicesById,
  readOnly,
  search,
  genders,
  onSearch,
  onToggleGender,
  onBoardChange,
}: {
  bankVoices: VoiceCard[]
  board: TierBoard
  voicesById: Record<string, VoiceCard>
  readOnly: boolean
  search: string
  genders: Set<string>
  onSearch: (value: string) => void
  onToggleGender: (tag: string) => void
  onBoardChange: (board: TierBoard) => void
}) {
  const [dragging, setDragging] = React.useState<DragSource | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  )
  const { setNodeRef: setBankRef, isOver: bankOver } = useDroppable({
    id: "bank",
    data: { zone: "bank" } satisfies DropTarget,
    disabled: readOnly,
  })

  function onDragStart(event: DragStartEvent) {
    const data = event.active.data.current as DragSource | undefined
    if (data) setDragging(data)
  }

  function onDragEnd(event: DragEndEvent) {
    setDragging(null)
    if (readOnly) return
    const source = event.active.data.current as DragSource | undefined
    const over = event.over
    if (!source || !over) return

    let target = over.data.current as DropTarget | undefined
    if (!target) {
      const overId = String(over.id)
      if (overId.startsWith("tier:")) {
        target = {
          zone: "tier",
          tier: overId.slice(5) as TierListTier,
        }
      } else if (overId.startsWith("roster:")) {
        target = { zone: "card", id: overId.slice(7) }
      } else if (overId === "bank") {
        target = { zone: "bank" }
      }
    }
    if (!target) return

    const action = resolveDrop(source, target, board)
    if (!action) return
    if (action.type === "unrank") {
      onBoardChange(removeVoice(board, dragSourceId(source)))
      return
    }
    onBoardChange(
      moveVoice(board, dragSourceId(source), action.tier, action.index)
    )
  }

  const dragVoice = dragging ? voicesById[dragSourceId(dragging)] : null

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <div className="grid min-h-0 flex-1 gap-4 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <section
          ref={setBankRef}
          className={cn(
            "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border",
            bankOver && !readOnly && "ring-2 ring-destructive/40"
          )}
        >
          <div className="border-b border-border px-3 py-2">
            <h2 className="font-heading text-base font-medium">Voice bank</h2>
            <p className="text-xs text-muted-foreground">
              Drag voices onto tiers
              {bankOver && !readOnly ? " · drop here to remove" : ""}
            </p>
            {!readOnly ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <Input
                  value={search}
                  onChange={(event) => onSearch(event.target.value)}
                  placeholder="Search voices"
                  className="h-8"
                />
                {GENDER_TAGS.map((tag) => {
                  const selected = genders.has(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onToggleGender(tag)}
                      className={cn(
                        "rounded-md px-2 py-1 text-xs",
                        selected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {tag}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
            {bankVoices.map((voice) => (
              <BankCard key={voice.id} voice={voice} disabled={readOnly} />
            ))}
          </div>
        </section>

        <section className="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
          {TIER_LIST_TIERS.map((tier) => (
            <TierRow
              key={tier}
              tier={tier}
              board={board}
              voicesById={voicesById}
              readOnly={readOnly}
              onRemove={(id) => onBoardChange(removeVoice(board, id))}
            />
          ))}
        </section>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragVoice ? (
          <div className="w-52 rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-lg">
            <p className="font-medium">{dragVoice.name}</p>
            <p className="text-xs text-muted-foreground">
              {dragVoice.modelName}
            </p>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

export function TierListEditor({
  voices,
  initialBoard,
  initialName,
  initialVisibility,
  readOnly,
  onSave,
  savingLabel = "Save tier list",
}: {
  voices: VoiceCard[]
  initialBoard?: TierBoard
  initialName?: string
  initialVisibility?: Visibility
  readOnly?: boolean
  onSave?: (input: {
    name: string
    visibility: Visibility
    board: TierBoard
  }) => Promise<void>
  savingLabel?: string
}) {
  const readOnlyMode = Boolean(readOnly)
  const voicesById = React.useMemo(
    () => Object.fromEntries(voices.map((voice) => [voice.id, voice])),
    [voices]
  )
  const [board, setBoard] = React.useState<TierBoard>(
    () => initialBoard ?? emptyTierBoard()
  )
  const [name, setName] = React.useState(initialName ?? "")
  const [visibility, setVisibility] = React.useState<Visibility>(
    initialVisibility ?? "private"
  )
  const [search, setSearch] = React.useState("")
  const [genders, setGenders] = React.useState<Set<string>>(() => new Set())
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  // Client-only dnd-kit mount: SSR and hydrate use the static board first.
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  const rankedIds = React.useMemo(() => {
    const set = new Set<string>()
    for (const tier of TIER_LIST_TIERS) {
      for (const id of board[tier]) set.add(id)
    }
    return set
  }, [board])

  const bankVoices = React.useMemo(
    () =>
      voices.filter(
        (voice) =>
          !rankedIds.has(voice.id) && voiceMatches(voice, search, genders)
      ),
    [voices, rankedIds, search, genders]
  )

  function onToggleGender(tag: string) {
    setGenders((prev) => {
      const next = new Set(prev)
      if (next.has(tag)) next.delete(tag)
      else next.add(tag)
      return next
    })
  }

  async function save() {
    if (!onSave) return
    setSaving(true)
    setError(null)
    try {
      await onSave({ name, visibility, board })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setSaving(false)
    }
  }

  const boardProps = {
    bankVoices,
    board,
    voicesById,
    readOnly: readOnlyMode,
    search,
    genders,
    onSearch: setSearch,
    onToggleGender,
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
      {!readOnlyMode ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-56 flex-1 flex-col gap-1">
            <Label htmlFor="tier-list-name">Name</Label>
            <Input
              id="tier-list-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="My voice rankings"
              required
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="tier-list-visibility">Visibility</Label>
            <select
              id="tier-list-visibility"
              value={visibility}
              onChange={(event) =>
                setVisibility(event.target.value as Visibility)
              }
              className="h-9 rounded-4xl border border-border bg-input/30 px-3 text-sm"
            >
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </div>
          <Button
            type="button"
            onClick={() => void save()}
            disabled={saving || !name.trim()}
          >
            {saving ? "Saving…" : savingLabel}
          </Button>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
      ) : null}

      {mounted ? (
        <TierBoardDnD {...boardProps} onBoardChange={setBoard} />
      ) : (
        <TierBoardStatic {...boardProps} />
      )}
    </div>
  )
}
