//! TNC Simulator Setup: one exe that installs the Business and/or Play desktop app and the offline simulator file.
//!
//! The exe is this small program with a payload appended to it (see `payload`): the editions' own NSIS installers
//! (built by Tauri from tauri.business.conf.json / tauri.play.conf.json) and the single-file simulator. Setup runs
//! the chosen installers silently, then writes ONE entry under Apps & features ("TNC 426-430 Simulator") whose
//! uninstaller is a copy of this exe without the payload; the editions' own entries are hidden (SystemComponent).
//!
//! Command line (Windows style, case-insensitive; `--silent` / `--variant=` / `--dir=` / `--uninstall` also work):
//!   tnc-setup.exe                       the window: landing, the three choices, install, done
//!   tnc-setup.exe /S                    silent, variant full, per-user, default folders, no window, no sound
//!   tnc-setup.exe /S /VARIANT=play      silent, one variant: full | business | play
//!   tnc-setup.exe /S /D=C:\some\dir     silent into another folder (editions in <dir>\Business, <dir>\Play)
//!   tnc-setup.exe /MUTE                 the window, sound off from the start
//!   uninstall.exe /UNINSTALL [/S]       remove what setup installed (the editions' program data is kept)
//! Exit code: 0 done, 1 failed, 2 bad command line.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod payload;
#[cfg(windows)]
mod win;

use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Variant {
    Full,
    Business,
    Play,
}

impl Variant {
    fn parse(s: &str) -> Option<Self> {
        match s.to_ascii_lowercase().as_str() {
            "full" => Some(Self::Full),
            "business" => Some(Self::Business),
            "play" => Some(Self::Play),
            _ => None,
        }
    }
    pub fn editions(self) -> &'static [Edition] {
        match self {
            Self::Full => &[Edition::Business, Edition::Play],
            Self::Business => &[Edition::Business],
            Self::Play => &[Edition::Play],
        }
    }
    pub fn simulator_file(self) -> bool {
        self == Self::Full
    }
    pub fn name(self) -> &'static str {
        match self {
            Self::Full => "full",
            Self::Business => "business",
            Self::Play => "play",
        }
    }
}

/// An edition = one Tauri app with its own NSIS installer. `product` must equal the productName in its conf file:
/// the NSIS installer uses it for the default folder and the Apps & features key.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Edition {
    Business,
    Play,
}

impl Edition {
    pub const ALL: [Edition; 2] = [Edition::Business, Edition::Play];
    pub fn product(self) -> &'static str {
        match self {
            Self::Business => "TNC 426-430 Business",
            Self::Play => "TNC 5511 Play",
        }
    }
    /// file name inside the payload
    pub fn payload_name(self) -> &'static str {
        match self {
            Self::Business => "business-setup.exe",
            Self::Play => "play-setup.exe",
        }
    }
    /// sub-folder when /D= is given
    pub fn sub_dir(self) -> &'static str {
        match self {
            Self::Business => "Business",
            Self::Play => "Play",
        }
    }
    pub fn exe(self) -> &'static str {
        // Tauri names the app exe after the crate's binary (tnc-desktop), the same for both editions
        "tnc-desktop.exe"
    }
}

#[derive(Debug, Default)]
struct Args {
    silent: bool,
    mute: bool,
    uninstall: bool,
    variant: Option<Variant>,
    dir: Option<PathBuf>,
}

fn parse_args(raw: impl Iterator<Item = String>) -> Result<Args, String> {
    let mut a = Args::default();
    for arg in raw {
        let low = arg.to_ascii_lowercase();
        let val = |prefixes: &[&str]| prefixes.iter().find_map(|p| low.starts_with(p).then(|| arg[p.len()..].to_string()));
        if low == "/s" || low == "--silent" || low == "/silent" {
            a.silent = true;
        } else if low == "/mute" || low == "--mute" {
            a.mute = true;
        } else if low == "/uninstall" || low == "--uninstall" {
            a.uninstall = true;
        } else if let Some(v) = val(&["/variant=", "--variant="]) {
            a.variant = Some(Variant::parse(&v).ok_or_else(|| format!("unknown variant {v:?} (full | business | play)"))?);
        } else if let Some(v) = val(&["/d=", "--dir="]) {
            if v.trim().is_empty() {
                return Err("empty /D=".into());
            }
            a.dir = Some(PathBuf::from(v.trim_matches('"')));
        } else {
            return Err(format!("unknown argument {arg:?}"));
        }
    }
    Ok(a)
}

/// What the page asks for when it opens.
#[derive(Serialize, Clone)]
struct Info {
    mode: &'static str,
    version: String,
    default_variant: Variant,
    installed: Option<String>,
    mute: bool,
    payload_ok: bool,
}

struct Ctx {
    args: Args,
    busy: Mutex<bool>,
}

#[derive(Serialize, Clone)]
struct Progress {
    step: String,
    done: u32,
    total: u32,
}

#[tauri::command]
fn info(ctx: tauri::State<'_, Ctx>) -> Info {
    let p = payload::Payload::open_self();
    Info {
        mode: if ctx.args.uninstall { "uninstall" } else { "install" },
        version: p.as_ref().map(|p| p.version.clone()).unwrap_or_else(|_| installed_version().unwrap_or_default()),
        default_variant: ctx.args.variant.unwrap_or(Variant::Full),
        installed: installed_variant(),
        mute: ctx.args.mute,
        payload_ok: p.is_ok(),
    }
}

#[tauri::command]
async fn install(app: tauri::AppHandle, variant: String) -> Result<(), String> {
    let v = Variant::parse(&variant).ok_or("unknown variant")?;
    let ctx = app.state::<Ctx>();
    {
        let mut b = ctx.busy.lock().unwrap();
        if *b {
            return Err("already running".into());
        }
        *b = true;
    }
    let dir = ctx.args.dir.clone();
    let a2 = app.clone();
    let r = tauri::async_runtime::spawn_blocking(move || {
        run_install(v, dir.as_deref(), &mut |step, done, total| {
            let _ = a2.emit("progress", Progress { step: step.into(), done, total });
        })
    })
    .await
    .map_err(|e| e.to_string())?;
    *ctx.busy.lock().unwrap() = false;
    r
}

#[tauri::command]
async fn uninstall(app: tauri::AppHandle) -> Result<(), String> {
    let a2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        run_uninstall(&mut |step, done, total| {
            let _ = a2.emit("progress", Progress { step: step.into(), done, total });
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Start an installed edition ("business" | "play") or open the simulator file ("file").
#[tauri::command]
fn launch(what: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::launch(&what)
    }
    #[cfg(not(windows))]
    {
        let _ = what;
        Err("Windows only".into())
    }
}

#[tauri::command]
fn quit(app: tauri::AppHandle) {
    app.exit(0);
}

type Report<'a> = &'a mut dyn FnMut(&str, u32, u32);

fn run_install(v: Variant, dir: Option<&std::path::Path>, report: Report) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::install(v, dir, report)
    }
    #[cfg(not(windows))]
    {
        let _ = (v, dir, report);
        Err("this setup installs on Windows only; on macOS use the .dmg".into())
    }
}

fn run_uninstall(report: Report) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::uninstall(report)
    }
    #[cfg(not(windows))]
    {
        let _ = report;
        Err("Windows only".into())
    }
}

fn installed_variant() -> Option<String> {
    #[cfg(windows)]
    {
        win::installed().map(|i| i.variant)
    }
    #[cfg(not(windows))]
    {
        None
    }
}

fn installed_version() -> Option<String> {
    #[cfg(windows)]
    {
        win::installed().map(|i| i.version)
    }
    #[cfg(not(windows))]
    {
        None
    }
}

fn main() {
    let args = match parse_args(std::env::args().skip(1)) {
        Ok(a) => a,
        Err(e) => {
            eprintln!("tnc-setup: {e}");
            std::process::exit(2);
        }
    };

    // Silent: no window, no webview, no sound. Exit code tells winget / a script how it went.
    if args.silent {
        let mut quiet = |step: &str, done: u32, total: u32| eprintln!("[{done}/{total}] {step}");
        let r = if args.uninstall { run_uninstall(&mut quiet) } else { run_install(args.variant.unwrap_or(Variant::Full), args.dir.as_deref(), &mut quiet) };
        match r {
            Ok(()) => std::process::exit(0),
            Err(e) => {
                eprintln!("tnc-setup: {e}");
                std::process::exit(1);
            }
        }
    }

    // The window keeps its WebView2 data in a temp folder, so nothing of setup stays behind on the PC.
    let webview_data = std::env::temp_dir().join("tnc-setup-webview");
    // the first three are the flags Tauri passes by default; autoplay lets the industrial noise start with the landing
    // page, before any click (WebView2 otherwise holds audio until a gesture). TNC_SETUP_DEBUG_PORT opens the
    // DevTools protocol on 127.0.0.1 for the window check (desktop/setup, docs/INSTALLER.md); unset in normal use.
    let mut browser_args = String::from("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required");
    if let Some(p) = std::env::var("TNC_SETUP_DEBUG_PORT").ok().and_then(|p| p.parse::<u16>().ok()) {
        browser_args.push_str(&format!(" --remote-debugging-port={p} --remote-debugging-address=127.0.0.1"));
    }
    tauri::Builder::default()
        .manage(Ctx { args, busy: Mutex::new(false) })
        .invoke_handler(tauri::generate_handler![info, install, uninstall, launch, quit])
        .setup(move |app| {
            let title = if app.state::<Ctx>().args.uninstall { "TNC 426-430 Simulator: uninstall" } else { "TNC 426-430 Simulator: setup" };
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title(title)
                .inner_size(960.0, 640.0)
                .min_inner_size(720.0, 560.0)
                .resizable(true)
                .data_directory(webview_data.clone())
                .additional_browser_args(&browser_args)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("setup window failed");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(v: &[&str]) -> Result<Args, String> {
        parse_args(v.iter().map(|s| s.to_string()))
    }

    #[test]
    fn silent_lines() {
        let a = p(&["/S"]).unwrap();
        assert!(a.silent && a.variant.is_none());
        let a = p(&["/S", "/VARIANT=play"]).unwrap();
        assert_eq!(a.variant, Some(Variant::Play));
        let a = p(&["--silent", "--variant=Business", "/D=C:\\x y"]).unwrap();
        assert_eq!(a.variant, Some(Variant::Business));
        assert_eq!(a.dir.unwrap(), PathBuf::from("C:\\x y"));
        assert!(p(&["/VARIANT=gold"]).is_err());
        assert!(p(&["/X"]).is_err());
        assert!(p(&["/UNINSTALL", "/S"]).unwrap().uninstall);
    }

    #[test]
    fn variants_cover_editions() {
        assert_eq!(Variant::Full.editions(), &[Edition::Business, Edition::Play]);
        assert!(Variant::Full.simulator_file() && !Variant::Play.simulator_file());
    }
}
