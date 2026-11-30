import { StorageBoard } from "@/components/local/storage-board"
import {
  listCatalogModels,
  seedAllVoiceCatalogs,
} from "@/db/voices"

export default async function Page() {
  await seedAllVoiceCatalogs()
  const catalog = await listCatalogModels()
  return <StorageBoard catalog={catalog} />
}
