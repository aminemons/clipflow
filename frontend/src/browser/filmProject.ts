import { clipFromEditPlan, parseEditPlan } from "../editPlan";
import { text } from "../guideLanguage";
import { parseSubtitles } from "../subtitleImport";
import { probe } from "../studio/media";
import { readProjectBundle } from "../studio/storage";

export async function openFilmProject(file: File) {
  const { metadata, media } = await readProjectBundle(file);
  if (typeof metadata !== "object" || metadata === null || !("schema" in metadata) || metadata.schema !== "clipflow-film-v1" ||
    !("sourceName" in metadata) || typeof metadata.sourceName !== "string" || !metadata.sourceName.trim() || metadata.sourceName.length > 250 ||
    !("sourceType" in metadata) || (metadata.sourceType !== "video/mp4" && metadata.sourceType !== "video/webm") ||
    !("subtitles" in metadata) || typeof metadata.subtitles !== "string" || metadata.subtitles.length > 2_000_000 || !("plan" in metadata)) {
    throw new Error(text("Choose a Clipflow film project file.", "Choisissez un fichier projet de film Clipflow."));
  }
  const source = new File([media], metadata.sourceName, { type: metadata.sourceType });
  const info = await probe(source);
  const plan = parseEditPlan(JSON.stringify(metadata.plan) ?? "", info.duration);
  const transcript = metadata.subtitles.trim() ? parseSubtitles(metadata.subtitles, info.duration) : [];
  return { source, info, plan, transcript, clip: clipFromEditPlan(plan) };
}
