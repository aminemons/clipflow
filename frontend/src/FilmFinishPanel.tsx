import { useState } from "react";
import { Plus, X } from "lucide-react";
import { clipSourceRanges } from "./clipTiming";
import { clipFromEditPlan, parseEditPlan, type FilmTitle } from "./editPlan";
import type { Clip } from "./editorTypes";
import { text } from "./guideLanguage";
import "./FilmFinishPanel.css";

type Row = { start: string; end: string; title: string; position: FilmTitle["position"] };

function readRows(clip: Clip): Row[] {
  const titles = clip.film_finish?.titles ?? [];
  const edges = titles.flatMap(title => [title.start, title.end]);
  return clipSourceRanges(clip).flatMap((range, index) => {
    const points = [...new Set([range.start, ...edges.filter(edge => range.start < edge && edge < range.end), range.end])]
      .sort((first, second) => first - second);
    return points.slice(0, -1).map((start, point) => {
      const end = points[point + 1];
      const midpoint = (start + end) / 2;
      const title = titles.find(item => item.start <= midpoint && midpoint < item.end);
      const firstTitle = !clip.film_finish && index === 0 && point === 0 ? clip.motion_graphic?.text || clip.title : "";
      return { start: String(start), end: String(end), title: title?.text ?? firstTitle?.slice(0, 72) ?? "", position: title?.position ?? "bottom" };
    });
  });
}

export default function FilmFinishPanel({ clip, duration, disabled, onApply, expanded }: {
  clip: Clip;
  duration: number;
  disabled: boolean;
  expanded?: boolean;
  onApply: (patch: Partial<Clip>) => void;
}) {
  const [rows, setRows] = useState(() => readRows(clip));
  const [error, setError] = useState("");
  const last = rows[rows.length - 1];
  const canSplit = last && Number(last.end) - Number(last.start) >= 0.3;

  function change(index: number, patch: Partial<Row>) {
    setRows(current => current.map((row, position) => position === index ? { ...row, ...patch } : row));
    setError("");
  }

  function splitLast() {
    const midpoint = String(Math.round((Number(last.start) + Number(last.end)) * 500) / 1000);
    setRows([...rows.slice(0, -1), { ...last, end: midpoint }, { ...last, start: midpoint, title: "" }]);
    setError("");
  }

  function apply() {
    try {
      const plan = parseEditPlan(JSON.stringify({ title: clip.title.trim().slice(0, 100) || "Film", format: clip.aspect_ratio ?? "9:16", opening: "", finish: "film",
        keep: rows.map(row => ({ ...row, start: row.start.trim() ? Number(row.start) : null, end: row.end.trim() ? Number(row.end) : null })),
      }), duration);
      const patch = clipFromEditPlan(plan);
      onApply({ start: patch.start, end: patch.end, pause_cuts: patch.pause_cuts, film_finish: patch.film_finish,
        ...(clip.film_finish ? {} : { caption_y: 0.93, audio_fade: clip.audio_fade || 0.15 }), });
      setError("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : text("Review the section times.", "Vérifiez les horodatages des sections."));
    }
  }

  return <details className="film-finish" open={expanded || Boolean(clip.film_finish) || undefined}>
    <summary>{text("Film finish", "Finition film")}</summary>
    <p>{text("Keep the sections you want, add a title per shot, and render to check the captions and cuts.", "Gardez les sections utiles, ajoutez un titre par plan et générez un aperçu pour vérifier les coupes et les sous-titres.")}</p>
    {rows.map((row, index) => <fieldset className="film-finish-row" key={index} disabled={disabled}>
      <legend>{text("Section", "Section")} {index + 1}</legend>
      <label>{text("Start (s)", "Début (s)")}<input type="number" min="0" max={duration} step="any" value={row.start} onChange={event => change(index, { start: event.target.value })} /></label>
      <label>{text("End (s)", "Fin (s)")}<input type="number" min="0" max={duration} step="any" value={row.end} onChange={event => change(index, { end: event.target.value })} /></label>
      <label className="film-title-input">{text("On-screen title", "Titre à l’écran")}<textarea rows={2} maxLength={72} value={row.title} onChange={event => change(index, { title: event.target.value })} /></label>
      <label>{text("Title position", "Position du titre")}<select value={row.position} onChange={event => change(index, { position: event.target.value === "top" ? "top" : "bottom" })}>
        <option value="top">{text("Top", "Haut")}</option><option value="bottom">{text("Bottom", "Bas")}</option>
      </select></label>
      <button type="button" className="secondary-action" disabled={rows.length === 1} aria-label={`${text("Remove section", "Retirer la section")} ${index + 1}`}
        onClick={() => { setRows(rows.filter((_, position) => position !== index)); setError(""); }}><X size={15} /></button>
    </fieldset>)}
    {error && <p className="film-finish-error" role="alert">{error}</p>}
    <div className="film-finish-actions">
      <button type="button" className="primary-action" disabled={disabled} onClick={apply}>{text("Apply film finish", "Appliquer la finition film")}</button>
      <button type="button" className="secondary-action" disabled={disabled || rows.length >= 24 || !canSplit} onClick={splitLast}><Plus size={15} /> {text("Split last section", "Diviser la dernière section")}</button>
      {clip.film_finish && <button type="button" className="secondary-action" disabled={disabled} onClick={() => onApply({ film_finish: null })}>{text("Remove finish", "Retirer la finition")}</button>}
    </div>
  </details>;
}
