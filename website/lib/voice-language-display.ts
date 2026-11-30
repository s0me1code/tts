/** Compact card display for voice language tags (filters keep full labels). */

export type VoiceLanguageDisplay = {
  flag: string
  /** Short code shown on cards, e.g. EN-US. */
  prefix: string
}

const BY_TAG: Record<string, VoiceLanguageDisplay> = {
  "American English": { flag: "🇺🇸", prefix: "EN-US" },
  "British English": { flag: "🇬🇧", prefix: "EN-GB" },
  "Mandarin Chinese": { flag: "🇨🇳", prefix: "ZH" },
  Japanese: { flag: "🇯🇵", prefix: "JA" },
  Spanish: { flag: "🇪🇸", prefix: "ES" },
  French: { flag: "🇫🇷", prefix: "FR" },
  Hindi: { flag: "🇮🇳", prefix: "HI" },
  Italian: { flag: "🇮🇹", prefix: "IT" },
  "Brazilian Portuguese": { flag: "🇧🇷", prefix: "PT" },
  German: { flag: "🇩🇪", prefix: "DE" },
  Dutch: { flag: "🇳🇱", prefix: "NL" },
  Korean: { flag: "🇰🇷", prefix: "KO" },
  Russian: { flag: "🇷🇺", prefix: "RU" },
}

export function voiceLanguageDisplay(
  tag: string | null | undefined
): VoiceLanguageDisplay | null {
  if (!tag) return null
  return BY_TAG[tag] ?? null
}

/** Known locale parentheticals that may appear in catalog names. */
const LOCALE_PAREN_RE = new RegExp(
  `\\s*\\((${Object.keys(BY_TAG)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|")})\\)\\s*$`,
  "i"
)

/**
 * Drop trailing "(American English)"-style locale from a display name.
 * Prefer matching the voice's language tag when provided.
 */
export function stripLocaleFromVoiceName(
  name: string,
  languageTag?: string | null
): string {
  if (languageTag) {
    const exact = ` (${languageTag})`
    if (name.endsWith(exact)) {
      return name.slice(0, -exact.length).trimEnd()
    }
  }
  return name.replace(LOCALE_PAREN_RE, "").trimEnd()
}
