import { StorageBoard } from "@/components/local/storage-board"
import {
  listCatalogModels,
  seedKokoroCatalog,
  seedQwenCatalog,
} from "@/db/voices"

export default async function Page() {
  await seedKokoroCatalog()
  await seedQwenCatalog()
  const catalog = await listCatalogModels()
  return <StorageBoard catalog={catalog} />
}
