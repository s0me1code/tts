import {
  ARCHIVE_API_PATHS,
  ARCHIVE_LANGUAGES,
  PHOENIX_LANGUAGES,
  PHOENIX_SCRAPE_PATHS,
} from "./defaults"
import type { ContentSource } from "./types"

/** Built-in presets: Archive (API) + Phoenix (scrape) + Free Text. */
export const BUILTIN_SOURCES: ContentSource[] = [
  {
    id: "novel-archive",
    name: "Novel Archive",
    summary:
      "API family reference. Search → batch chapters x–y (each chapter a job) via JSON. English catalog.",
    status: "working",
    builtin: true,
    languages: ARCHIVE_LANGUAGES,
    supportsChapterRange: true,
    adapter: {
      family: "api",
      baseUrl: "https://novelarchive.cc",
      ...ARCHIVE_API_PATHS,
    },
  },
  {
    id: "novel-phoenix",
    name: "Novel Phoenix",
    summary:
      "Scrape family reference (NovelFire layout). Same batch as API: search → chapters x–y (each chapter a job) via HTML/ajax. Chinese / Japanese / English filters.",
    status: "working",
    builtin: true,
    languages: PHOENIX_LANGUAGES,
    supportsChapterRange: true,
    adapter: {
      family: "scrape",
      baseUrl: "https://novelphoenix.com",
      ...PHOENIX_SCRAPE_PATHS,
    },
  },
  {
    id: "free-text",
    name: "Free Text",
    summary: "Paste plain text. Kitchen / fallback when no novel source is used.",
    status: "working",
    builtin: true,
    languages: [{ code: "any", label: "Any" }],
    supportsChapterRange: false,
    adapter: { family: "paste" },
  },
]
