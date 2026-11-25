import { BrowseModels } from "@/components/browse/browse-models"
import { listCatalogModels, seedKokoroCatalog } from "@/db/voices"

export default async function Page() {
  await seedKokoroCatalog()
  const catalog = await listCatalogModels()
  return <BrowseModels catalog={catalog} />
}
