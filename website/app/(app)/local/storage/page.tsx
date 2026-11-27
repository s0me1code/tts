import { StorageBoard } from "@/components/local/storage-board"
import { listCatalogModels, seedKokoroCatalog } from "@/db/voices"

export default async function Page() {
  await seedKokoroCatalog()
  const catalog = await listCatalogModels()
  return <StorageBoard catalog={catalog} />
}
