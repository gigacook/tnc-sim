//! Windows install / uninstall. Per-user only: everything goes to HKCU and the user's own folders, no admin rights.
use std::path::{Path, PathBuf};
use std::process::Command;

use winreg::enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE};
use winreg::RegKey;

use crate::payload::Payload;
use crate::{Edition, Report, Variant};

/// Apps & features key and display name of the whole package (the one entry users and winget see).
pub const PRODUCT: &str = "TNC 426-430 Simulator";
const PUBLISHER: &str = "gigacook";
const UNINSTALL_ROOT: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall";
const SIM_FILE: &str = "simulator.html";
const SIM_SHORTCUT: &str = "TNC 426-430 Simulator (offline file).url";

pub struct Installed {
    pub variant: String,
    pub version: String,
    pub dir: PathBuf,
    pub editions: Vec<Edition>,
}

fn hkcu() -> RegKey {
    RegKey::predef(HKEY_CURRENT_USER)
}

fn key_path(name: &str) -> String {
    format!(r"{UNINSTALL_ROOT}\{name}")
}

fn unquote(s: &str) -> String {
    s.trim().trim_matches('"').to_string()
}

pub fn installed() -> Option<Installed> {
    let k = hkcu().open_subkey_with_flags(key_path(PRODUCT), KEY_READ).ok()?;
    let variant: String = k.get_value("Variant").ok()?;
    let editions_s: String = k.get_value("Editions").unwrap_or_default();
    let editions = Edition::ALL.iter().copied().filter(|e| editions_s.split(';').any(|s| s == e.sub_dir())).collect();
    Some(Installed {
        variant,
        version: k.get_value("DisplayVersion").unwrap_or_default(),
        dir: PathBuf::from(unquote(&k.get_value::<String, _>("InstallLocation").ok()?)),
        editions,
    })
}

/// Where an edition's own NSIS installer put it, read from its Apps & features key.
fn edition_dir(e: Edition) -> Option<PathBuf> {
    let k = hkcu().open_subkey_with_flags(key_path(e.product()), KEY_READ).ok()?;
    let loc: String = k.get_value("InstallLocation").ok()?;
    Some(PathBuf::from(unquote(&loc)))
}

fn default_root() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    base.join(PRODUCT)
}

fn start_menu() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(|a| PathBuf::from(a).join(r"Microsoft\Windows\Start Menu\Programs"))
}

fn run_wait(cmd: &mut Command, what: &str) -> Result<(), String> {
    let st = cmd.status().map_err(|e| format!("{what}: {e}"))?;
    if st.success() {
        Ok(())
    } else {
        Err(format!("{what} ended with code {}", st.code().unwrap_or(-1)))
    }
}

fn log(line: &str) {
    use std::io::Write;
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(std::env::temp_dir().join("tnc-setup.log")) {
        let _ = writeln!(f, "{line}");
    }
}

pub fn install(v: Variant, dir: Option<&Path>, report: Report) -> Result<(), String> {
    let p = Payload::open_self()?;
    let root = dir.map(Path::to_path_buf).unwrap_or_else(default_root);
    let before = installed();
    let wanted = v.editions();
    // editions this package put there before and the new choice leaves out
    let drop: Vec<Edition> = before.as_ref().map(|b| b.editions.iter().copied().filter(|e| !wanted.contains(e)).collect()).unwrap_or_default();
    let total = (wanted.len() + drop.len() + 2) as u32;
    let mut n = 0u32;
    let mut step = |s: &str, report: &mut dyn FnMut(&str, u32, u32)| {
        log(&format!("install {}: {s}", v.name()));
        report(s, n, total);
        n += 1;
    };

    let tmp = std::env::temp_dir().join(format!("tnc-setup-{}", std::process::id()));
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    let result = (|| {
        for e in &drop {
            step(&format!("remove:{}", e.sub_dir().to_lowercase()), report);
            uninstall_edition(*e)?;
        }
        for e in wanted {
            step(&format!("install:{}", e.sub_dir().to_lowercase()), report);
            let exe = tmp.join(e.payload_name());
            p.extract(e.payload_name(), &exe)?;
            let mut cmd = Command::new(&exe);
            cmd.arg("/S");
            if dir.is_some() {
                // NSIS: /D= must be last and unquoted, spaces allowed
                use std::os::windows::process::CommandExt;
                cmd.raw_arg(format!("/D={}", root.join(e.sub_dir()).display()));
            }
            run_wait(&mut cmd, e.product())?;
            hide_edition_entry(*e);
        }
        step("files", report);
        std::fs::create_dir_all(&root).map_err(|e| format!("{}: {e}", root.display()))?;
        let uninstaller = root.join("uninstall.exe");
        p.write_stub(&uninstaller)?;
        let shortcut = start_menu().map(|s| s.join(SIM_SHORTCUT));
        if v.simulator_file() && p.has(SIM_FILE) {
            let sim = root.join(SIM_FILE);
            p.extract(SIM_FILE, &sim)?;
            if let Some(sc) = &shortcut {
                let url = format!("file:///{}", sim.display().to_string().replace('\\', "/").replace(' ', "%20"));
                let _ = std::fs::write(sc, format!("[InternetShortcut]\r\nURL={url}\r\nIconIndex=0\r\n"));
            }
        } else {
            let _ = std::fs::remove_file(root.join(SIM_FILE));
            if let Some(sc) = &shortcut {
                let _ = std::fs::remove_file(sc);
            }
        }
        step("register", report);
        register(&p.version, v, wanted, &root, &uninstaller)?;
        report("done", total, total);
        Ok(())
    })();
    let _ = std::fs::remove_dir_all(&tmp);
    if let Err(e) = &result {
        log(&format!("install failed: {e}"));
    }
    result
}

/// The editions' own entries stay (their uninstallers need them) but are hidden from Apps & features and winget,
/// so the package shows as one entry.
fn hide_edition_entry(e: Edition) {
    if let Ok(k) = hkcu().open_subkey_with_flags(key_path(e.product()), KEY_READ | KEY_WRITE) {
        let _ = k.set_value("SystemComponent", &1u32);
    }
}

fn dir_size_kb(dirs: &[PathBuf]) -> u32 {
    fn walk(p: &Path) -> u64 {
        std::fs::read_dir(p)
            .map(|rd| {
                rd.flatten()
                    .map(|e| match e.metadata() {
                        Ok(m) if m.is_dir() => walk(&e.path()),
                        Ok(m) => m.len(),
                        Err(_) => 0,
                    })
                    .sum()
            })
            .unwrap_or(0)
    }
    (dirs.iter().map(|d| walk(d)).sum::<u64>() / 1024) as u32
}

fn register(version: &str, v: Variant, editions: &[Edition], root: &Path, uninstaller: &Path) -> Result<(), String> {
    let (k, _) = hkcu().create_subkey(key_path(PRODUCT)).map_err(|e| format!("registry: {e}"))?;
    let un = format!("\"{}\" /UNINSTALL", uninstaller.display());
    let mut dirs = vec![root.to_path_buf()];
    dirs.extend(editions.iter().filter_map(|e| edition_dir(*e)));
    let icon = editions.first().and_then(|e| edition_dir(*e)).map(|d| format!("\"{}\"", d.join(e_exe()).display())).unwrap_or_default();
    let names: Vec<&str> = editions.iter().map(|e| e.sub_dir()).collect();
    let set = |n: &str, val: &str| k.set_value(n, &val.to_string()).map_err(|e| format!("registry {n}: {e}"));
    set("DisplayName", PRODUCT)?;
    set("DisplayVersion", version)?;
    set("Publisher", PUBLISHER)?;
    set("URLInfoAbout", "https://github.com/gigacook/tnc-sim")?;
    set("InstallLocation", &format!("\"{}\"", root.display()))?;
    set("UninstallString", &un)?;
    set("QuietUninstallString", &format!("{un} /S"))?;
    set("Variant", v.name())?;
    set("Editions", &names.join(";"))?;
    if !icon.is_empty() {
        set("DisplayIcon", &icon)?;
    }
    for (n, val) in [("NoModify", 1u32), ("NoRepair", 1u32), ("EstimatedSize", dir_size_kb(&dirs))] {
        k.set_value(n, &val).map_err(|e| format!("registry {n}: {e}"))?;
    }
    Ok(())
}

fn e_exe() -> &'static str {
    Edition::Business.exe()
}

fn uninstall_edition(e: Edition) -> Result<(), String> {
    let Some(dir) = edition_dir(e) else { return Ok(()) };
    let un = dir.join("uninstall.exe");
    if un.exists() {
        // _?= keeps NSIS from copying itself to TEMP and returning at once: we wait for the real work.
        // Without /DELETEAPPDATA-style options the edition's program library (app data) is kept.
        use std::os::windows::process::CommandExt;
        let mut cmd = Command::new(&un);
        cmd.arg("/S").raw_arg(format!("_?={}", dir.display()));
        run_wait(&mut cmd, &format!("uninstall {}", e.product()))?;
    }
    // with _?= the uninstaller cannot remove itself or its folder
    let _ = std::fs::remove_file(&un);
    let _ = std::fs::remove_dir(&dir);
    let _ = hkcu().delete_subkey_all(key_path(e.product()));
    Ok(())
}

pub fn uninstall(report: Report) -> Result<(), String> {
    let Some(inst) = installed() else {
        return Err(format!("{PRODUCT} is not installed for this user"));
    };
    let total = inst.editions.len() as u32 + 1;
    for (i, e) in inst.editions.iter().enumerate() {
        log(&format!("uninstall: {}", e.product()));
        report(&format!("remove:{}", e.sub_dir().to_lowercase()), i as u32, total);
        uninstall_edition(*e)?;
    }
    report("files", total - 1, total);
    let _ = std::fs::remove_file(inst.dir.join(SIM_FILE));
    if let Some(sc) = start_menu() {
        let _ = std::fs::remove_file(sc.join(SIM_SHORTCUT));
    }
    let _ = hkcu().delete_subkey_all(key_path(PRODUCT));
    // this exe is running from inst.dir: a detached cmd removes the folder once we have exited
    let me = std::env::current_exe().ok();
    if me.as_ref().is_some_and(|m| m.starts_with(&inst.dir)) {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        let _ = Command::new("cmd")
            .raw_arg(format!("/d /c ping -n 3 127.0.0.1 >nul & rmdir /s /q \"{}\"", inst.dir.display()))
            .creation_flags(CREATE_NO_WINDOW | DETACHED_PROCESS)
            .spawn();
    } else {
        let _ = std::fs::remove_dir_all(&inst.dir);
    }
    report("done", total, total);
    log("uninstall done");
    Ok(())
}

pub fn launch(what: &str) -> Result<(), String> {
    let target = match what {
        "business" => edition_dir(Edition::Business).map(|d| d.join(Edition::Business.exe())),
        "play" => edition_dir(Edition::Play).map(|d| d.join(Edition::Play.exe())),
        "file" => installed().map(|i| i.dir.join(SIM_FILE)),
        _ => None,
    }
    .ok_or("not installed")?;
    if what == "file" {
        // the default browser opens the file
        Command::new("explorer").arg(&target).spawn().map_err(|e| e.to_string())?;
    } else {
        Command::new(&target).spawn().map_err(|e| e.to_string())?;
    }
    Ok(())
}
