"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  GridViewIcon,
  LeftToRightListBulletIcon,
  PauseIcon,
  PlayIcon,
  TableIcon,
} from "@hugeicons/core-free-icons"
import { motion } from "motion/react"

import {
  AddToCollectionButton,
  type CollectionPickerItem,
} from "@/components/collections/add-to-collection-button"
import { VoteButton } from "@/components/votes/vote-button"
import { Checkbox } from "@/components/ui/checkbox"
import { easeInOutTransition } from "@/lib/animation"
import { DELIVERY_LABELS } from "@/lib/voice-affordability"
import {
  stripLocaleFromVoiceName,
  voiceLanguageDisplay,
} from "@/lib/voice-language-display"
import { cn } from "@/lib/utils"
import type { VoteState } from "@/db/votes"
import type { VoiceCard } from "@/db/voice-types"

/* -------------------------------------------------------------------------- */
/* Views                                                                      */
/* -------------------------------------------------------------------------- */

export const VOICE_VIEWS = [
  { id: "cards", label: "Cards", icon: GridViewIcon },
  { id: "compact", label: "Compact", icon: LeftToRightListBulletIcon },
  { id: "table", label: "Table", icon: TableIcon },
] as const

export type VoiceViewId = (typeof VOICE_VIEWS)[number]["id"]

export const DEFAULT_VOICE_VIEW: VoiceViewId = "cards"

const VIEW_STORAGE_KEY = "tts.browse-voices.view"
const LEGACY_STORAGE_KEYS = [
  "tts.browse-voices.card-layout",
  "tts.browse-voices.card-structure",
  "tts.browse-voices.card-skin",
  "tts.browse-voices.card-design",
]

export function readStoredVoiceView(): VoiceViewId | null {
  if (typeof window === "undefined") return null
  try {
    for (const key of LEGACY_STORAGE_KEYS) window.localStorage.removeItem(key)
    const view = window.localStorage.getItem(VIEW_STORAGE_KEY)
    return VOICE_VIEWS.find((item) => item.id === view)?.id ?? null
  } catch {
    return null
  }
}

export function writeStoredVoiceView(id: VoiceViewId) {
  try {
    window.localStorage.setItem(VIEW_STORAGE_KEY, id)
  } catch {
    /* storage unavailable */
  }
}

/* -------------------------------------------------------------------------- */
/* Studio look (locked)                                                       */
/* -------------------------------------------------------------------------- */

const CARD_RADIUS = "[--card-radius:1.225rem]"
const CARD =
  `${CARD_RADIUS} border-border bg-muted/30 text-foreground hover:bg-muted/55`
const CARD_SELECTED = "bg-muted/80 outline-foreground hover:bg-muted/80"
const CARD_CHECKED = "outline-foreground/35"
const NAME = "font-heading font-medium"
const SECONDARY = "text-muted-foreground"
const RULE = "border-border"
const GLYPH =
  "rounded-full bg-background text-foreground ring-1 ring-border ring-inset"
const GLYPH_ON = "rounded-full bg-foreground text-background"
const CONTROL =
  "border-border bg-background text-foreground hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90"
const CHECKBOX = "border-foreground/35 bg-background"
const FOCUS = "focus-visible:after:outline-ring"

const GENDER_TAG_NAMES = new Set<string>(["Female", "Male"])
const DELIVERY_TAG_NAMES = new Set<string>(Object.values(DELIVERY_LABELS))
/** Flag emoji size on voice cards — tweak this class to resize. */
const LANGUAGE_FLAG_SIZE = "text-[1.15rem]"

function voiceAccent(gender: string | undefined): string {
  if (gender === "Female") return "oklch(0.62 0.15 40)"
  if (gender === "Male") return "oklch(0.56 0.1 250)"
  return "oklch(0.6 0.03 60)"
}

type CardParts = {
  voice: VoiceCard
  gender: string | undefined
  language: string | undefined
  delivery: string
  selected: boolean
  playing: boolean
  checked: boolean
  onSelect: () => void
  onCheckedChange: (next: boolean) => void
  signedIn: boolean
  collections: CollectionPickerItem[]
  vote: VoteState | null
  canVote: boolean
  hasCheck: boolean
  hasActions: boolean
  /** Whether any voice on the page can show actions. Keeps table columns aligned. */
  hasActionsColumn: boolean
}

type SlotProps = { p: CardParts; className?: string }

/**
 * The card's one select target. It holds all the text, and its `::after`
 * stretches over the whole card so gaps between slots still select. The other
 * controls sit above that layer in their own slots.
 */
function Body({
  p,
  className,
  children,
}: SlotProps & { children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={p.onSelect}
      data-testid={`voice-card-${p.voice.engineVoiceId}`}
      aria-pressed={p.selected}
      className={cn(
        "min-w-0 cursor-pointer text-left outline-none",
        "after:absolute after:inset-0 after:rounded-[var(--card-radius)]",
        "focus-visible:after:outline-2 focus-visible:after:-outline-offset-2",
        FOCUS,
        className
      )}
    >
      {children}
    </button>
  )
}

function displayVoiceName(p: CardParts): string {
  return stripLocaleFromVoiceName(p.voice.name, p.language)
}

function LanguageMark({
  language,
  className,
}: {
  language: string | undefined
  className?: string
}) {
  const display = voiceLanguageDisplay(language)
  if (!language) return <span className={className}>—</span>
  if (!display) return <span className={className}>{language}</span>
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 normal-case tracking-normal",
        className
      )}
      title={language}
    >
      <span aria-hidden className={cn("leading-none", LANGUAGE_FLAG_SIZE)}>
        {display.flag}
      </span>
      <span>{display.prefix}</span>
    </span>
  )
}

function Name({ p, className }: SlotProps) {
  const name = displayVoiceName(p)
  return (
    <span
      data-card-slot="name"
      title={p.voice.name}
      className={cn(
        "block min-w-0 [overflow-wrap:anywhere]",
        NAME,
        className
      )}
    >
      {name}
    </span>
  )
}

function GenderDot() {
  return (
    <span
      aria-hidden
      className="size-1.5 shrink-0 rounded-full bg-[color:var(--voice-accent)]"
    />
  )
}

function MetaLine({
  p,
  include = {},
  className,
}: {
  p: CardParts
  include?: { delivery?: boolean; model?: boolean }
  className?: string
}) {
  const parts: React.ReactNode[] = []
  if (p.gender) parts.push(<span key="gender">{p.gender}</span>)
  if (p.language) {
    parts.push(<LanguageMark key="lang" language={p.language} />)
  }
  if (include.delivery) parts.push(<span key="delivery">{p.delivery}</span>)
  if (include.model) {
    parts.push(<span key="model">{p.voice.modelName}</span>)
  }
  if (parts.length === 0) return null
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      {parts.map((part, index) => (
        <React.Fragment key={`meta-${index}`}>
          {index > 0 ? <span aria-hidden>·</span> : null}
          {part}
        </React.Fragment>
      ))}
    </span>
  )
}

/** Fixed-size state marker, so selecting a card never reflows it. */
function PreviewGlyph({ p, className }: SlotProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-8 shrink-0 place-items-center transition-colors",
        p.selected ? GLYPH_ON : GLYPH,
        !p.voice.hasProcessedSample && "opacity-40",
        className
      )}
    >
      <HugeiconsIcon
        icon={p.playing ? PauseIcon : PlayIcon}
        strokeWidth={2}
        className="size-4"
      />
    </span>
  )
}

function Actions({ p, className }: SlotProps) {
  if (!p.hasActions) return null
  return (
    <div
      className={cn("relative z-[1] flex shrink-0 items-center gap-1", className)}
    >
      <AddToCollectionButton
        voiceId={p.voice.id}
        testId={`add-to-collection-${p.voice.engineVoiceId}`}
        signedIn={p.signedIn}
        collections={p.collections}
        className={CONTROL}
      />
      <VoteButton
        target="voice"
        targetId={p.voice.id}
        initial={p.vote}
        canVote={p.canVote}
        className={CONTROL}
      />
    </div>
  )
}

function Check({ p, className }: SlotProps) {
  if (!p.hasCheck) return null
  return (
    <div
      className={cn(
        "relative z-[1] grid size-8 shrink-0 place-items-center",
        className
      )}
    >
      <Checkbox
        checked={p.checked}
        onCheckedChange={(value) => p.onCheckedChange(value === true)}
        aria-label={`Select ${p.voice.name} for collection`}
        data-testid={`voice-check-${p.voice.engineVoiceId}`}
        className={cn("size-5 after:-inset-1.5", CHECKBOX)}
      />
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* The three views                                                            */
/* -------------------------------------------------------------------------- */

function CardsView({ p }: { p: CardParts }) {
  return (
    <>
      <Body p={p} className="flex flex-1 flex-col gap-1.5 p-3">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              "flex min-w-0 flex-1 items-center gap-1.5 text-[0.6875rem] font-medium tracking-[0.12em] uppercase",
              SECONDARY
            )}
          >
            {p.gender || p.language ? (
              <>
                {p.gender ? <GenderDot /> : null}
                <MetaLine p={p} className="truncate" />
              </>
            ) : null}
          </span>
          <PreviewGlyph p={p} />
        </span>
        <Name p={p} className="line-clamp-2 text-xl leading-tight" />
        <span className={cn("mt-auto block min-w-0 truncate pt-1.5 text-sm", SECONDARY)}>
          {p.voice.modelName} · {p.delivery}
        </span>
      </Body>
      {p.hasCheck || p.hasActions ? (
        <div
          className={cn(
            "flex min-h-12 shrink-0 items-center gap-2 border-t px-3 py-2",
            RULE
          )}
        >
          <Check p={p} />
          <Actions p={p} className="ml-auto" />
        </div>
      ) : null}
    </>
  )
}

function CompactView({ p }: { p: CardParts }) {
  return (
    <>
      <Check p={p} />
      <Body p={p} className="flex flex-1 flex-col py-0.5">
        <Name p={p} className="truncate text-base leading-snug" />
        <MetaLine
          p={p}
          include={{ delivery: true, model: true }}
          className={cn("truncate text-xs", SECONDARY)}
        />
      </Body>
      <Actions p={p} />
    </>
  )
}

const TABLE_COLUMNS =
  "@2xl:grid-cols-[2rem_minmax(0,2.4fr)_minmax(0,0.7fr)_minmax(0,1.2fr)_minmax(0,1fr)]"
const TABLE_ACTIONS_COLUMN = "flex min-w-[6.75rem] shrink-0 justify-end"

function TableView({ p }: { p: CardParts }) {
  const cell = "hidden min-w-0 truncate text-sm @2xl:block"
  return (
    <>
      <Check p={p} />
      <Body
        p={p}
        className={cn(
          "grid flex-1 grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3",
          TABLE_COLUMNS
        )}
      >
        <PreviewGlyph p={p} />
        <span className="block min-w-0">
          <Name p={p} className="truncate text-base leading-snug" />
          <MetaLine
            p={p}
            include={{ delivery: true, model: true }}
            className={cn("truncate text-xs @2xl:hidden", SECONDARY)}
          />
          <span className={cn("hidden truncate text-xs @2xl:block", SECONDARY)}>
            {p.voice.modelName}
          </span>
        </span>
        <span className="hidden min-w-0 items-center gap-1.5 text-sm @2xl:flex">
          {p.gender ? <GenderDot /> : null}
          <span className="truncate">{p.gender ?? "—"}</span>
        </span>
        <span className={cell}>
          <LanguageMark language={p.language} />
        </span>
        <span className={cell}>{p.delivery}</span>
      </Body>
      {p.hasActionsColumn ? (
        <div className={TABLE_ACTIONS_COLUMN}>
          <Actions p={p} />
        </div>
      ) : null}
    </>
  )
}

const VIEW_IMPL: Record<
  VoiceViewId,
  {
    shell: string
    grid: string
    Render: React.ComponentType<{ p: CardParts }>
  }
> = {
  cards: {
    shell: "flex-col",
    grid: "grid-cols-[repeat(auto-fill,minmax(14.5rem,1fr))] gap-3",
    Render: CardsView,
  },
  compact: {
    shell: "flex-row items-center gap-2 px-3 py-2",
    grid: "grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-2",
    Render: CompactView,
  },
  table: {
    shell: "@container flex-row items-center gap-3 px-3 py-2",
    grid: "grid-cols-[minmax(18rem,1fr)] gap-1.5",
    Render: TableView,
  },
}

export function voiceGridClass(view: VoiceViewId): string {
  return VIEW_IMPL[view].grid
}

/** Column labels for the table view. Render it as the grid's first child. */
export function VoiceTableHeader({
  hasCheck,
  hasActionsColumn,
}: {
  hasCheck: boolean
  hasActionsColumn: boolean
}) {
  return (
    <div
      aria-hidden
      className="@container sticky top-0 z-[5] bg-background"
      data-testid="voice-table-header"
    >
      <div className="hidden items-center gap-3 border border-transparent px-3 py-2 text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase @2xl:flex">
        {hasCheck ? <span className="size-8 shrink-0" /> : null}
        <div
          className={cn(
            "grid min-w-0 flex-1 items-center gap-x-3",
            TABLE_COLUMNS
          )}
        >
          <span />
          <span className="truncate">Voice</span>
          <span className="truncate">Gender</span>
          <span className="truncate">Language</span>
          <span className="truncate">Delivery</span>
        </div>
        {hasActionsColumn ? <span className={TABLE_ACTIONS_COLUMN} /> : null}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Card                                                                       */
/* -------------------------------------------------------------------------- */

export function BrowseVoiceCard({
  voice,
  view,
  selected,
  playing,
  onSelect,
  checked,
  onCheckedChange,
  index,
  signedIn,
  collections,
  vote,
  canVote,
  onVisibleSample,
}: {
  voice: VoiceCard
  view: VoiceViewId
  selected: boolean
  playing: boolean
  onSelect: () => void
  checked: boolean
  onCheckedChange: (next: boolean) => void
  index: number
  signedIn: boolean
  collections: CollectionPickerItem[]
  vote: VoteState | null
  canVote: boolean
  onVisibleSample?: (voice: VoiceCard, visible: boolean) => void
}) {
  const rootRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const node = rootRef.current
    if (!node || !onVisibleSample || !voice.hasProcessedSample) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          onVisibleSample(voice, entry.isIntersecting)
        }
      },
      { root: null, rootMargin: "80px", threshold: 0.15 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [onVisibleSample, voice])

  const impl = VIEW_IMPL[view]
  const gender = voice.tags.find((tag) => GENDER_TAG_NAMES.has(tag))
  const hasSave = !signedIn || collections.some((item) => item.isFavorites)

  const parts: CardParts = {
    voice,
    gender,
    language: voice.tags.find(
      (tag) => !GENDER_TAG_NAMES.has(tag) && !DELIVERY_TAG_NAMES.has(tag)
    ),
    delivery: DELIVERY_LABELS[voice.delivery],
    selected,
    playing,
    checked,
    onSelect,
    onCheckedChange,
    signedIn,
    collections,
    vote,
    canVote,
    hasCheck: signedIn,
    hasActions: hasSave || (canVote && vote != null),
    hasActionsColumn: hasSave || canVote,
  }

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...easeInOutTransition, delay: Math.min(index, 12) * 0.03 }}
      className="flex min-w-0"
    >
      <div
        data-voice-card
        data-view={view}
        data-selected={selected ? "" : undefined}
        style={{ "--voice-accent": voiceAccent(gender) } as React.CSSProperties}
        className={cn(
          "group/card relative isolate flex w-full min-w-0 overflow-hidden rounded-[var(--card-radius)] border transition-colors",
          "outline-2 -outline-offset-2 outline-transparent",
          CARD,
          selected ? CARD_SELECTED : checked ? CARD_CHECKED : null,
          impl.shell
        )}
      >
        <impl.Render p={parts} />
      </div>
    </motion.div>
  )
}

/* -------------------------------------------------------------------------- */
/* View switch (filter pane)                                                  */
/* -------------------------------------------------------------------------- */

export function VoiceViewSwitch({
  view,
  onChange,
}: {
  view: VoiceViewId
  onChange: (next: VoiceViewId) => void
}) {
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="text-sm font-medium text-muted-foreground">
        View as
      </legend>
      <div
        role="radiogroup"
        aria-label="Voice view"
        className="grid grid-cols-3 gap-1 rounded-lg bg-muted/60 p-1"
      >
        {VOICE_VIEWS.map((item) => {
          const active = item.id === view
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`voice-view-${item.id}`}
              onClick={() => onChange(item.id)}
              className={cn(
                "flex min-w-0 flex-col items-center gap-1 rounded-md px-1 py-2 text-sm transition-colors",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground/80 hover:bg-muted hover:text-foreground"
              )}
            >
              <HugeiconsIcon
                aria-hidden
                icon={item.icon}
                strokeWidth={2}
                className="size-4"
              />
              <span className="truncate">{item.label}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
