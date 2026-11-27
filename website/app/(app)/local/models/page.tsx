import { BrowseModels } from "@/components/browse/browse-models"
import {
  listCatalogModels,
  seedKokoroCatalog,
  seedQwenCatalog,
} from "@/db/voices"

export default async function Page() {
  await seedKokoroCatalog()
  await seedQwenCatalog()
  const catalog = await listCatalogModels()
  return <BrowseModels catalog={catalog} />
}
