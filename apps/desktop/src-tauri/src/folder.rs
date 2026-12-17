//! Saving an exported issue as a folder. The WebView sends a folder name and
//! relative file paths, never an absolute path: the user picks the parent in a
//! dialog, and every name is re-checked here so a script in the WebView cannot
//! write outside `<parent>/<folder name>/`.

use std::path::{Path, PathBuf};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::Deserialize;

use crate::fsutil::write_atomic;

/// Longest name of one path segment.
const MAX_SEGMENT: usize = 255;
/// Most files one save may carry.
const MAX_FILES: usize = 1000;

#[derive(Deserialize)]
pub struct FolderFile {
    pub path: String,
    pub base64: String,
}

/// A file ready to write: its path below the folder, and its bytes.
pub struct PlannedFile {
    relative: PathBuf,
    bytes: Vec<u8>,
}

/// One name: not empty, not `.` or `..`, no separators, `:` (a Windows drive or
/// stream) or control characters, and no trailing `.` or space.
fn valid_segment(name: &str) -> bool {
    !name.is_empty()
        && name != "."
        && name != ".."
        && name.len() <= MAX_SEGMENT
        && !name.ends_with(['.', ' '])
        && !name.chars().any(|c| matches!(c, '/' | '\\' | ':') || c.is_control())
}

/// Checks the folder name and every path (at most two `/`-separated valid
/// segments, so no absolute path, no `..`, no empty segment) and decodes the
/// content, before anything is written.
pub fn plan(folder_name: &str, files: &[FolderFile]) -> Result<Vec<PlannedFile>, String> {
    if !valid_segment(folder_name) {
        return Err(format!("Invalid folder name: {folder_name}"));
    }
    if files.len() > MAX_FILES {
        return Err(format!("At most {MAX_FILES} files can be saved at once"));
    }
    files
        .iter()
        .map(|file| {
            let segments: Vec<&str> = file.path.split('/').collect();
            if segments.len() > 2 || !segments.iter().all(|s| valid_segment(s)) {
                return Err(format!("Invalid file path: {}", file.path));
            }
            let bytes = BASE64
                .decode(&file.base64)
                .map_err(|e| format!("Invalid base64 in {}: {e}", file.path))?;
            Ok(PlannedFile { relative: segments.iter().collect(), bytes })
        })
        .collect()
}

/// Writes the planned files below `<parent>/<folder_name>/`, each atomically.
/// Files that already exist there are overwritten; other files stay.
pub fn write_folder(parent: &Path, folder_name: &str, files: &[PlannedFile]) -> Result<(), String> {
    let root = parent.join(folder_name);
    std::fs::create_dir_all(&root).map_err(|e| format!("Cannot create {}: {e}", root.display()))?;
    for file in files {
        write_atomic(&root.join(&file.relative), &file.bytes)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(path: &str, content: &str) -> FolderFile {
        FolderFile { path: path.to_string(), base64: BASE64.encode(content) }
    }

    #[test]
    fn writes_the_folder_with_nested_files() {
        let dir = tempfile::tempdir().unwrap();
        let planned = plan("issue-7", &[file("issue-7.md", "# hi"), file("attachments/ab-a.pdf", "pdf")]).unwrap();
        write_folder(dir.path(), "issue-7", &planned).unwrap();
        assert_eq!(std::fs::read_to_string(dir.path().join("issue-7/issue-7.md")).unwrap(), "# hi");
        assert_eq!(std::fs::read_to_string(dir.path().join("issue-7/attachments/ab-a.pdf")).unwrap(), "pdf");
    }

    #[test]
    fn creates_the_folder_without_files() {
        let dir = tempfile::tempdir().unwrap();
        write_folder(dir.path(), "empty", &plan("empty", &[]).unwrap()).unwrap();
        assert!(dir.path().join("empty").is_dir());
    }

    #[test]
    fn rejects_names_that_could_leave_the_folder() {
        for bad in ["", ".", "..", "a/b", "a\\b", "C:", "a\0b", "a.", "a ", &"x".repeat(256), &"é".repeat(128)] {
            assert!(plan(bad, &[]).is_err(), "folder {bad:?}");
        }
        for bad in [
            "/etc/passwd", "../x", "a/../b", "a//b", "a/", "/a", "a/b/c", "a\\b", "C:/x", "C:x", ".", "..", "", "a.", "x/b ",
        ] {
            assert!(plan("ok", &[file(bad, "x")]).is_err(), "path {bad:?}");
        }
    }

    #[test]
    fn rejects_bad_base64_and_too_many_files() {
        let bad = FolderFile { path: "a".to_string(), base64: "!!".to_string() };
        assert!(plan("ok", &[bad]).is_err());
        let many: Vec<FolderFile> = (0..=MAX_FILES).map(|i| file(&format!("f{i}"), "")).collect();
        assert!(plan("ok", &many).is_err());
    }
}
