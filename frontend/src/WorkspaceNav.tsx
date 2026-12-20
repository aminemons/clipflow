import {text} from "./guideLanguage";
import { browserWorkspace, cloudWorkspace, desktopRelease } from "./browser/mode";
import type {} from "./studio/assistant";
import {
  Clapperboard,
  Download,
  Film,
  Cloud,
  FolderOpen,
  HelpCircle,
  Plus,
  Settings2,
  Scissors,
  Send,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { TourPage } from "./GuidedTour";
import { useEffect, useState } from "react";
import { useHostedAuth } from "./HostedGate";

export default function WorkspaceNav({
  page,
  onNavigate,
  onNew,
  onTour,
  hasProject,
  projectTitle,
  compact,
  onCompact,
  activeJobs,
}: {
  page: TourPage | "guide" | "directors-cut" | "windows-guide";
  onNavigate: (page: TourPage | "guide" | "directors-cut" | "windows-guide") => void;
  onNew: () => void;
  onTour: () => void;
  hasProject: boolean;
  projectTitle?: string;
  compact: boolean;
  onCompact: () => void;
  activeJobs: number;
}) {
  const { hosted } = useHostedAuth();
  const [desktopReady, setDesktopReady] = useState(false);
  useEffect(() => {
    if (browserWorkspace) return;
    fetch("/api/desktop")
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => setDesktopReady(!!r?.available))
      .catch(() => undefined);
  }, []);
  return (
    <aside
      className={`workspace-nav${browserWorkspace ? " nav-with-guide" : ""}${compact ? " nav-compact" : ""}`}
      aria-label="Main navigation"
    >
      <button
        className="workspace-brand"
        onClick={() => onNavigate(browserWorkspace ? "guide" : "projects")}
        aria-label="Clipflow home"
      >
        <span>
          <Clapperboard size={21} />
        </span>
        <strong>clipflow</strong>
      </button>
      <button className="nav-new" onClick={onNew} title="New project">
        <Plus size={18} />
        <span>{text("New project","Nouveau projet")}</span>
      </button>
      <nav>
        {(
          [
            ...(browserWorkspace ? [
              { id: "guide", label: "Studio", icon: Scissors },
              { id: "directors-cut", label: text("Example","Exemple"), icon: Film },
            ] as const : []),
            { id: "projects", label: text("Projects","Projets"), icon: FolderOpen },
            { id: "editor", label: browserWorkspace ? text("Advanced", "Avancé") : text("Editor","Montage"), icon: Clapperboard },
            { id: "exports", label: "Exports", icon: Download },
            ...(!browserWorkspace ? [{ id: "publish", label: text("Publish","Publier"), icon: Send }] as const : []),
            { id: "settings", label: text("Settings","Réglages"), icon: Settings2 },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            data-tour={`${id}-nav`}
            className={page === id ? "nav-active" : ""}
            aria-current={page === id ? "page" : undefined}
            onClick={() => onNavigate(id)}
            title={
              id === "editor" && hasProject ? `Continue ${projectTitle}` : label
            }
          >
            <Icon size={19} />
            <span>{label}</span>
            {id === "exports" && activeJobs > 0 && <b>{activeJobs}</b>}
          </button>
        ))}
      </nav>
      {hasProject && (
        <div className="nav-current">
          <span>{text("Open project","Projet ouvert")}</span>
          <button onClick={() => onNavigate(browserWorkspace ? "guide" : "editor")} title={projectTitle}>
            {projectTitle}
          </button>
        </div>
      )}
      <div className="nav-bottom">
        {(desktopReady || browserWorkspace) && (
          <button
            title="Download Windows desktop app · unzip and run Clipflow.exe"
            onClick={() => {
              if (browserWorkspace) window.open(desktopRelease, "_blank", "noopener,noreferrer");
              else window.location.href = "/api/desktop/download";
            }}
          >
            <Download size={18} />
            <span>{text("Download desktop","Appli Windows")}</span>
          </button>
        )}
        {browserWorkspace && !window.clipflowDesktop && <button onClick={() => window.open(cloudWorkspace, "_blank", "noopener,noreferrer")} title="Full cloud workspace">
          <Cloud size={18} />
          <span>{text("Cloud workspace","Espace cloud")}</span>
        </button>}
        {!browserWorkspace && !hosted && <button onClick={() => window.open("/browser.html", "_blank", "noopener,noreferrer")} title="Open the local film editor">
          <Film size={18} />
          <span>Local film editor</span>
        </button>}
        <button onClick={browserWorkspace ? () => onNavigate("windows-guide") : onTour} title={browserWorkspace ? "Windows setup guide" : "Take a guided tour"}>
          <HelpCircle size={18} />
          <span>{browserWorkspace ? text("Windows guide","Guide Windows") : text("Take a tour","Visite (EN)")}</span>
        </button>
        <button
          onClick={onCompact}
          title={compact ? "Expand navigation" : "Collapse navigation"}
        >
          {compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          <span>{text("Collapse sidebar","Réduire")}</span>
        </button>
        <p>{hosted ? "Saved in this private workspace" : text("Saved on this computer","Sur cet appareil")}</p>
      </div>
    </aside>
  );
}
