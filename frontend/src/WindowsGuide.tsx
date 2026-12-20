import { ArrowRight, Download } from "lucide-react";
import { fr, text } from "./guideLanguage";
import { desktopRelease } from "./browser/mode";
import "./ProductionStudio.css";

export default function WindowsGuide({ onStudio }: { onStudio: () => void }) {
  return <main className="workspace-page production-guide" lang={fr ? "fr" : "en"}>
    <header className="page-heading"><div><h1>{text("Run Clipflow on Windows", "Lancer Clipflow sous Windows")}</h1>
      <p>{text("Set up the local Studio and use your existing ChatGPT account to plan a cut.", "Installez Studio en local et utilisez votre compte ChatGPT pour préparer un montage.")}</p></div></header>
    <ol className="production-guide-steps">
      <li><h2>{text("Start the local Studio", "Démarrer Studio en local")}</h2>
        <p>{text("Download the Windows x64 ZIP, extract the whole folder, and run Start Film Editor.cmd. Keep the extracted files together. You can also open the hosted Studio in current Edge or Chrome.", "Téléchargez le ZIP Windows x64, extrayez le dossier complet, puis lancez Start Film Editor.cmd. Gardez tous les fichiers ensemble. Vous pouvez aussi ouvrir Studio dans Edge ou Chrome.")}</p>
        <a className="primary-action" href={desktopRelease}><Download size={16} /> {text("Download the Windows build", "Télécharger la version Windows")}</a>
      </li>
      <li><h2>{text("Bring in a source", "Importer une source")}</h2>
        <p>{text("Open a video from Source, then import its SRT or VTT if you have one. To try an assembled project, download Before the board from Example and open the .clipflow file.", "Ouvrez une vidéo dans Source, puis importez un SRT ou VTT si vous en avez un. Pour essayer un projet déjà monté, téléchargez Avant la carte depuis Exemple et ouvrez le fichier .clipflow.")}</p>
      </li>
      <li><h2>{text("Use your ChatGPT subscription", "Utiliser votre abonnement ChatGPT")}</h2>
        <p>{text("In Plan, choose ChatGPT and copy the prompt. Sign in at chatgpt.com with your own account, paste the prompt, and send it. If the prompt has a transcript placeholder, add timestamped text first. Copy the returned JSON into Clipflow and select Create editable cut.", "Dans Plan, choisissez ChatGPT et copiez le prompt. Connectez-vous sur chatgpt.com avec votre compte, collez le prompt et envoyez-le. Si la transcription manque, ajoutez d’abord le texte horodaté. Copiez le JSON obtenu dans Clipflow, puis sélectionnez Créer le montage modifiable.")}</p>
        <p>{text("Suggestions and Manual also work without a ChatGPT account. If you create B-roll in Higgsfield, download the video using your Higgsfield account and add it in Edit → B-roll.", "Suggestions et Manuel fonctionnent aussi sans compte ChatGPT. Pour utiliser un plan de coupe Higgsfield, téléchargez la vidéo depuis votre compte Higgsfield, puis ajoutez-la dans Montage → B-roll.")}</p>
        <a href="https://chatgpt.com/" target="_blank" rel="noreferrer">{text("Open ChatGPT", "Ouvrir ChatGPT")}</a>
      </li>
      <li><h2>{text("Review and export", "Vérifier et exporter")}</h2>
        <p>{text("In Edit, adjust the sections, titles, framing, captions and sound. In Review, render and watch the finished preview. In Export, choose a resolution and download the video or subtitles. Playback, editing and export run on your PC.", "Dans Montage, ajustez les sections, titres, le cadrage, les sous-titres et le son. Dans Aperçu, générez puis regardez le rendu. Dans Export, choisissez une résolution et téléchargez la vidéo ou les sous-titres. La lecture, le montage et l’export se font sur votre PC.")}</p>
        <button className="primary-action" onClick={onStudio}>{text("Open Studio", "Ouvrir Studio")} <ArrowRight size={16} /></button>
      </li>
    </ol>
  </main>;
}
