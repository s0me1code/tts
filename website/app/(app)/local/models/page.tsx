import { BrowseModels } from "@/components/browse/browse-models"
import { CloudCredentialsPanel } from "@/components/local/cloud-credentials-panel"
import {
  listCatalogModels,
  seedAllVoiceCatalogs,
} from "@/db/voices"

export default async function Page() {
  await seedAllVoiceCatalogs()
  const catalog = await listCatalogModels()
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
      <CloudCredentialsPanel />
      <BrowseModels catalog={catalog} />
    </div>
  )
}
