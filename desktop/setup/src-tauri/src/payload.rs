//! The payload appended to the setup exe by `desktop/setup/build-setup.mjs`:
//!
//!   [the exe as compiled][file 1][file 2]...[index JSON][index_len: u64 LE][stub_len: u64 LE][MAGIC: 8 bytes]
//!
//! `stub_len` is the size of the compiled exe, so the first `stub_len` bytes are a working copy of setup without
//! the payload (that copy becomes the uninstaller). Windows ignores bytes after the PE image ("overlay"), as it
//! does for NSIS installers. Offsets in the index count from the start of the file.
use std::fs::File;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};

pub const MAGIC: &[u8; 8] = b"TNCSETUP";

#[derive(serde::Deserialize, serde::Serialize, Clone, Debug)]
pub struct Entry {
    pub name: String,
    pub offset: u64,
    pub len: u64,
}

#[derive(serde::Deserialize, serde::Serialize, Clone, Debug)]
pub struct Index {
    pub version: String,
    pub entries: Vec<Entry>,
}

pub struct Payload {
    pub path: PathBuf,
    pub version: String,
    pub stub_len: u64,
    entries: Vec<Entry>,
}

impl Payload {
    pub fn open_self() -> Result<Self, String> {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        Self::open(&exe)
    }

    pub fn open(path: &Path) -> Result<Self, String> {
        let mut f = File::open(path).map_err(|e| format!("{}: {e}", path.display()))?;
        let size = f.metadata().map_err(|e| e.to_string())?.len();
        if size < 24 {
            return Err("no payload".into());
        }
        f.seek(SeekFrom::Start(size - 24)).map_err(|e| e.to_string())?;
        let mut tail = [0u8; 24];
        f.read_exact(&mut tail).map_err(|e| e.to_string())?;
        if &tail[16..24] != MAGIC {
            return Err("no payload in this exe (it is the uninstaller, or a bare build)".into());
        }
        let index_len = u64::from_le_bytes(tail[0..8].try_into().unwrap());
        let stub_len = u64::from_le_bytes(tail[8..16].try_into().unwrap());
        if index_len > size - 24 || stub_len > size {
            return Err("payload index damaged".into());
        }
        f.seek(SeekFrom::Start(size - 24 - index_len)).map_err(|e| e.to_string())?;
        let mut buf = vec![0u8; index_len as usize];
        f.read_exact(&mut buf).map_err(|e| e.to_string())?;
        let idx: Index = serde_json::from_slice(&buf).map_err(|e| format!("payload index: {e}"))?;
        for e in &idx.entries {
            if e.offset < stub_len || e.offset + e.len > size - 24 - index_len {
                return Err(format!("payload entry {} out of range", e.name));
            }
        }
        Ok(Self { path: path.to_path_buf(), version: idx.version, stub_len, entries: idx.entries })
    }

    pub fn has(&self, name: &str) -> bool {
        self.entries.iter().any(|e| e.name == name)
    }

    /// Copy bytes [from, from+len) of the setup exe to `to`.
    fn copy_range(&self, from: u64, len: u64, to: &Path) -> Result<(), String> {
        let mut f = File::open(&self.path).map_err(|e| e.to_string())?;
        f.seek(SeekFrom::Start(from)).map_err(|e| e.to_string())?;
        if let Some(d) = to.parent() {
            std::fs::create_dir_all(d).map_err(|e| format!("{}: {e}", d.display()))?;
        }
        let mut out = File::create(to).map_err(|e| format!("{}: {e}", to.display()))?;
        let n = std::io::copy(&mut f.take(len), &mut out).map_err(|e| e.to_string())?;
        out.flush().map_err(|e| e.to_string())?;
        if n != len {
            return Err(format!("{}: short copy", to.display()));
        }
        Ok(())
    }

    pub fn extract(&self, name: &str, to: &Path) -> Result<(), String> {
        let e = self.entries.iter().find(|e| e.name == name).ok_or_else(|| format!("{name} is not in this setup"))?;
        self.copy_range(e.offset, e.len, to)
    }

    /// The exe without its payload: setup's own code, used as the uninstaller.
    pub fn write_stub(&self, to: &Path) -> Result<(), String> {
        self.copy_range(0, self.stub_len, to)
    }
}

/// Used by tests and mirrored by build-setup.mjs: append `files` to `stub`.
#[cfg(test)]
pub fn append(stub: &[u8], version: &str, files: &[(&str, &[u8])]) -> Vec<u8> {
    let mut out = stub.to_vec();
    let mut entries = Vec::new();
    for (name, data) in files {
        entries.push(Entry { name: name.to_string(), offset: out.len() as u64, len: data.len() as u64 });
        out.extend_from_slice(data);
    }
    let idx = serde_json::to_vec(&Index { version: version.into(), entries }).unwrap();
    out.extend_from_slice(&idx);
    out.extend_from_slice(&(idx.len() as u64).to_le_bytes());
    out.extend_from_slice(&(stub.len() as u64).to_le_bytes());
    out.extend_from_slice(MAGIC);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip() {
        let dir = std::env::temp_dir().join(format!("tnc-setup-payload-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("setup.exe");
        std::fs::write(&exe, append(b"MZstub", "1.2.3", &[("a.exe", b"AAAA"), ("sim.html", b"<html>")])).unwrap();
        let p = Payload::open(&exe).unwrap();
        assert_eq!(p.version, "1.2.3");
        assert!(p.has("a.exe") && !p.has("b.exe"));
        p.extract("sim.html", &dir.join("out").join("s.html")).unwrap();
        assert_eq!(std::fs::read(dir.join("out").join("s.html")).unwrap(), b"<html>");
        p.write_stub(&dir.join("u.exe")).unwrap();
        assert_eq!(std::fs::read(dir.join("u.exe")).unwrap(), b"MZstub");
        assert!(Payload::open(&dir.join("u.exe")).is_err(), "the stub has no payload");
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
