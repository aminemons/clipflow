"""Run Clipflow's local API inside a small Windows WebView2 application.

The desktop process owns the API server and chooses a random loopback port. It
stores projects and provider settings below the user's local application data
directory, so a packaged install never needs to write beside its executable.
"""

from __future__ import annotations

import argparse
import importlib
import logging
from logging.handlers import RotatingFileHandler
import os
import socket
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

from backend.speech_assets import BUNDLED_MODEL_FILES, BUNDLED_MODEL_NAME


APP_NAME = "Clipflow"
FILM_PORT = 47967
LOGGER = logging.getLogger("clipflow.desktop")
LOG_PATH: Path | None = None


def _bundle_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
    return Path(__file__).resolve().parents[1]


def _resource_dir(name: str) -> Path:
    """Locate a large resource in source and PyInstaller onedir layouts."""
    candidate = _bundle_root() / "resources" / name
    if not candidate.is_dir() and getattr(sys, "frozen", False):
        candidate = Path(sys.executable).resolve().parent / "resources" / name
    return candidate


def _app_data() -> Path:
    # LOCALAPPDATA is the standard Windows per-user, non-roaming location.
    base = os.environ.get("LOCALAPPDATA") or os.environ.get("APPDATA")
    if base:
        return Path(base) / APP_NAME
    return Path.home() / f".{APP_NAME.lower()}"


def _configure_environment() -> tuple[Path, Path]:
    app_data = _app_data()
    data_dir = app_data / "data"
    settings_file = app_data / "settings.env"
    data_dir.mkdir(parents=True, exist_ok=True)
    app_data.mkdir(parents=True, exist_ok=True)
    # These must be present before backend.config/backend.app are imported.
    os.environ.setdefault("CLIPFLOW_MODE", "local")
    os.environ["CLIPFLOW_DATA"] = str(data_dir)
    os.environ["CLIPFLOW_SETTINGS_FILE"] = str(settings_file)
    os.environ["CLIPFLOW_DESKTOP"] = "1"

    # PyInstaller keeps Python data below _internal. Large resources are kept
    # beside the executable so they can be verified and replaced independently.
    bundle_ffmpeg = _resource_dir("ffmpeg")
    ffmpeg_dir = os.environ.get("CLIPFLOW_FFMPEG_DIR")
    if not ffmpeg_dir and bundle_ffmpeg.is_dir():
        ffmpeg_dir = str(bundle_ffmpeg)
    if ffmpeg_dir:
        os.environ["CLIPFLOW_FFMPEG_DIR"] = ffmpeg_dir
        os.environ["PATH"] = ffmpeg_dir + os.pathsep + os.environ.get("PATH", "")
    bundle_node = _resource_dir("node")
    if bundle_node.is_dir() and (bundle_node / "node.exe").is_file():
        os.environ["PATH"] = str(bundle_node) + os.pathsep + os.environ.get("PATH", "")
    bundle_models = _resource_dir("models")
    if bundle_models.is_dir():
        os.environ["CLIPFLOW_BUNDLED_MODEL_DIR"] = str(bundle_models)
    return data_dir, settings_file


def _configure_logging(app_data: Path) -> Path:
    """Write startup diagnostics somewhere a packaged app can always reach."""
    global LOG_PATH
    log_dir = Path(os.environ.get("CLIPFLOW_LOG_DIR", app_data / "logs"))
    log_dir.mkdir(parents=True, exist_ok=True)
    log_path = log_dir / "desktop.log"
    LOGGER.setLevel(logging.INFO)
    LOGGER.propagate = False
    if not LOGGER.handlers:
        handler = RotatingFileHandler(
            log_path,
            maxBytes=1_000_000,
            backupCount=2,
            encoding="utf-8",
        )
        handler.setFormatter(
            logging.Formatter("%(asctime)s %(levelname)s %(message)s")
        )
        LOGGER.addHandler(handler)
    LOG_PATH = log_path
    return log_path


def _assert_frozen_speech_assets() -> None:
    """Fail at startup when a portable build omitted faster-whisper data."""
    if not getattr(sys, "frozen", False):
        return
    assets = _bundle_root() / "faster_whisper" / "assets"
    names = {path.name for path in assets.glob("silero*.onnx") if path.is_file()}
    valid = "silero_vad_v6.onnx" in names or {
        "silero_encoder_v5.onnx",
        "silero_decoder_v5.onnx",
    }.issubset(names)
    model = _resource_dir("models") / BUNDLED_MODEL_NAME
    if not valid or not all((model / name).is_file() for name in BUNDLED_MODEL_FILES):
        raise RuntimeError(
            "This Clipflow package is incomplete: local speech files are missing. "
            "Download a rebuilt desktop package before creating automatic clips."
        )


def _show_startup_message(message: str, *, error: bool = False) -> None:
    """Make a startup problem visible when the executable has no console."""
    print(message, file=sys.stderr if error else sys.stdout, flush=True)
    if os.name != "nt" or os.environ.get("CLIPFLOW_NO_DIALOG") == "1":
        return
    try:
        import ctypes

        flags = 0x00000010 if error else 0x00000040  # MB_ICONERROR / MB_ICONINFORMATION
        ctypes.windll.user32.MessageBoxW(0, message, APP_NAME, flags | 0x00000000)
    except Exception:
        # Logging has already captured the actionable details. A broken dialog
        # API must never hide the original startup failure.
        LOGGER.debug("Could not show the startup dialog", exc_info=True)


def _browser_fallback(url: str, server_thread: threading.Thread, reason: BaseException) -> int:
    """Open the local app in a regular browser when WebView2 cannot start."""
    LOGGER.error(
        "Embedded browser startup failed; using browser fallback",
        exc_info=(type(reason), reason, reason.__traceback__),
    )
    log_path = LOG_PATH or "the Clipflow desktop log"
    try:
        opened = webbrowser.open(url, new=1)
    except Exception:
        opened = False
        LOGGER.exception("Could not open the browser fallback")

    if opened:
        message = (
            "Clipflow is running in your web browser because its embedded window "
            "could not start.\n\n"
            f"URL: {url}\n\n"
            f"Keep this process running while using Clipflow. Startup details are in:\n{log_path}"
        )
    else:
        message = (
            "Clipflow could not start its embedded window or open a browser.\n\n"
            f"Open this URL manually: {url}\n\n"
            f"Startup details are in:\n{log_path}"
        )
    _show_startup_message(message, error=not opened)

    # The API is owned by this process. Keep it alive for the browser fallback;
    # otherwise the browser would open successfully and immediately lose its API.
    try:
        while server_thread.is_alive():
            time.sleep(1)
    except KeyboardInterrupt:
        return 0
    raise RuntimeError("Clipflow API stopped while browser fallback was active")


def _pick_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _register_protocol() -> None:
    """Register clipflow:// for this Windows user without requiring elevation."""
    if os.name != "nt" or not getattr(sys, "frozen", False):
        return
    import winreg

    executable = str(Path(sys.executable).resolve())
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Classes\clipflow") as key:
        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, "URL:Clipflow Import Protocol")
        winreg.SetValueEx(key, "URL Protocol", 0, winreg.REG_SZ, "")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Classes\clipflow\shell\open\command") as key:
        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, f'"{executable}" --import-ticket "%1"')


def _run_import_ticket(link: str) -> int:
    """Handle a browser deep link without starting the local Clipflow API/UI."""
    from desktop.import_bridge import ImportBridgeError, import_ticket

    try:
        editor_url = import_ticket(link)
        opened = webbrowser.open(editor_url, new=1)
        if not opened:
            raise ImportBridgeError(f"Your project is ready. Open this address in your browser:\n{editor_url}")
        _show_startup_message("Your YouTube video is ready in Clipflow.")
        return 0
    except ImportBridgeError as exc:
        LOGGER.warning("Desktop import could not be completed: %s", exc)
        _show_startup_message(f"Clipflow could not import this video:\n\n{exc}\n\nDetails: {LOG_PATH or 'the Clipflow desktop log'}", error=True)
        return 1
    except Exception:
        LOGGER.exception("Unexpected desktop import failure")
        _show_startup_message(
            "Clipflow could not complete this import. Check your internet connection and try again.\n\n"
            f"Details: {LOG_PATH or 'the Clipflow desktop log'}",
            error=True,
        )
        return 1


def _wait_for_health(
    url: str,
    timeout: float = 30.0,
    server_holder: dict[str, object] | None = None,
) -> dict:
    deadline = time.monotonic() + timeout
    last_error: Exception | None = None
    while time.monotonic() < deadline:
        if server_holder and (server_error := server_holder.get("error")) is not None:
            raise RuntimeError(f"Clipflow API server failed: {server_error}") from server_error
        try:
            with urllib.request.urlopen(url + "/api/health", timeout=1.5) as response:
                import json

                return json.loads(response.read().decode("utf-8"))
        except (OSError, urllib.error.URLError, ValueError) as exc:
            last_error = exc
            time.sleep(0.15)
    raise RuntimeError(f"Clipflow API did not become ready: {last_error}")


def _run_server(port: int, holder: dict[str, object]):
    # Imports are intentionally delayed until environment and FFmpeg discovery
    # are configured. backend.media resolves its tools at import time.
    try:
        import uvicorn

        module = importlib.import_module("backend.app")
        config = uvicorn.Config(
            module.app,
            host="127.0.0.1",
            port=port,
            log_level="warning",
            access_log=False,
            loop="asyncio",
        )
        server = uvicorn.Server(config)
        server.install_signal_handlers = lambda: None
        holder["server"] = server
        server.run()
    except BaseException as exc:
        holder["error"] = exc
        LOGGER.exception("Clipflow API server failed")


def run(
    *, headless: bool = False, serve: bool = False, port: int | None = None, film: bool = False
) -> int:
    data_dir, _settings_file = _configure_environment()
    _configure_logging(data_dir.parent)
    _assert_frozen_speech_assets()
    LOGGER.info("Starting Clipflow desktop (frozen=%s)", getattr(sys, "frozen", False))
    chosen_port = port or (FILM_PORT if film else _pick_port())
    server_holder: dict[str, object] = {}
    server_thread = threading.Thread(
        target=_run_server,
        args=(chosen_port, server_holder),
        name="clipflow-api",
        daemon=True,
    )
    server_thread.start()
    url = f"http://127.0.0.1:{chosen_port}"
    editor_url = url + "/browser.html" if film else url
    try:
        health = _wait_for_health(url, server_holder=server_holder)
        LOGGER.info("Clipflow API ready at %s (%s)", url, health.get("status", "ok"))
        if serve:
            print(f"Clipflow desktop API ready at {url}", flush=True)
            server_thread.join()
            raise RuntimeError("API stopped unexpectedly")
        if headless:
            if film:
                with urllib.request.urlopen(editor_url, timeout=5) as response:
                    if b'content="browser"' not in response.read():
                        raise RuntimeError("The bundled film editor was not found")
            print("Clipflow desktop self-test: API ready")
            print(f"Clipflow desktop self-test: {health.get('status', 'ok')}")
            return 0

        try:
            import webview
        except Exception as exc:
            # Source checkouts can still be used without the optional native
            # window dependency. Packaged builds include pywebview, but native
            # WebView2/.NET initialization can still fail at runtime.
            return _browser_fallback(editor_url, server_thread, exc)

        def stop_server(*_args):
            server = server_holder.get("server")
            if server is not None:
                server.should_exit = True

        try:
            window = webview.create_window(
                "Clipflow",
                editor_url,
                width=1440,
                height=940,
                min_size=(960, 640),
                resizable=True,
                confirm_close=True,
            )
            window.events.closed += stop_server
            webview.start(
                gui="edgechromium", debug=False, private_mode=not film,
                storage_path=str(data_dir.parent / "film-browser") if film else None,
            )
            LOGGER.info("Embedded Clipflow window closed normally")
            return 0
        except Exception as exc:
            return _browser_fallback(editor_url, server_thread, exc)
    finally:
        # A daemon thread exits with the desktop process. Waiting briefly lets
        # in-flight writes finish while avoiding a shutdown hang on bad media.
        server = server_holder.get("server")
        if server is not None:
            server.should_exit = True
        server_thread.join(timeout=5)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--headless", "--self-test", action="store_true", help="start the local API, verify health, then exit")
    mode.add_argument("--serve", action="store_true", help="run the local API without opening the desktop window")
    parser.add_argument("--port", type=int, help="override the local editor port")
    parser.add_argument("--film", action="store_true", help="open the film editor with a persistent local workspace")
    parser.add_argument("--import-ticket", metavar="URL", help="import a YouTube video from a browser handoff")
    args = parser.parse_args(argv)
    if args.import_ticket:
        app_data = _app_data()
        app_data.mkdir(parents=True, exist_ok=True)
        _configure_logging(app_data)
        return _run_import_ticket(args.import_ticket)
    try:
        _register_protocol()
        return run(headless=args.headless, serve=args.serve, port=args.port, film=args.film)
    except KeyboardInterrupt:
        return 0
    except Exception as exc:
        LOGGER.exception("Could not start Clipflow desktop")
        message = f"Could not start Clipflow desktop: {exc}"
        log_path = LOG_PATH or "the Clipflow desktop log"
        _show_startup_message(f"{message}\n\nDetails: {log_path}", error=True)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
