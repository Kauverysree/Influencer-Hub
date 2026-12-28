import { PageHead } from "@/components/bits";
import { ShortlistPage } from "@/components/shortlist-page";
import { requirePerm } from "@/lib/session";
export const metadata = { title: "New shortlist" };
export default async function Page() {
  await requirePerm("shortlists.manage");
  return (
    <>
      <PageHead title="New shortlist" back={{ href: "/admin/shortlists", label: "Shortlists" }} />
      <ShortlistPage />
    </>
  );
}
