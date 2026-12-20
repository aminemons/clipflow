import { useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, Play } from "lucide-react";
import { text } from "./guideLanguage";
import "./DirectorsCut.css";

const release = "https://github.com/aminemons/clipflow/releases/download/before-the-board-local";
const finishedVideo = `${release}/before-the-board-local.mp4`;
const chapters = [
  { at: 0, label: text("Start with the idea", "Poser l’idée"), note: text("A slow push toward the chip gives the opening line a subject.", "Un léger rapprochement vers la puce accompagne l’accroche.") },
  { at: 5, label: text("Show the mechanism", "Montrer le mécanisme"), note: text("A waveform marks the reset and the first change on a clock edge.", "La chronologie montre le reset et le premier changement au front d’horloge.") },
  { at: 12, label: text("End on the evidence", "Conclure par la preuve"), note: text("The scope shot gives the viewer a concrete image for verification.", "Le plan de l’oscilloscope donne une image concrète à la vérification.") },
];

export default function DirectorsCut({ busy, onImport, onOpenFilm }: {
  busy: boolean; onImport: () => void; onOpenFilm: (file: File) => void;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const projectFile = useRef<HTMLInputElement>(null);
  const pendingSeek = useRef<number | null>(null);
  const [mediaFailed, setMediaFailed] = useState(false);

  function seek(time: number) {
    const video = player.current;
    if (!video) return;
    video.scrollIntoView({ block: "nearest" });
    if (video.readyState) video.currentTime = time;
    else pendingSeek.current = time;
    void video.play().catch(() => undefined);
  }

  return <main className="workspace-page directors-cut" lang={text("en", "fr")}>
    <section className="cut-feature" aria-labelledby="case-title">
      <div className="cut-feature-copy">
        <h1 id="case-title">{text("Before the board", "Avant la carte")}</h1>
        <p>{text("An 18-second film about the moment a circuit becomes something you can test. Open the project in Studio to see its three sections, titles, captions and audio.", "Un film de 18 secondes sur le moment où un circuit devient vérifiable. Ouvrez le projet dans Studio pour voir ses trois sections, titres, sous-titres et son.")}</p>
        <div className="cut-hero-actions"><button className="cut-play" onClick={() => seek(0)} disabled={mediaFailed}><Play size={17} fill="currentColor" /> {text("Play the film", "Lire le film")}</button></div>
        <details className="cut-transcript"><summary>{text("Film transcript", "Transcription du film")}</summary>
          <p lang="en">Before a chip is built, its behavior is a prediction. Give the design a clock. Apply reset. Then watch what changes. One edge. One decision. Now you have something to verify.</p>
        </details>
      </div>
      <figure className="cut-player">
        <video ref={player} src={finishedVideo} poster="/case-study/before-the-board.webp" controls playsInline preload="none"
          aria-label={text("Before the board, captioned short film", "Avant la carte, court métrage sous-titré")}
          onError={() => setMediaFailed(true)} onLoadedMetadata={() => {
            if (player.current && pendingSeek.current !== null) player.current.currentTime = pendingSeek.current;
            pendingSeek.current = null;
          }} />
        <figcaption>{mediaFailed && <span role="status">{text("The inline player is unavailable. ", "Le lecteur intégré est indisponible. ")}</span>}
          <a href={finishedVideo}><ArrowDownToLine size={15} /> {text("Download the finished MP4", "Télécharger le MP4 final")}</a>
        </figcaption>
      </figure>
    </section>
    <section className="cut-local-project" aria-labelledby="cut-project-title">
      <div><h2 id="cut-project-title">{text("Open the project in Studio", "Ouvrir le projet dans Studio")}</h2>
        <p>{text("Download the project once, open it in Clipflow, and render the same film on your device.", "Téléchargez le projet, ouvrez-le dans Clipflow et générez le même film sur votre appareil.")}</p></div>
      <div className="cut-file-actions">
        <a href={`${release}/before-the-board.clipflow`}><ArrowDownToLine size={16} /> {text("Download the film project", "Télécharger le projet du film")}</a>
        <button type="button" className="primary-action" disabled={busy} onClick={() => projectFile.current?.click()}>{text("Open downloaded project", "Ouvrir le projet téléchargé")}</button>
        <input ref={projectFile} type="file" hidden accept=".clipflow" aria-label={text("Choose a Clipflow project file", "Choisir un fichier projet Clipflow")}
          onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) onOpenFilm(file); }} />
      </div>
    </section>
    <section className="cut-decisions" aria-labelledby="cut-decisions-title">
      <h2 id="cut-decisions-title">{text("Editing choices", "Choix de montage")}</h2>
      <ul>{chapters.map(chapter => <li key={chapter.at}>
        <button onClick={() => seek(chapter.at)} disabled={mediaFailed} aria-label={`${chapter.label}, 0:${String(chapter.at).padStart(2, "0")}`}><Play size={13} /> 0:{String(chapter.at).padStart(2, "0")}</button>
        <h3>{chapter.label}</h3><p>{chapter.note}</p>
      </li>)}</ul>
      <p className="cut-note">{text("ChatGPT helped with the brief. Two Higgsfield stills were animated into source shots. Clipflow assembled the edit and exported it locally.", "ChatGPT a aidé à écrire le brief. Deux images Higgsfield ont servi à créer les plans animés. Clipflow a assemblé et exporté le montage en local.")}</p>
      <div className="cut-file-actions"><button className="secondary-action" disabled={busy} onClick={onImport}>{text("Start with your footage", "Monter vos propres vidéos")} <ArrowRight size={16} /></button>
        <a href={`${release}/before-the-board-source.mp4`}>{text("Practice footage", "Vidéo d’exercice")} <ArrowDownToLine size={14} /></a>
        <a href={`${release}/before-the-board-source.srt`}>{text("Practice subtitles", "Sous-titres d’exercice")} <ArrowDownToLine size={14} /></a></div>
    </section>
  </main>;
}
