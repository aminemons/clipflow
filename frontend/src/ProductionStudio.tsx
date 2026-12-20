import { useCallback, useMemo, useRef, useState, type RefObject } from "react";
import { ArrowRight, Captions, Check, Clipboard, Download, Film, FolderOpen, Layers3, Play, Plus, Scissors, SlidersHorizontal, Upload } from "lucide-react";
import type { EditBrief } from "./AutoEdit";
import { renderProject } from "./browser/editing";
import { clipSourceRanges, sourceToCut } from "./clipTiming";
import { checkCutaways, normalizeCutaways } from "./cutaways";
import { editPlanPrompt, parseEditPlan, type EditPlan } from "./editPlan";
import type { Clip, Cutaway, Job, Project } from "./editorTypes";
import FilmFinishPanel from "./FilmFinishPanel";
import { text, fr, switchLanguage } from "./guideLanguage";
import { Monitor, type Playback, type Playhead } from "./studio/Monitor";
import { elapsed, precise } from "./studio/model";
import { download } from "./studio/storage";
import TranscriptPanel, { type TranscriptSegment } from "./TranscriptPanel";
import "./ProductionStudio.css";

const stages = [
  { name: "source", label: text("Source", "Source"), icon: Upload },
  { name: "plan", label: text("Plan", "Plan"), icon: Scissors },
  { name: "edit", label: text("Edit", "Montage"), icon: SlidersHorizontal },
  { name: "review", label: text("Review", "Aperçu"), icon: Play },
  { name: "export", label: text("Export", "Export"), icon: Download },
] as const;
type Stage = typeof stages[number]["name"];
const tabs = [
  { id: "cut", name: text("Sections", "Sections") }, { id: "frame", name: text("Framing", "Cadrage") },
  { id: "captions", name: text("Captions", "Sous-titres") }, { id: "broll", name: "B-roll" }, { id: "sound", name: text("Sound", "Son") },
] as const;
type Props = {
  project: Project | null; clips: Clip[]; selected?: Clip; fresh: boolean; busy: boolean; job: Job | null;
  canTranscribe: boolean; saveState: string;
  onUpload: (file: File) => void; onSubtitles: (file: File) => void; onDemo: () => void; onCaseStudy: () => void;
  onProjects: () => void; onGuide: () => void; onFind: (brief: EditBrief) => void;
  onCreate: (plan: EditPlan) => Promise<void>; onSelect: (clip: Clip) => void; onChange: (id: string, patch: Partial<Clip>) => void;
  onBroll: (clip: Clip, file: File, time: number) => Promise<void>; onSaveTranscript: (segments: TranscriptSegment[]) => Promise<void>;
  onTranscribe: () => void; onRender: (id: string) => void; onExport: (id: string) => void; onCaptions: (id: string) => void;
  onAdvanced: (clip?: Clip) => void; onCancel: (id: string) => void;
};

const emptyTranscript: TranscriptSegment[] = [];
const noTime: Playhead = { source: 0, cut: 0 };
const ratios = ["9:16", "4:5", "16:9"] as const;

export default function ProductionStudio(props: Props) {
  const project = props.fresh ? null : props.project;
  const clip = project && props.selected?.suggestion_status !== "discarded" ? props.selected : undefined;
  const [stage, setStage] = useState<Stage>(project ? clip ? "edit" : "plan" : "source");
  const [tab, setTab] = useState<typeof tabs[number]["id"]>("cut");
  const [method, setMethod] = useState<"local" | "chat" | "manual">("local");
  const [ratio, setRatio] = useState<EditBrief["format"]>(project?.auto_edit?.format ?? "9:16");
  const [goal, setGoal] = useState<EditBrief["style"]>(project?.auto_edit?.style ?? "social");
  const [focus, setFocus] = useState(project?.auto_edit?.focus ?? "");
  const [rangeStart, setRangeStart] = useState("0");
  const [rangeEnd, setRangeEnd] = useState(String(Math.min(project?.duration ?? 25, 25)));
  const [json, setJson] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [proofMode, setProofMode] = useState(true);
  const [badProof, setBadProof] = useState("");
  const [guides, setGuides] = useState(false);
  const [playback, setPlayback] = useState<Playback>({ mode: clip ? "cut" : "source", time: 0, sequence: 0 });
  const [playhead, setPlayhead] = useState(noTime);
  const playheadRef = useRef(noTime);
  const sourceInput = useRef<HTMLInputElement>(null);
  const subtitleInput = useRef<HTMLInputElement>(null);
  const insertInput = useRef<HTMLInputElement>(null);
  const busy = props.busy || working;
  const job = props.job && ["queued", "running"].includes(props.job.status) ? props.job : null;
  const proof = clip?.browser_proof_url || clip?.download_url || "";
  const canReview = Boolean(proof && proof !== badProof);
  const total = clip ? sourceToCut(clip, clip.end) / (clip.playback_speed || 1) : 0;
  const footage = useMemo(() => project && renderProject(project, clip ?? {
    id: "source", title: project.title, start: 0, end: project.duration, framing: "fit", aspect_ratio: "16:9",
    focus_x: 0.5, smoothing: 0, caption_text: "", caption_style: "clean", caption_color: "#ffffff",
    caption_position: "bottom", caption_enabled: false, resolution: 720, status: "draft",
  }), [project, clip]);
  const overlays = useMemo(() => normalizeCutaways(clip?.cutaways ?? [], total).flatMap(item => {
    const url = project?.cutaway_assets?.find(asset => asset.id === item.asset)?.url;
    return url ? [{ ...item, url }] : [];
  }), [clip?.cutaways, project?.cutaway_assets, total]);
  const seek = useCallback((mode: Playback["mode"], time: number) => setPlayback(previous => ({ mode, time, sequence: previous.sequence + 1 })), []);
  const onTime = useCallback((position: Playhead) => {
    playheadRef.current = position;
    setPlayhead(position);
  }, []);
  const cases = props.clips.filter(item => item.suggestion_status !== "discarded").sort((first, second) =>
    Number(Boolean(project?.auto_edit?.job_id && second.generation_id === project.auto_edit.job_id)) - Number(Boolean(project?.auto_edit?.job_id && first.generation_id === project.auto_edit.job_id)));
  const planPrompt = `${editPlanPrompt(project)}\n\n${text("Preferred format", "Format souhaité")} ${ratio}.${focus.trim() ? `\n${text("Editorial brief", "Brief de montage")} ${focus.trim()}` : ""}`;

  function move(target: Stage) {
    setStage(target);
    setError("");
    if (target === "source" || target === "plan") seek("source", playheadRef.current.source);
    if (target === "edit") seek("cut", 0);
    if (target === "review") setProofMode(true);
  }
  function select(item: Clip) {
    props.onSelect(item);
    move("edit");
  }
  async function perform(task: () => Promise<void>) {
    if (working) return;
    setError("");
    setWorking(true);
    try { await task(); }
    catch (problem) { setError(problem instanceof Error ? problem.message : text("Could not complete this operation.", "Impossible de terminer cette opération.")); }
    finally { setWorking(false); }
  }
  function makeManual(start: number, end: number, title?: string) {
    if (!project) return Promise.resolve();
    return props.onCreate(parseEditPlan(JSON.stringify({ title: (title || project.title).slice(0, 100), format: ratio, opening: "", finish: "film", keep: [{ start, end }] }), project.duration)).then(() => move("edit"));
  }
  async function copyPrompt() {
    setFeedback("");
    try {
      await navigator.clipboard.writeText(planPrompt);
      setFeedback(text("Prompt copied.", "Prompt copié."));
    } catch { setFeedback(text("Copy the prompt from the text box.", "Copiez le prompt depuis la zone de texte.")); }
  }
  function applyCutaways(items: Cutaway[]) {
    if (!clip || !project) return;
    setError("");
    try { props.onChange(clip.id, { cutaways: checkCutaways(items, project.cutaway_assets ?? [], total) }); }
    catch (problem) { setError(problem instanceof Error ? problem.message : String(problem)); }
  }
  function downloadShortlist() {
    if (!project) return;
    const rows = [
      fr ? ["Source", "Extrait", "Début (s)", "Fin (s)", "Durée montée (s)", "Format", "Décision", "Notes"]
        : ["Source", "Clip", "In (s)", "Out (s)", "Edited length (s)", "Format", "Decision", "Notes"],
      ...cases.map(item => [project.title, item.title, item.start.toFixed(2), item.end.toFixed(2),
        (sourceToCut(item, item.end) / (item.playback_speed || 1)).toFixed(2), item.aspect_ratio ?? "9:16", "", ""]),
    ];
    const quote = (value: string) => `"${(/^\s*[=+@-]/.test(value) ? "'" + value : value).replace(/"/g, '""')}"`;
    const csv = rows.map(row => row.map(quote).join(fr ? ";" : ",")).join("\r\n");
    download(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }), "clipflow-shortlist.csv");
  }
  function fileField(input: RefObject<HTMLInputElement>, accept: string, name: string, receive: (file: File) => void) {
    return <input ref={input} type="file" accept={accept} aria-label={name} hidden onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) receive(file);
    }} />;
  }
  const showRendered = (stage === "review" || stage === "export") && canReview && proofMode;

  return <main className="workspace-page production-studio" lang={fr ? "fr" : "en"}>
    <header className="production-heading">
      <div><h1>{project?.title || "Clipflow Studio"}</h1><p>{project ? `${elapsed(project.duration)} · ${project.width} × ${project.height}` : text("Build, review and export a video on this device.", "Montez, vérifiez et exportez une vidéo sur cet appareil.")}</p></div>
      <div className="production-actions">
        <button className="secondary-action" onClick={props.onGuide}>{text("Windows guide", "Guide Windows")}</button>
        {project ? <button className="secondary-action" onClick={() => props.onAdvanced(clip)} disabled={busy}>{text("Advanced editor", "Éditeur avancé")}</button> : <button className="secondary-action" onClick={switchLanguage}>{fr ? "English" : "Français"}</button>}
      </div>
    </header>
    <nav className="production-stages" aria-label={text("Editing workflow", "Étapes du montage")}>
      {stages.map(({ name, label, icon: Icon }) => <button key={name} type="button" aria-current={stage === name ? "step" : undefined}
        disabled={name !== "source" && (!project || (name !== "plan" && !clip))} onClick={() => move(name)}>
        <Icon size={18} /><span>{label}</span>
        {((name === "source" && project) || (name === "plan" && clip) || (name === "review" && canReview) || (name === "export" && clip?.download_url)) && <Check size={14} className="production-done" aria-hidden="true" />}
      </button>)}
    </nav>
    {job && <div className="production-job" role="status"><strong>{job.stage || text("Working locally", "Traitement local")}</strong>
      <progress max={100} value={job.progress ?? undefined} /><button className="secondary-action" onClick={() => props.onCancel(job.id)}>{text("Cancel job", "Annuler")}</button>
    </div>}
    <div className="production-layout">
      <section className="production-panel" aria-labelledby="production-panel-title">
        <h2 id="production-panel-title">{stages.find(item => item.name === stage)?.label}</h2>
        {stage === "source" && <>
          <button className="production-drop" disabled={busy} onClick={() => sourceInput.current?.click()}
            onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); event.stopPropagation(); const file = event.dataTransfer.files[0]; if (file && !busy) props.onUpload(file); }}>
            <Upload size={26} /><strong>{text("Choose footage or a project", "Choisir une vidéo ou un projet")}</strong><small>MP4 · MOV · WebM · .clipflow</small>
          </button>
          <div className="production-actions">
            <button className="secondary-action" onClick={props.onDemo} disabled={busy}><Film size={16} /> {text("Open a sample", "Ouvrir un exemple")}</button>
            <button className="secondary-action" onClick={props.onProjects}><FolderOpen size={16} /> {text("Saved projects", "Projets enregistrés")}</button>
          </div>
          {project && <div className="production-source-caption"><strong>{text("Source captions", "Sous-titres source")}</strong>
            <p>{project.transcript?.length ? text(`${project.transcript.length} timed passages`, `${project.transcript.length} passages horodatés`) : text("Add subtitles for a dialogue-based edit.", "Ajoutez des sous-titres pour un montage basé sur les dialogues.")}</p>
            <div className="production-actions"><button className="secondary-action" disabled={busy} onClick={() => subtitleInput.current?.click()}><Captions size={16} /> {text("Import SRT or VTT", "Importer un SRT ou VTT")}</button>
              {props.canTranscribe && <button className="secondary-action" disabled={busy} onClick={props.onTranscribe}>{text("Transcribe", "Transcrire")}</button>}</div>
            <button className="primary-action" onClick={() => move("plan")}>{text("Plan the cut", "Préparer le montage")} <ArrowRight size={16} /></button>
          </div>}
        </>}
        {stage === "plan" && project && <>
          <div className="production-segmented" aria-label={text("Planning method", "Méthode de préparation")}>
            {([ ["local", text("Suggestions", "Suggestions")], ["chat", "ChatGPT"], ["manual", text("Manual", "Manuel")] ] as const).map(([id, label]) => <button key={id} aria-pressed={method === id} onClick={() => { setMethod(id); setError(""); }}>{label}</button>)}
          </div>
          <label className="production-field">{text("Output format", "Format de sortie")}<select value={ratio} onChange={event => setRatio(event.target.value as EditBrief["format"])}>{ratios.map(value => <option key={value}>{value}</option>)}</select></label>
          {method === "local" && <>
            <label className="production-field">{text("Purpose", "Objectif")}<select value={goal} onChange={event => setGoal(event.target.value as EditBrief["style"])}>
              <option value="social">{text("Share a highlight", "Partager un moment fort")}</option><option value="story">{text("Tell a story", "Raconter une histoire")}</option><option value="visual">{text("Show a process", "Montrer un processus")}</option>
            </select></label>
            <label className="production-field">{text("What should it focus on?", "Quel sujet privilégier ?")}<input value={focus} maxLength={140} onChange={event => setFocus(event.target.value)} placeholder={text("Optional", "Facultatif")} /></label>
            <button className="primary-action" disabled={busy} onClick={() => props.onFind({ style: goal, format: ratio, focus, opening_text: "", count: 3, download_speech: false, visible_captions: false, finish: "film" })}>{text("Find moments", "Proposer des extraits")}</button>
          </>}
          {method === "chat" && <>
            <p>{text("Copy the prompt into ChatGPT with your own account, then paste the JSON edit plan here. Review the source timestamps before creating the cut.", "Copiez le prompt dans ChatGPT avec votre compte, puis collez le plan JSON ici. Vérifiez les horodatages de la source avant de créer le montage.")}</p>
            <label className="production-field">{text("Brief", "Brief")}<input value={focus} maxLength={140} onChange={event => setFocus(event.target.value)} placeholder={text("Audience, story or intended result", "Public, récit ou résultat visé")} /></label>
            <div className="production-actions"><button className="secondary-action" onClick={copyPrompt}><Clipboard size={16} /> {text("Copy prompt", "Copier le prompt")}</button><a href="https://chatgpt.com/" target="_blank" rel="noreferrer">{text("Open ChatGPT", "Ouvrir ChatGPT")}</a></div>
            {feedback && <p role="status">{feedback}</p>}
            <details className="production-prompt"><summary>{text("View prompt", "Afficher le prompt")}</summary><textarea rows={8} readOnly aria-label={text("ChatGPT prompt", "Prompt ChatGPT")} value={planPrompt} /></details>
            <label className="production-field">{text("Edit plan JSON", "Plan de montage JSON")}<textarea value={json} maxLength={24000} rows={5} spellCheck={false} onChange={event => setJson(event.target.value)} /></label>
            <button className="primary-action" disabled={!json.trim() || busy} onClick={() => void perform(async () => {
              await props.onCreate(parseEditPlan(json, project.duration)); move("edit");
            })}>{text("Create editable cut", "Créer le montage modifiable")}</button>
          </>}
          {method === "manual" && <>
            <div className="production-fields"><label className="production-field">{text("Source start (s)", "Début source (s)")}<input type="number" min="0" step="any" value={rangeStart} onChange={event => setRangeStart(event.target.value)} /></label>
              <label className="production-field">{text("Source end (s)", "Fin source (s)")}<input type="number" min="0" max={project.duration} step="any" value={rangeEnd} onChange={event => setRangeEnd(event.target.value)} /></label></div>
            <div className="production-actions"><button className="secondary-action" onClick={() => setRangeStart(playheadRef.current.source.toFixed(2))}>{text("Mark in", "Marquer l’entrée")}</button><button className="secondary-action" onClick={() => setRangeEnd(Math.min(project.duration, playheadRef.current.source).toFixed(2))}>{text("Mark out", "Marquer la sortie")}</button></div>
            <button className="primary-action" disabled={busy || !rangeStart.trim() || !rangeEnd.trim()} onClick={() => void perform(() => makeManual(Number(rangeStart), Number(rangeEnd)))}>{text("Create editable cut", "Créer le montage modifiable")}</button>
          </>}
          {!!cases.length && <div className="production-cuts" aria-label={text("Available cuts", "Montages disponibles")}>
            {cases.map(item => <button className="production-cut" key={item.id} disabled={busy} onClick={() => select(item)}><strong>{item.title}</strong><span>{precise(item.start)} – {precise(item.end)}</span><ArrowRight size={15} /></button>)}
            <button className="secondary-action" onClick={downloadShortlist}><Download size={15} /> {text("Download shortlist", "Télécharger la sélection")}</button>
          </div>}
        </>}
        {stage === "edit" && clip && project && <>
          <label className="production-field">{text("Working cut", "Montage en cours")}<select value={clip.id} onChange={event => { const item = cases.find(value => value.id === event.target.value); if (item) select(item); }}>{cases.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <div className="production-segmented" aria-label={text("Editing controls", "Outils de montage")}>{tabs.map(item => <button key={item.id} aria-pressed={tab === item.id} onClick={() => { setTab(item.id); setError(""); }}>{item.name}</button>)}</div>
          {tab === "cut" && <><label className="production-field">{text("Cut name", "Nom du montage")}<input value={clip.title} maxLength={150} disabled={busy} onChange={event => props.onChange(clip.id, { title: event.target.value })} /></label>
            <FilmFinishPanel key={JSON.stringify([clip.id, clip.start, clip.end, clip.pause_cuts, clip.film_finish])}
              expanded clip={clip} duration={project.duration} disabled={busy} onApply={patch => props.onChange(clip.id, patch)} /></>}
          {tab === "frame" && <>
            <label className="production-field">{text("Canvas", "Cadre")}<select value={clip.aspect_ratio ?? "9:16"} disabled={busy} onChange={event => props.onChange(clip.id, { aspect_ratio: event.target.value as Clip["aspect_ratio"] })}>{[...ratios, "1:1"].map(value => <option key={value}>{value}</option>)}</select></label>
            <label className="production-field">{text("Framing", "Cadrage")}<select value={clip.framing} disabled={busy} onChange={event => props.onChange(clip.id, { framing: event.target.value as Clip["framing"], camera_keyframes: [] })}>
              <option value="follow">{text("Follow in the rendered cut", "Suivre dans le rendu")}</option><option value="manual">{text("Fill the frame", "Remplir le cadre")}</option><option value="fit">{text("Fit the source", "Conserver la source")}</option><option value="blur">{text("Blur the background", "Flouter l’arrière-plan")}</option>
            </select></label>
            {clip.framing === "manual" && <label className="production-field">{text("Horizontal focus", "Position horizontale")}<input type="range" min="0" max="1" step=".01" value={clip.focus_x} disabled={busy} onChange={event => props.onChange(clip.id, { focus_x: Number(event.target.value), camera_keyframes: [] })} /></label>}
          </>}
          {tab === "captions" && <>
            <label className="production-check"><input type="checkbox" checked={clip.caption_enabled !== false} disabled={busy} onChange={event => props.onChange(clip.id, { caption_enabled: event.target.checked })} />{text("Show captions", "Afficher les sous-titres")}</label>
            <label className="production-field">{text("Caption height", "Hauteur des sous-titres")}<input type="range" min=".15" max=".96" step=".01" value={clip.caption_y ?? 0.86} disabled={busy} onChange={event => props.onChange(clip.id, { caption_y: Number(event.target.value) })} /></label>
            <div className="production-actions"><button className="secondary-action" disabled={busy} onClick={() => subtitleInput.current?.click()}>{text("Import SRT or VTT", "Importer un SRT ou VTT")}</button>
              {props.canTranscribe && <button className="secondary-action" disabled={busy} onClick={props.onTranscribe}>{text("Transcribe source", "Transcrire la source")}</button>}</div>
            {Boolean(project.transcript?.length) && <details className="production-prompt"><summary>{text("Correct the source transcript", "Corriger la transcription source")}</summary>
              <TranscriptPanel projectId={project.id} segments={project.transcript ?? emptyTranscript} busy={busy}
                onSeek={time => seek("source", time)} onSave={props.onSaveTranscript} onCreateClip={makeManual} onTranscribe={props.onTranscribe} />
            </details>}
          </>}
          {tab === "broll" && <>
            <p>{text("Add a video over the cut at the playhead. Clipflow keeps the original audio and renders captions above it.", "Ajoutez une vidéo au-dessus du montage à la tête de lecture. Clipflow conserve le son source et incruste les sous-titres.")}</p>
            <div className="production-actions"><button className="primary-action" disabled={busy} onClick={() => insertInput.current?.click()}><Plus size={16}/>{text("Add B-roll video", "Ajouter un plan de coupe")}</button><a href="https://higgsfield.ai/" target="_blank" rel="noreferrer">Higgsfield</a></div>
            {(clip.cutaways ?? []).map((item, index, all) => <CutawayControls key={`${item.asset}:${item.start}:${item.duration}:${item.offset}`} value={item} disabled={busy} name={project.cutaway_assets?.find(asset => asset.id === item.asset)?.name ?? "B-roll"}
              onSave={updated => applyCutaways(all.map((value, position) => position === index ? updated : value))} onRemove={() => applyCutaways(all.filter((_, position) => position !== index))} />)}
          </>}
          {tab === "sound" && <>
            <label className="production-field">{text("Source audio level", "Niveau du son source")} · {Math.round((clip.audio_volume ?? 1) * 100)}%<input type="range" min="0" max="1.5" step=".01" value={clip.audio_volume ?? 1} disabled={busy} onChange={event => props.onChange(clip.id, { audio_volume: Number(event.target.value) })} /></label>
            <label className="production-check"><input type="checkbox" checked={Boolean(clip.audio_fade)} disabled={busy} onChange={event => props.onChange(clip.id, { audio_fade: event.target.checked ? 0.15 : 0 })}/>{text("Fade the audio at the edges", "Ajouter des fondus sonores")}</label>
            <label className="production-check"><input type="checkbox" checked={Boolean(clip.audio_denoise)} disabled={busy} onChange={event => props.onChange(clip.id, { audio_denoise: event.target.checked })}/>{text("Reduce background noise in the render", "Réduire le bruit de fond dans le rendu")}</label>
          </>}
          <div className="production-panel-bottom"><button className="primary-action" onClick={() => move("review")}>{text("Review the cut", "Vérifier le montage")} <ArrowRight size={16} /></button></div>
        </>}
        {stage === "review" && clip && <>
          <p>{canReview ? text("Play the rendered cut and check the captions, framing and sound.", "Vérifiez les sous-titres, le cadrage et le son du rendu.") : text("Render the current edit to see the actual framing, audio and effects.", "Générez le rendu pour vérifier le cadrage, le son et les effets.")}</p>
          <div className="production-actions">
            {canReview ? <button className="secondary-action" onClick={() => setProofMode(value => !value)}>{proofMode ? text("Show live edit", "Voir le montage") : text("Show rendered preview", "Voir le rendu")}</button> : <button className="primary-action" disabled={busy} onClick={() => { setBadProof(""); setProofMode(true); props.onRender(clip.id); }}><Play size={16} /> {text("Render preview", "Générer l’aperçu")}</button>}
            {canReview && <button className="primary-action" onClick={() => move("export")}>{text("Continue to export", "Passer à l’export")} <ArrowRight size={16} /></button>}
          </div>
        </>}
        {stage === "export" && clip && <>
          <p>{clip.title} · {precise(total)} · {clip.aspect_ratio ?? "9:16"}</p>
          <label className="production-field">{text("Resolution", "Résolution")}<select value={clip.resolution} disabled={busy} onChange={event => props.onChange(clip.id, { resolution: Number(event.target.value) })}>
            <option value="180">180p</option><option value="360">360p</option><option value="720">720p</option><option value="1080">1080p</option>
          </select></label>
          <div className="production-actions">
            {clip.download_url ? <a className="primary-action" download={clip.download_name ?? true} href={clip.download_url}><Download size={16} /> {text("Download video", "Télécharger la vidéo")}</a> :
              <button className="primary-action" disabled={busy} onClick={() => props.onExport(clip.id)}><Download size={16} /> {text("Export video", "Exporter la vidéo")}</button>}
            <button className="secondary-action" disabled={busy} onClick={() => props.onCaptions(clip.id)}>{text("Download SRT", "Télécharger le SRT")}</button>
          </div>
        </>}
        {error && <p className="production-error" role="alert">{error}</p>}
      </section>
      <section className="production-picture" aria-label={text("Preview and timeline", "Aperçu et chronologie")}>
        {project && footage ? <>
          {showRendered ? <div className="production-proof"><header>{text("Rendered preview", "Aperçu rendu")}</header><video src={proof} controls playsInline onError={() => setBadProof(proof)} /></div> :
            <Monitor project={footage} url={project.source_url || ""} playback={playback} onSeek={seek} onTime={onTime} guides={guides} setGuides={setGuides} cutaways={overlays} />}
          {clip && <StudioTimeline clip={clip} total={total} position={playback.mode === "cut" ? playhead.cut : 0} seek={time => { setProofMode(false); seek("cut", time); }} />}
          <p className="production-save">{props.saveState === "saved" ? text("Saved on this device", "Enregistré sur cet appareil") : props.saveState === "error" ? text("Save failed. Open Advanced editor to retry.", "Échec de l’enregistrement. Ouvrez l’éditeur avancé pour réessayer.") : text("Saving changes…", "Enregistrement…")}</p>
        </> : <div className="production-empty"><Film size={30} /><strong>{text("Start with footage", "Commencez par une vidéo")}</strong><button className="secondary-action" onClick={props.onCaseStudy}>{text("View the example film and project", "Voir le film et son projet")}</button></div>}
      </section>
    </div>
    {fileField(sourceInput, "video/*,.mp4,.mov,.webm,.mkv,.clipflow", text("Source footage", "Vidéo source"), props.onUpload)}
    {fileField(subtitleInput, ".srt,.vtt", text("Subtitle file", "Fichier de sous-titres"), props.onSubtitles)}
    {fileField(insertInput, "video/*,.mp4,.mov,.webm", text("B-roll video file", "Fichier vidéo de plan de coupe"), file => {
      if (clip) void perform(() => props.onBroll(clip, file, playback.mode === "cut" ? playheadRef.current.cut : sourceToCut(clip, playheadRef.current.source) / (clip.playback_speed || 1)));
    })}
  </main>;
}

function CutawayControls({ value, disabled, name, onSave, onRemove }: {
  value: Cutaway; disabled: boolean; name: string; onSave: (item: Cutaway) => void; onRemove: () => void;
}) {
  const [start, setStart] = useState(String(value.start));
  const [duration, setDuration] = useState(String(value.duration));
  const [offset, setOffset] = useState(String(value.offset));
  return <fieldset className="production-insert" disabled={disabled}>
    <legend>{name}</legend>
    <div className="production-fields">
      <label className="production-field">{text("Cut time (s)", "Position (s)")}<input type="number" min="0" step="any" value={start} onChange={event => setStart(event.target.value)} /></label>
      <label className="production-field">{text("Duration (s)", "Durée (s)")}<input type="number" min=".05" step="any" value={duration} onChange={event => setDuration(event.target.value)} /></label>
      <label className="production-field">{text("B-roll in (s)", "Début source (s)")}<input type="number" min="0" step="any" value={offset} onChange={event => setOffset(event.target.value)} /></label>
    </div>
    <div className="production-actions"><button className="secondary-action" disabled={![start, duration, offset].every(field => field.trim())} onClick={() => onSave({ ...value, start: Number(start), duration: Number(duration), offset: Number(offset) })}>{text("Apply timing", "Appliquer")}</button>
      <button className="secondary-action" onClick={onRemove}>{text("Remove insert", "Retirer le plan")}</button></div>
  </fieldset>;
}

function StudioTimeline({ clip, total, position, seek }: { clip: Clip; total: number; position: number; seek: (time: number) => void }) {
  if (!total) return null;
  const scale = (time: number) => `${Math.min(100, Math.max(0, time / total * 100))}%`;
  const speed = clip.playback_speed || 1;
  const ranges = clipSourceRanges(clip);
  return <section className="production-timeline" aria-label={text("Edit timeline", "Chronologie du montage")}>
    <header><strong><Layers3 size={16} /> {text("Timeline", "Chronologie")}</strong><span>{precise(position)} / {precise(total)}</span></header>
    <div className="production-track"><span>{text("Source", "Source")}</span><div>{ranges.map((range, index) => {
      const start = sourceToCut(clip, range.start) / speed;
      return <button key={range.start} style={{ left: scale(start), width: scale((range.end - range.start) / speed) }} onClick={() => seek(start)} aria-label={`${text("Play section", "Lire la section")} ${index + 1}`}>{precise(range.start)}</button>;
    })}<i style={{ left: scale(position) }} /></div></div>
    <div className="production-track production-broll-track"><span>B-roll</span><div>{normalizeCutaways(clip.cutaways ?? [], total).map((item, index) => <button key={`${item.asset}:${item.start}`} style={{ left: scale(item.start), width: scale(item.duration) }} onClick={() => seek(item.start)} aria-label={`B-roll ${index + 1}`}>{index + 1}</button>)}<i style={{ left: scale(position) }} /></div></div>
  </section>;
}
