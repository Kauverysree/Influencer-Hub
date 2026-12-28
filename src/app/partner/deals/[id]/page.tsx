import { notFound } from "next/navigation";
import { requirePortal } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { dealsForBrand } from "@/lib/portal-data";
import { campaignNo } from "@/lib/flow";
import { day, rupees } from "@/lib/format";
import { Badge, BrandPayBadge, Empty, Facts, Figures, PageHead, Panel } from "@/components/bits";
import { PaymentTable } from "@/components/lists";
import { BrandWork, transactionsOf } from "@/components/brand-parts";
export const metadata = { title: "Campaign" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePortal("brand"),
    s = await getSettings(),
    id = Number((await params).id),
    money = s.brandLogin.seeMoney;
  const [d] = Number.isInteger(id) && id > 0 && s.modules.deals ? await dealsForBrand(me.brandId!, id) : [];
  if (!d) notFound();
  return (
    <>
      <PageHead
        back={{ href: "/partner/deals", label: "Campaigns" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {d.title}
            <Badge color={d.stage.color}>{d.stage.name}</Badge>
          </span>
        }
        note={<span className="num">{campaignNo(d.id)}</span>}
      />
      {money && (
        <Figures
          className="mb-4"
          items={[
            { label: "Price", value: rupees(d.total) },
            { label: "Paid", value: rupees(d.paid) },
            {
              label: "Left to pay",
              value: rupees(d.left),
              note: d.payBy ? `Due ${day(d.payBy)}` : undefined,
              bad: d.payState === "overdue",
            },
            { label: "Posts approved", value: `${d.items.filter((i) => i.post === "approved").length} of ${d.items.length}` },
          ]}
        />
      )}
      <Panel flush title="Influencers and posts">
        <div className="rows">
          {d.items.map((i) => (
            <BrandWork key={i.id} i={i} canCheck={s.brandLogin.canApprove && !d.cancelled} money={money} />
          ))}
          {!d.items.length && <Empty title="We are choosing influencers for you" />}
        </div>
      </Panel>
      {money && (
        <Panel flush className="mt-4" title="Payments" action={<BrandPayBadge state={d.payState} />}>
          <PaymentTable left one empty="Payments show up here after we receive and record them." rows={transactionsOf([d])} />
        </Panel>
      )}
      <div className="mt-4">
        <Panel title="Details">
          {d.brief && <p className="mb-4 whitespace-pre-line">{d.brief}</p>}
          <Facts
            items={[
              ["Starts", day(d.startsOn)],
              ["All posts live by", day(d.dueOn)],
            ]}
          />
        </Panel>
      </div>
    </>
  );
}
