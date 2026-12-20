import { useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, Clipboard, Film, Play, Scissors, SquareArrowOutUpRight } from "lucide-react";
import { editPlanPrompt, parseEditPlan, samplePlan, type EditPlan } from "./editPlan";
import type { Project } from "./editorTypes";
import { text } from "./guideLanguage";
import "./DirectorsCut.css";

const release = "https://github.com/aminemons/clipflow/releases/download/before-the-board-local";
const finishedVideo = `${release}/before-the-board-local.mp4`;
const chapters = [
  { at: 0, label: text("Start with the idea", "Poser l’idée"), note: text("A slow push toward the chip gives the opening line a subject.", "Un léger rapprochement vers la puce accompagne l’accroche.") },
  { at: 5, label: text("Show the mechanism", "Montrer le mécanisme"), note: text("A waveform marks the reset and the first change on a clock edge.", "La chronologie montre le reset et le premier changement au front d’horloge.") },
  { at: 12, label: text("End on the evidence", "Conclure par la preuve"), note: text("The scope shot gives the viewer a concrete image for verification.", "Le plan de l’oscilloscope donne une image concrète à la vérification.") },
];

type Props = {
  project: Project | null;
  busy: boolean;
  onImport: () => void;
  onOpenFilm: (file: File) => void;
  onCreate: (plan: EditPlan) => Promise<void>;
};

export default function DirectorsCut({ project, busy, onImport, onOpenFilm, onCreate }: Props) {
  const player = useRef<HTMLVideoElement>(null);
  const projectFile = useRef<HTMLInputElement>(null);
  const pendingSeek = useRef<number | null>(null);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [copyState, setCopyState] = useState("");
  const [planSource, setPlanSource] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const prompt = editPlanPrompt(project);

  function seek(time: number) {
    const video = player.current;
    if (!video) return;
    video.scrollIntoView({ block: "nearest" });
    if (video.readyState) video.currentTime = time;
    else pendingSeek.current = time;
    void video.play().catch(() => undefined);
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopyState(text("Prompt copied.", "Prompt copié."));
    } catch {
      setCopyState(text("Select and copy the prompt below.", "Sélectionnez et copiez le prompt ci-dessous."));
    }
  }

  async function createDraft() {
    if (!project || saving || busy) return;
    setError("");
    setSaving(true);
    try {
      await onCreate(parseEditPlan(planSource, project.duration));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : text("Could not create the draft.", "Impossible de créer le brouillon."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="workspace-page directors-cut" lang={text("en", "fr")}>
      <section className="cut-feature" aria-labelledby="case-title">
        <div className="cut-feature-copy">
          <div className="cut-series"><Film size={17} /> {text("Clipflow case study", "Étude de cas Clipflow")}</div>
          <h1 id="case-title">{text("Before the board", "Avant la carte")}</h1>
          <p>{text("A short film about the moment a circuit becomes something you can test. See what the edit keeps from a 25-second source, and what changes when the extra beats come out.", "Un court métrage sur le moment où le comportement d’un circuit devient vérifiable. Voyez ce que le montage retient d’une source de 25 secondes et l’effet des coupes sur le rythme.")}</p>
          <div className="cut-credit">{text("18 seconds · Vertical short · Higgsfield artwork", "18 secondes · Format vertical · Images Higgsfield")}</div>
          <div className="cut-hero-actions">
            <button className="cut-play" onClick={() => seek(0)} disabled={mediaFailed}><Play size={17} fill="currentColor" /> {text("Play the film", "Lire le film")}</button>
            <a href="#edit-workflow" onClick={event => {
              event.preventDefault();
              document.getElementById("edit-workflow")?.focus();
            }}>{text("Make your own edit", "Créer votre montage")} <ArrowRight size={17} /></a>
          </div>
          <details className="cut-transcript">
            <summary>{text("Film transcript", "Transcription du film")}</summary>
            <p lang="en">Before a chip is built, its behavior is a prediction. Give the design a clock. Apply reset. Then watch what changes. One edge. One decision. Now you have something to verify.</p>
          </details>
        </div>
        <figure className="cut-player">
          <video ref={player} src={finishedVideo} poster="/case-study/before-the-board.webp" controls playsInline preload="none"
            aria-label={text("Before the board, captioned short film", "Avant la carte, court métrage sous-titré")}
            onError={() => setMediaFailed(true)}
            onLoadedMetadata={() => {
              if (player.current && pendingSeek.current !== null) player.current.currentTime = pendingSeek.current;
              pendingSeek.current = null;
            }} />
          <figcaption>
            {mediaFailed && <span role="status">{text("The inline player is unavailable. ", "Le lecteur intégré est indisponible. ")}</span>}
            <a href={finishedVideo}><ArrowDownToLine size={15} /> {text("Download the finished MP4", "Télécharger le MP4 final")}</a>
          </figcaption>
        </figure>
      </section>

      <section className="cut-local-project" aria-labelledby="cut-project-title">
        <div>
          <h2 id="cut-project-title">{text("Recreate this film", "Recréer ce film")}</h2>
          <p>{text("The project includes the source footage, soundtrack, captions and three editable sections. Open it and choose Render preview or Export. The film above was exported using this project.", "Le projet contient la vidéo source, la bande-son, les sous-titres et trois sections modifiables. Ouvrez-le puis choisissez Aperçu ou Export. Le film ci-dessus a été exporté à partir de ce projet.")}</p>
        </div>
        <div className="cut-file-actions">
          <a href={`${release}/before-the-board.clipflow`}><ArrowDownToLine size={16} /> {text("Download the film project", "Télécharger le projet du film")}</a>
          <button type="button" className="primary-action" disabled={busy} onClick={() => projectFile.current?.click()}>{text("Open downloaded project", "Ouvrir le projet téléchargé")}</button>
          <input ref={projectFile} type="file" hidden accept=".clipflow" aria-label={text("Choose a Clipflow project file", "Choisir un fichier projet Clipflow")}
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onOpenFilm(file);
            }} />
        </div>
      </section>

      <section className="cut-decisions" aria-labelledby="cut-decisions-title">
        <h2 id="cut-decisions-title">{text("Three choices that shape the cut", "Trois choix de montage")}</h2>
        <ul>{chapters.map(chapter => <li key={chapter.at}>
          <button onClick={() => seek(chapter.at)} disabled={mediaFailed} aria-label={`${chapter.label}, 0:${String(chapter.at).padStart(2, "0")}`}>
            <Play size={13} /> 0:{String(chapter.at).padStart(2, "0")}
          </button>
          <h3>{chapter.label}</h3><p>{chapter.note}</p>
        </li>)}</ul>
        <p className="cut-note">{text("ChatGPT helped write the brief and shot plan. Two Higgsfield stills were animated into source shots. Clipflow assembled the cut and rendered the titles, captions and sound fades on device.", "ChatGPT a aidé à écrire le brief et le découpage. Deux images Higgsfield ont servi à créer les plans animés. Clipflow a assemblé le montage et calculé les titres, sous-titres et fondus sonores sur l’appareil.")}</p>
      </section>

      <section className="cut-workflow" aria-labelledby="edit-workflow">
        <header>
          <h2 id="edit-workflow" tabIndex={-1}>{text("Make your own edit", "Créer votre montage")}</h2>
          <p>{text("Plan in your own ChatGPT or Claude account and assemble the cut in Clipflow. For optional artwork, use your own Higgsfield account. Your footage stays in your browser until you choose to share or export it.", "Préparez le montage dans votre compte ChatGPT ou Claude, puis assemblez-le dans Clipflow. Pour les visuels, utilisez votre propre compte Higgsfield. Votre vidéo reste dans votre navigateur jusqu’à ce que vous décidiez de la partager ou de l’exporter.")}</p>
        </header>
        <ol>
          <li>
            <h3>{text("Bring footage and timestamps", "Importer la vidéo et ses horodatages")}</h3>
            <p>{project ? text(`Open source: ${project.title}`, `Source ouverte : ${project.title}`) : text("Import a video, then add an SRT or VTT in the editor for a timestamped transcript.", "Importez une vidéo, puis ajoutez un fichier SRT ou VTT dans l’éditeur pour obtenir une transcription horodatée.")}</p>
            <div className="cut-file-actions">
              <button className="secondary-action" onClick={onImport} disabled={busy || saving}>{project ? text("Change source", "Changer de source") : text("Import footage", "Importer une vidéo")}</button>
              <a href={`${release}/before-the-board-source.mp4`}>{text("Practice footage", "Vidéo d’exercice")} <ArrowDownToLine size={14} /></a>
              <a href={`${release}/before-the-board-source.srt`}>{text("Practice subtitles", "Sous-titres d’exercice")} <ArrowDownToLine size={14} /></a>
            </div>
          </li>
          <li>
            <h3>{text("Ask for an edit plan", "Demander un plan de montage")}</h3>
            <p>{text("Copy the prompt to your chat app. Check each proposed time range against the footage before bringing the plan back.", "Copiez le prompt dans votre assistant. Vérifiez chaque plage suggérée dans la vidéo avant de récupérer le plan.")}</p>
            <div className="cut-file-actions">
              <button className="secondary-action" onClick={copyPrompt}><Clipboard size={16} /> {text("Copy prompt", "Copier le prompt")}</button>
              <a href="https://chatgpt.com/" target="_blank" rel="noreferrer">ChatGPT <SquareArrowOutUpRight size={14} /></a>
              <span role="status">{copyState}</span>
            </div>
            <details className="cut-prompt"><summary>{text("View prompt", "Afficher le prompt")}</summary><pre>{prompt}</pre></details>
          </li>
          <li>
            <h3>{text("Build and review the cut", "Assembler et vérifier le montage")}</h3>
            <label htmlFor="edit-plan-json">{text("Paste the JSON edit plan", "Collez le plan de montage JSON")}</label>
            <textarea id="edit-plan-json" value={planSource} maxLength={24_000} spellCheck={false}
              onChange={event => { setPlanSource(event.target.value); setError(""); }} placeholder='{"title":"…","format":"9:16","opening":"…","keep":[…]}' />
            {error && <p className="cut-error" role="alert">{error}</p>}
            <div className="cut-file-actions">
              <button className="primary-action" onClick={createDraft} disabled={!project || !planSource.trim() || busy || saving}><Scissors size={16} /> {saving ? text("Creating draft…", "Création du brouillon…") : text("Create editable draft", "Créer un brouillon modifiable")}</button>
              <button className="secondary-action" onClick={() => { setPlanSource(JSON.stringify(samplePlan, null, 2)); setError(""); }} disabled={saving}>{text("Load practice plan", "Charger le plan d’exercice")}</button>
            </div>
            <p>{text("Use the editor to correct captions, reframe the subject and render a preview. For extra shots, generate or film B-roll, assemble it in a timeline editor, then import the assembled video into Clipflow for captions and export.", "Corrigez les sous-titres, recadrez le sujet et générez un aperçu dans l’éditeur. Pour des plans supplémentaires, filmez ou générez vos plans de coupe, assemblez-les dans un logiciel de montage, puis importez le résultat dans Clipflow pour les sous-titres et l’export.")}</p>
          </li>
        </ol>
      </section>
    </main>
  );
}
