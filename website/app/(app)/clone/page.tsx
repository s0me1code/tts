import { CloneBoard } from "@/components/clone/clone-board"
import { getOptionalAccount } from "@/lib/auth"

export default async function Page() {
  const account = await getOptionalAccount()
  return <CloneBoard signedIn={Boolean(account)} />
}
