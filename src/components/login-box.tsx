import { asc, eq } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { removeLogin, setLogin } from "@/actions/logins";
import { Badge, Empty, statusTone } from "./bits";
import { ActButton } from "./ui";
import { CreateLogin, ResetPassword } from "./admin-client";

const words: Record<string, string> = { active: "Can sign in", pending: "Waiting for approval", blocked: "Switched off" };
export async function LoginBox({
  kind,
  id,
  name,
  email,
  phone,
  active,
}: {
  kind: "influencerId" | "brandId";
  id: number;
  name: string;
  email: string;
  phone: string;
  active: boolean;
}) {
  const list = await db.select().from(t.user).where(eq(t.user[kind], id)).orderBy(asc(t.user.createdAt));
  return (
    <div className="max-w-3xl">
      <div className="panel rows">
        {list.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
            <div>
              <p className="font-medium">{u.name}</p>
              <p className="text-soft">{u.email}</p>
              <Badge color={statusTone(u.status)}>{words[u.status]}</Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              <ResetPassword userId={u.id} name={u.name} phone={phone} />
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
                confirm="They can no longer sign in. Their profile and campaigns stay."
                action={removeLogin.bind(null, u.id)}
              >
                Delete
              </ActButton>
            </div>
          </div>
        ))}
        {!list.length && (
          <Empty title="No login yet">
            {active
              ? "Create one and send it on WhatsApp. They choose their own password the first time."
              : "You can create one now. It starts working once you approve them."}
          </Empty>
        )}
      </div>
      <div className="mt-4">
        <CreateLogin
          label={list.length ? "Add another login" : "Create login"}
          className={list.length ? "btn btn-line" : "btn btn-main"}
          phone={phone}
          extra={{ [kind]: id }}
          initial={{ name, email: list.length ? "" : email }}
          fields={[
            { name: "name", label: "Name", type: "text", required: true },
            { name: "email", label: "Email they sign in with", type: "email", required: true },
          ]}
        />
      </div>
    </div>
  );
}
