import type { Clip, Project } from "./editorTypes";
import { text } from "./guideLanguage";

type Range = { start: number; end: number };
type AspectRatio = NonNullable<Clip["aspect_ratio"]>;

export type FilmTitle = Range & { text: string; position: "top" | "bottom" };
type EditRange = Range & { title?: string; position?: FilmTitle["position"] };
export type EditPlan = { title: string; format: AspectRatio; opening: string; keep: EditRange[]; finish?: "film" };

export const samplePlan: EditPlan = {
  title: "Before the board",
  format: "9:16",
  opening: "Before the board",
  finish: "film",
  keep: [
    { start: 0, end: 5, title: "Before\nthe board", position: "bottom" },
    { start: 8, end: 15, title: "Make it\nmove.", position: "top" },
    { start: 19, end: 25, title: "Verify\nthe change.", position: "bottom" },
  ],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRatio(value: unknown): value is AspectRatio {
  return value === "9:16" || value === "4:5" || value === "1:1" || value === "16:9";
}

function isSeconds(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function parseEditPlan(source: string, duration: number): EditPlan {
  let value: unknown;
  try {
    const clean = source.trim().replace(/^```(?:json)?\s*\n([\s\S]+)\n```$/i, "$1");
    value = JSON.parse(clean);
  } catch {
    throw new Error(text("Paste a valid JSON edit plan.", "Collez un plan de montage JSON valide."));
  }
  if (!isRecord(value) || typeof value.title !== "string" || !value.title.trim() || value.title.length > 100 ||
    !isRatio(value.format) || typeof value.opening !== "string" || value.opening.length > 55 ||
    (value.finish !== undefined && value.finish !== "film") ||
    !Array.isArray(value.keep) || value.keep.length < 1 || value.keep.length > 24) {
    throw new Error(text("Use the title, format, opening, and 1–24 ranges from the prompt template.", "Respectez le modèle : titre, format, ouverture et 1 à 24 plages."));
  }
  const keep: EditRange[] = [];
  for (const [index, range] of value.keep.entries()) {
    const previous = keep[keep.length - 1];
    if (!isRecord(range) || !isSeconds(range.start) || !isSeconds(range.end) ||
      range.end - range.start < 0.15 - 1e-9 || range.end > duration || (previous && range.start < previous.end)) {
      throw new Error(text(
        `Check range ${index + 1}. It must be at least 0.15 s, inside the source, and in order without overlap.`,
        `Vérifiez la plage ${index + 1}. Les plages doivent durer au moins 0,15 s, rester dans la source et se suivre sans chevauchement.`,
      ));
    }
    if ((range.title !== undefined && (typeof range.title !== "string" || range.title.length > 72)) ||
      (range.position !== undefined && range.position !== "top" && range.position !== "bottom")) {
      throw new Error(text(`Check the title and position for range ${index + 1}.`, `Vérifiez le titre et sa position pour la plage ${index + 1}.`));
    }
    keep.push({ start: range.start, end: range.end, title: range.title?.trim(), position: range.position });
  }
  return { title: value.title.trim(), format: value.format, opening: value.opening.trim(), keep, finish: value.finish };
}

export function clipFromEditPlan(plan: EditPlan): Partial<Clip> {
  const first = plan.keep[0];
  const last = plan.keep[plan.keep.length - 1];
  return {
    title: plan.title,
    aspect_ratio: plan.format,
    start: first.start,
    end: last.end,
    pause_cuts: plan.keep.slice(1).flatMap((range, index) => {
      const end = plan.keep[index].end;
      return range.start > end ? [{ start: end, end: range.start }] : [];
    }),
    motion_graphic: plan.opening ? { preset: "opening", text: plan.opening } : null,
    ...(plan.finish === "film" ? {
      film_finish: { titles: plan.keep.map((range, index) => ({
        start: range.start, end: range.end, text: range.title ?? (index === 0 ? plan.opening : ""), position: range.position ?? "bottom",
      })) },
    } : {}),
  };
}

export function editPlanPrompt(project: Project | null) {
  const schema = JSON.stringify(samplePlan);
  const instructions = [
    text("Act as a short-form video editor. Use my timestamped transcript to plan one self-contained cut.", "Prépare le montage d'une vidéo courte et autonome à partir de ma transcription horodatée."),
    text("Keep the strongest opening and an earned payoff. Preserve the original meaning and source order.", "Garde une accroche forte et une vraie conclusion. Préserve le sens et l’ordre de la source."),
    text("Aim for 15–35 seconds when the material supports it. Use only timestamps present in the transcript. Avoid mid-sentence cuts.", "Vise 15 à 35 secondes si la source le permet. Utilise uniquement les horodatages de la transcription. Évite les coupes en pleine phrase."),
    text("Return only JSON in this shape. Replace the example values. Use 1–24 chronologically ordered, non-overlapping keep ranges with numeric seconds, each at least 0.15 s. Use a title of up to 100 characters and an opening of up to 55 characters or an empty string. Allowed formats are 9:16, 4:5, 1:1, 16:9.", "Renvoie seulement le JSON ci-dessous avec tes propres valeurs. Utilise 1 à 24 plages en secondes, dans l’ordre et sans chevauchement, d’au moins 0,15 s. Titre de 100 caractères maximum, ouverture de 55 caractères maximum ou chaîne vide. Formats : 9:16, 4:5, 1:1, 16:9."),
    text("For the film finish, write short on-screen titles only where they add meaning. Each range can have a title up to 72 characters and position top or bottom. Leave the title empty for a clean shot.", "Pour la finition film, ajoute un titre à l’écran uniquement s’il apporte du sens. Chaque plage peut avoir un titre de 72 caractères maximum, positionné en haut ou en bas. Laisse le titre vide si le plan se suffit à lui-même."),
    schema,
    project ? `${text("Source duration", "Durée de la source")} ${project.duration.toFixed(3)} s` : "",
  ];
  const cues = project?.transcript?.map(cue => `[${cue.start}–${cue.end}] ${cue.text}`).join("\n");
  return [...instructions, "", text("Timestamped transcript", "Transcription horodatée"),
    cues || text("[Paste your timestamped transcript here]", "[Collez votre transcription horodatée ici]"),
  ].filter(Boolean).join("\n");
}
