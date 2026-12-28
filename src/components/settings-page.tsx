import { saveSettings } from "@/actions/setup";
import { SETTINGS } from "@/lib/config";
import { getSettings, type AppSettings } from "@/lib/settings";
import { SmartForm } from "./form";
export async function SettingsForm({ group }: { group: string }) {
  const g = SETTINGS.find((x) => x.key === group)!,
    s = await getSettings();
  const values = Object.fromEntries(Object.entries(s[group as keyof AppSettings]));
  return (
    <div className="panel max-w-3xl p-5 md:p-6">
      <h2 className="title text-[1.0625rem]">{g.title}</h2>
      <p className="mb-6 text-soft">{g.about}</p>
      <SmartForm key={group} sticky fields={g.fields} initial={values} submit="Save settings" action={saveSettings.bind(null, group)} />
    </div>
  );
}
