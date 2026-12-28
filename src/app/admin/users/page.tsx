import { asc, eq, isNotNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { ignoreReset, removeLogin, removeRole, resetPhoneCode, setLogin } from "@/actions/logins";
import { can, requirePerm } from "@/lib/session";
import { PERMISSIONS } from "@/lib/config";
import { plural, when } from "@/lib/format";
import { Badge, PageHead, Panel, Tabs, statusTone } from "@/components/bits";
import { ActButton, DialogButton, Filters } from "@/components/ui";
import { SmartForm } from "@/components/form";
import { CreateLogin, ResetPassword, RoleButton } from "@/components/admin-client";
export const metadata = { title: "Logins and roles" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const me = await requirePerm("users.manage"),
    q = await searchParams,
    tab = q.tab ?? "team",
    text = (q.q ?? "").toLowerCase();
  const rows = await db.select().from(t.user).innerJoin(t.roles, eq(t.roles.id, t.user.roleId)).orderBy(asc(t.user.name)),
    roles = await db.select().from(t.roles).orderBy(asc(t.roles.id));
  const staffRoles = roles.filter((r) => r.portal === "admin"),
    mayGive = staffRoles.filter((r) => me.isSuper || (r.key !== "super_admin" && r.permissions.every((p) => can(me, p))));
  const options = mayGive.map((r) => ({ value: r.id, label: r.name })),
    portal = tab === "team" ? "admin" : tab;
  const asked = rows.filter((r) => r.user.resetAskedAt),
    list = rows.filter((r) => r.roles.portal === portal && (!text || `${r.user.name} ${r.user.email}`.toLowerCase().includes(text)));
  const phones = new Map(
    (
      await db
        .select({ id: t.user.id, a: t.influencers.phone, b: t.brands.phone })
        .from(t.user)
        .leftJoin(t.influencers, eq(t.influencers.id, t.user.influencerId))
        .leftJoin(t.brands, eq(t.brands.id, t.user.brandId))
        .where(isNotNull(t.user.resetAskedAt))
    ).map((x) => [x.id, x.a ?? x.b ?? ""]),
  );
  const n = (p: string) => rows.filter((r) => r.roles.portal === p).length;
  return (
    <>
      <PageHead title="Logins and roles">
        {tab === "team" && (
          <CreateLogin
            label="Add team member"
            fields={[
              { name: "name", label: "Name", type: "text", required: true },
              { name: "email", label: "Email they sign in with", type: "email", required: true },
              {
                name: "roleId",
                label: "Role",
                type: "select",
                required: true,
                options,
                wide: true,
                hint: "The role decides what they can see and do.",
              },
            ]}
          />
        )}
        {tab === "roles" && me.isSuper && <RoleButton id={null} label="Add role" className="btn btn-main" />}
      </PageHead>
      <Tabs
        now={tab}
        items={[
          { key: "team", label: "Office team", count: n("admin"), href: "/admin/users" },
          { key: "influencer", label: "Influencers", count: n("influencer"), href: "/admin/users?tab=influencer" },
          { key: "brand", label: "Brands", count: n("brand"), href: "/admin/users?tab=brand" },
          ...(me.isSuper ? [{ key: "roles", label: "Roles", count: staffRoles.length, href: "/admin/users?tab=roles" }] : []),
        ]}
      />
      {asked.length > 0 && (
        <Panel
          flush
          className="mb-4"
          title="Asked for a new password"
          note="Call them on the number you know before you send a new one. Anyone can type an email into that form."
        >
          <ul className="rows">
            {asked.map(({ user: u, roles: r }) => {
              const ok = me.isSuper || (r.key !== "super_admin" && r.permissions.every((p) => can(me, p)));
              return (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                  <div>
                    <p className="font-medium">
                      {u.name} <span className="font-normal text-soft">({r.name})</span>
                    </p>
                    <p className="text-[0.875rem] text-soft">
                      {u.email}, asked {when(u.resetAskedAt!)}
                    </p>
                  </div>
                  {ok ? (
                    <div className="flex gap-2">
                      <ResetPassword userId={u.id} name={u.name} phone={phones.get(u.id)} />
                      <ActButton className="btn btn-text btn-small" action={ignoreReset.bind(null, u.id)}>
                        Ignore
                      </ActButton>
                    </div>
                  ) : (
                    <span className="text-soft">Only the super admin can do this</span>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
      {tab !== "roles" ? (
        <>
          <Filters search="Search by name or email" />
          {tab !== "team" && <p className="mb-4 text-soft">To add a login here, open the {tab} and choose the Login tab.</p>}
          <div className="panel rows">
            {list.map(({ user: u, roles: r }) => {
              const self = u.id === me.id,
                ok = !self && (me.isSuper || (r.key !== "super_admin" && r.permissions.every((p) => can(me, p))));
              return (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                  <div>
                    <p className="font-medium">
                      {u.name}
                      {self && <span className="font-normal text-soft"> (you)</span>}
                    </p>
                    <p className="text-soft">{u.email}</p>
                    <p className="flex flex-wrap gap-x-4">
                      <span>{r.name}</span>
                      <Badge color={statusTone(u.status)}>
                        {u.status === "active" ? "Can sign in" : u.status === "pending" ? "Waiting for approval" : "Switched off"}
                      </Badge>
                      {u.twoFactorEnabled && <span className="text-soft">Phone code on</span>}
                    </p>
                  </div>
                  {ok && (
                    <div className="flex flex-wrap gap-2">
                      {portal === "admin" && (
                        <DialogButton className="btn btn-line btn-small" label="Change role" title={`Role of ${u.name}`}>
                          <SmartForm
                            fields={[{ name: "roleId", label: "Role", type: "select", required: true, options, wide: true }]}
                            initial={{ roleId: u.roleId }}
                            submit="Save role"
                            action={async (v) => {
                              "use server";
                              return setLogin(u.id, { roleId: Number(v.roleId) });
                            }}
                          />
                        </DialogButton>
                      )}
                      <ResetPassword userId={u.id} name={u.name} />
                      {u.twoFactorEnabled && (
                        <ActButton
                          className="btn btn-line btn-small"
                          title={`Reset the phone code of ${u.name}?`}
                          confirm="Do this only if they lost their phone, and only after you have spoken to them. They are signed out, and set up a new code at the next sign-in."
                          confirmLabel="Reset"
                          action={resetPhoneCode.bind(null, u.id)}
                        >
                          Reset phone code
                        </ActButton>
                      )}
                      {u.status !== "pending" && (
                        <ActButton
                          className="btn btn-line btn-small"
                          action={setLogin.bind(null, u.id, { status: u.status === "active" ? "blocked" : "active" })}
                        >
                          {u.status === "active" ? "Switch off" : "Switch on"}
                        </ActButton>
                      )}
                      <ActButton
                        className="btn btn-text btn-small text-bad"
                        title={`Delete the login of ${u.name}?`}
                        confirm="They can no longer sign in. The work they did stays."
                        action={removeLogin.bind(null, u.id)}
                      >
                        Delete
                      </ActButton>
                    </div>
                  )}
                </div>
              );
            })}
            {!list.length && <p className="px-4 py-10 text-center text-soft">No logins here yet.</p>}
          </div>
        </>
      ) : (
        me.isSuper && (
          <div className="panel rows">
            {staffRoles.map((r) => (
              <div key={r.id} className="grid gap-3 px-4 py-3.5 md:px-5 md:grid-cols-[1fr_auto]">
                <div>
                  <p className="title text-[1rem]">{r.name}</p>
                  <p className="max-w-prose text-soft">
                    {r.key === "super_admin"
                      ? "Can do everything, including roles and modules. Cannot be limited."
                      : r.permissions.length === PERMISSIONS.length
                        ? "Can do everything except roles, modules and sample data."
                        : `${plural(r.permissions.length, "permission")}: ${
                            PERMISSIONS.filter((p) => r.permissions.includes(p.key))
                              .map((p) => p.label.toLowerCase())
                              .join("; ") || "nothing yet"
                          }`}
                  </p>
                </div>
                {r.key !== "super_admin" && (
                  <div className="flex items-start gap-1">
                    <RoleButton id={r.id} name={r.name} permissions={r.permissions} label="Change" />
                    {!r.system && (
                      <ActButton
                        className="btn btn-text btn-small text-bad"
                        title={`Delete the role ${r.name}?`}
                        confirm="A role that someone still has cannot be deleted."
                        action={removeRole.bind(null, r.id)}
                      >
                        Delete
                      </ActButton>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}
    </>
  );
}
