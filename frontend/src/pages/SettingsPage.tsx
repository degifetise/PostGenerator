import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Info, Save } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  CardSkeleton,
  ErrorState,
  PageHeader,
  Spinner,
} from "../components/ui";
import { useSettings, useTemplates } from "../hooks/useSettings";
import { api } from "../services/api";
import { timezoneList } from "../utils/format";

const schema = z.object({
  preferred_language: z.enum(["auto", "en", "am"]),
  timezone: z.string().min(1),
  default_post_style: z.enum(["compact", "standard", "detailed"]),
  use_emojis: z.boolean(),
  emoji_preferences: z.string().max(1000),
  brand_footer_enabled: z.boolean(),
  brand_footer: z.string().max(2000),
  hashtag_instructions: z.string().max(1000),
  writing_style: z.string().max(2000),
  post_structure: z.string().max(4000),
  custom_instructions: z.string().max(4000),
  temperature: z.number().min(0).max(1),
  auto_generate: z.boolean(),
});
type Values = z.infer<typeof schema>;

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card space-y-4 p-5">
      <h2 className="font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, error, refetch } = useSettings();
  const templates = useTemplates().data ?? [];
  const zones = useMemo(() => timezoneList(), []);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { isSubmitting, isDirty },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (data) reset(data as Values);
  }, [data, reset]);

  async function onSubmit(values: Values) {
    try {
      const saved = await api.updateSettings(values);
      queryClient.setQueryData(["settings"], saved);
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["posts"] });
      void queryClient.invalidateQueries({ queryKey: ["deadlines"] });
      reset(saved as Values);
      toast.success("Settings saved. They apply to all future generations.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save settings.",
      );
    }
  }

  async function changeDefaultTemplate(id: string) {
    try {
      if (id) await api.setDefaultTemplate(id);
      else await api.clearDefaultTemplate();
      void queryClient.invalidateQueries({ queryKey: ["templates"] });
      toast.success("Default template updated");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not change the default template.",
      );
    }
  }

  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) {
    return (
      <>
        <PageHeader title="AI & App Settings" />
        <div className="space-y-4">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
      </>
    );
  }

  const emojis = watch("use_emojis");
  const footerOn = watch("brand_footer_enabled");
  const defaultTemplateId = templates.find((t) => t.is_default)?.id ?? "";

  return (
    <>
      <PageHeader
        title="AI & App Settings"
        subtitle="Set your default instructions once. They are applied to every generation automatically."
      />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <Section title="Language and time">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="s-lang">
                Preferred language
              </label>
              <select
                id="s-lang"
                className="input"
                {...register("preferred_language")}
              >
                <option value="auto">Auto / follow instructions</option>
                <option value="en">English</option>
                <option value="am">አማርኛ (Amharic)</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="s-style">
                Default post style
              </label>
              <select
                id="s-style"
                className="input"
                {...register("default_post_style")}
              >
                <option value="compact">Compact</option>
                <option value="standard">Standard</option>
                <option value="detailed">Detailed</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="s-tz">
                Time zone
              </label>
              <select id="s-tz" className="input" {...register("timezone")}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="flex items-start gap-2 text-xs text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Times are stored in UTC and shown in this time zone. Deadlines and
            countdowns use it too. A date-only deadline stays open until the end
            of that day.
          </p>
        </Section>

        <Section title="Default instructions">
          <div>
            <label className="label" htmlFor="s-struct">
              Default post structure
            </label>
            <textarea
              id="s-struct"
              rows={9}
              className="input"
              {...register("post_structure")}
            />
          </div>
          <div>
            <label className="label" htmlFor="s-writing">
              Writing style
            </label>
            <textarea
              id="s-writing"
              rows={2}
              className="input"
              {...register("writing_style")}
            />
          </div>
          <div>
            <label className="label" htmlFor="s-custom">
              Other custom instructions
            </label>
            <textarea
              id="s-custom"
              rows={3}
              className="input"
              placeholder="Anything else the AI should always do..."
              {...register("custom_instructions")}
            />
          </div>
          <div>
            <label className="label" htmlFor="s-template">
              Default template
            </label>
            <select
              id="s-template"
              className="input"
              value={defaultTemplateId}
              onChange={(e) => void changeDefaultTemplate(e.target.value)}
            >
              <option value="">None (use the instructions above)</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-muted">
              Changes to the default template are saved immediately.
            </p>
          </div>
        </Section>

        <Section title="Emojis, footer and hashtags">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-line"
              {...register("use_emojis")}
            />{" "}
            Use emojis
          </label>
          <div>
            <label className="label" htmlFor="s-emoji">
              Emoji preferences
            </label>
            <textarea
              id="s-emoji"
              rows={2}
              className="input"
              disabled={!emojis}
              {...register("emoji_preferences")}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-line"
              {...register("brand_footer_enabled")}
            />{" "}
            Add the brand footer
          </label>
          <div>
            <label className="label" htmlFor="s-footer">
              Brand footer
            </label>
            <textarea
              id="s-footer"
              rows={5}
              className="input"
              disabled={!footerOn}
              {...register("brand_footer")}
            />
          </div>
          <div>
            <label className="label" htmlFor="s-tags">
              Hashtag instructions
            </label>
            <textarea
              id="s-tags"
              rows={2}
              className="input"
              {...register("hashtag_instructions")}
            />
          </div>
        </Section>

        <Section title="AI generation">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="s-temp">
                Creativity (0 = strict, 1 = creative)
              </label>
              <input
                id="s-temp"
                type="number"
                min={0}
                max={1}
                step={0.05}
                className="input"
                {...register("temperature", { valueAsNumber: true })}
              />
              <p className="mt-1 text-xs text-muted">
                Lower values stay closer to the source. 0.3 to 0.5 is
                recommended.
              </p>
            </div>
            <label className="flex items-center gap-2 self-center text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-line"
                {...register("auto_generate")}
              />
              Generate automatically 1.5 seconds after I stop typing
            </label>
          </div>
<<<<<<< HEAD
=======
        
>>>>>>> 9bc81c8b8ec856aa9f5b0cedf38817ca5b248df7
        </Section>

        <div className="sticky bottom-3 flex justify-end">
          <button
            className="btn-gold shadow-lg"
            disabled={isSubmitting || !isDirty}
          >
            {isSubmitting ? <Spinner /> : <Save className="h-4 w-4" />} Save
            settings
          </button>
        </div>
      </form>
    </>
  );
}
