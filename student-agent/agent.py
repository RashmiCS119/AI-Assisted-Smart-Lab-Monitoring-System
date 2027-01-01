#!/usr/bin/env python3
"""
LabMonitor Student Agent
------------------------
Lightweight Windows client service for student laboratory workstations.
Periodically communicates workstation health, connection heartbeats, and
Python runtime exceptions over the local network (LAN) to the instructor's
Spring Boot server.

Usage:
  python agent.py [--server SERVER_URL] [--pc-id PC_ID] [--interval SECONDS]
"""

import argparse
import configparser
import hashlib
import http.server
import json
import logging
import os
import platform
import site
import socket
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import List, Optional, Set

# Directories skipped during recursive lookup, listing, and file watching
IGNORED_DIRS = {
    "node_modules", ".git", "target", "dist", "dist-ssr", ".output",
    "__pycache__", ".venv", "venv", "env", ".tanstack", ".wrangler",
    ".idea", ".vscode", ".mvn", ".pytest_cache", ".mypy_cache", "build",
}

# Broad set of supported source/text extensions (not restricted to specific filenames)
SUPPORTED_EXTENSIONS = {
    ".py", ".pyw", ".java", ".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx",
    ".c", ".cpp", ".cc", ".cxx", ".h", ".hpp", ".cs", ".go", ".rs", ".rb",
    ".php", ".kt", ".kts", ".scala", ".swift", ".sql", ".html", ".htm",
    ".css", ".scss", ".sass", ".less", ".json", ".xml", ".yaml", ".yml",
    ".toml", ".ini", ".cfg", ".sh", ".bat", ".cmd", ".ps1", ".md", ".txt",
}

# Sensitive filenames/suffixes that must never be served or overwritten remotely
BLOCKED_SECRET_NAMES = {
    ".env", "id_rsa", "id_ed25519", "id_ecdsa", "id_dsa", "credentials.json",
}
BLOCKED_SECRET_SUFFIXES = (".pem", ".key", ".p12", ".pfx", ".keystore")
BLOCKED_SYSTEM_PREFIXES_WIN = (
    os.path.normcase(r"c:\windows"),
    os.path.normcase(r"c:\program files"),
    os.path.normcase(r"c:\program files (x86)"),
)


def is_blocked_path(abs_path: str) -> bool:
    if not abs_path:
        return True
    name = os.path.basename(abs_path).lower()
    if name in BLOCKED_SECRET_NAMES or (name.startswith(".env.") and name != ".env.example"):
        return True
    if name.endswith(BLOCKED_SECRET_SUFFIXES):
        return True
    norm = os.path.normcase(os.path.abspath(abs_path))
    if os.name == "nt":
        for prefix in BLOCKED_SYSTEM_PREFIXES_WIN:
            if norm == prefix or norm.startswith(prefix + os.sep):
                return True
    else:
        for prefix in ("/etc/", "/proc/", "/sys/", "/dev/"):
            if norm.startswith(prefix):
                return True
    return False


def is_within_dir(parent_dir: str, candidate_path: str) -> bool:
    try:
        p_norm = os.path.normcase(os.path.abspath(parent_dir))
        c_norm = os.path.normcase(os.path.abspath(candidate_path))
        return os.path.commonpath([p_norm, c_norm]) == p_norm
    except Exception:
        return False


def is_absolute_any_os(raw_path: str) -> bool:
    if not raw_path:
        return False
    p = raw_path.strip()
    if os.path.isabs(p) or p.startswith("/") or p.startswith("\\\\"):
        return True
    # Windows drive letter like C:/... or C:\...
    return len(p) >= 3 and p[0].isalpha() and p[1] == ":" and p[2] in ("/", "\\")


def compute_sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def detect_line_ending(raw_bytes: bytes) -> str:
    crlf_count = raw_bytes.count(b"\r\n")
    lf_count = raw_bytes.count(b"\n") - crlf_count
    return "\r\n" if crlf_count > lf_count else "\n"


def read_file_fresh(full_path: str) -> tuple[str, str, int, int]:
    """Reads file directly from disk with no caching. Returns (content_lf, line_ending, mtime_ms, size_bytes)."""
    with open(full_path, "rb") as f:
        raw = f.read()
    line_ending = detect_line_ending(raw)
    text = raw.decode("utf-8", errors="replace")
    # Normalize CRLF/CR to LF for consistent editor rendering
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    stat = os.stat(full_path)
    return normalized, line_ending, int(stat.st_mtime * 1000), len(raw)


def atomic_write_text(full_path: str, content: str) -> tuple[int, int, str]:
    """
    Writes content to full_path atomically, preserving the existing file's line
    ending style (CRLF vs LF). Retries briefly on Windows/OneDrive transient locks.
    Returns (bytes_written, mtime_ms, sha256_of_normalized_content).
    """
    line_ending = "\n"
    if os.path.exists(full_path):
        try:
            with open(full_path, "rb") as f:
                existing_raw = f.read()
            line_ending = detect_line_ending(existing_raw)
        except Exception:
            line_ending = "\r\n" if os.name == "nt" else "\n"
    elif os.name == "nt":
        line_ending = "\r\n"

    normalized_target = content.replace("\r\n", "\n").replace("\r", "\n")
    disk_text = normalized_target.replace("\n", line_ending)
    disk_bytes = disk_text.encode("utf-8")

    parent_dir = os.path.dirname(os.path.abspath(full_path))
    os.makedirs(parent_dir, exist_ok=True)

    last_err = None
    tmp_path = None
    for attempt in range(4):
        try:
            fd, tmp_path = tempfile.mkstemp(prefix=".lm_sync_", suffix=".tmp", dir=parent_dir)
            with os.fdopen(fd, "wb") as tmp_file:
                tmp_file.write(disk_bytes)
                tmp_file.flush()
                os.fsync(tmp_file.fileno())
            os.replace(tmp_path, full_path)
            tmp_path = None
            last_err = None
            break
        except PermissionError as pe:
            last_err = pe
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except Exception:
                    pass
                tmp_path = None
            time.sleep(0.06 * (attempt + 1))
        except Exception as e:
            last_err = e
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except Exception:
                    pass
                tmp_path = None
            break

    if last_err is not None:
        # Fallback for OneDrive / editor exclusive handles where atomic rename fails
        with open(full_path, "wb") as f:
            f.write(disk_bytes)
            f.flush()
            os.fsync(f.fileno())

    # Post-write disk verification read-back
    verified_norm, _, mtime_ms, _ = read_file_fresh(full_path)
    if verified_norm != normalized_target:
        raise IOError(f"Disk write verification mismatch on {full_path}")

    return len(disk_bytes), mtime_ms, compute_sha256(normalized_target)

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler("student_agent.log", encoding="utf-8")
    ]
)
logger = logging.getLogger("LabMonitorAgent")


def resolve_and_validate_path(
    workspace_root: str,
    target_path: str,
    known_files: Optional[Set[str]] = None,
) -> tuple[bool, str]:
    """
    Dynamically and securely resolves target_path without falling back to the
    wrong copy of a file when an explicit path is provided.

    Resolution priority:
      1. Absolute path -> allowed if inside workspace_root OR registered in known_files
         (i.e. a real student file reported during execution). Never falls back to a
         different file with the same basename.
      2. Relative path with directory segments -> resolved directly against workspace_root.
      3. Bare filename (legacy compatibility) -> checks exact path in workspace_root,
         then matching known_files (newest mtime first), then recursive scan of
         workspace_root skipping IGNORED_DIRS.
    """
    if not target_path or not target_path.strip():
        return False, ""

    ws_abs = os.path.abspath(workspace_root)
    known_norm_map = {}
    if known_files:
        for kf in known_files:
            try:
                kf_abs = os.path.abspath(kf)
                known_norm_map[os.path.normcase(kf_abs)] = kf_abs
            except Exception:
                continue

    raw_clean = target_path.strip().replace("/", os.sep).replace("\\", os.sep)

    # Case 1: Explicit absolute path
    if is_absolute_any_os(raw_clean):
        candidate = os.path.abspath(raw_clean)
        if is_blocked_path(candidate):
            return False, candidate
        if is_within_dir(ws_abs, candidate):
            return True, candidate
        cand_norm = os.path.normcase(candidate)
        if cand_norm in known_norm_map:
            return True, known_norm_map[cand_norm]
        return False, candidate

    # Case 2: Relative path (check direct path inside workspace_root first)
    direct = os.path.abspath(os.path.join(ws_abs, raw_clean))
    if not is_within_dir(ws_abs, direct):
        return False, direct
    if is_blocked_path(direct):
        return False, direct

    if os.path.exists(direct) and os.path.isfile(direct):
        return True, direct

    has_dir_sep = os.sep in raw_clean
    if has_dir_sep:
        # Relative path with explicit folders: do NOT guess a different copy elsewhere
        return True, direct

    # Case 3: Bare filename fallback (only when no directory was specified)
    filename_lower = os.path.basename(raw_clean).lower()
    matching_known = []
    for kf_abs in known_norm_map.values():
        if os.path.basename(kf_abs).lower() == filename_lower and os.path.isfile(kf_abs):
            if not is_blocked_path(kf_abs):
                try:
                    matching_known.append((os.stat(kf_abs).st_mtime, kf_abs))
                except Exception:
                    matching_known.append((0.0, kf_abs))
    if matching_known:
        matching_known.sort(key=lambda item: item[0], reverse=True)
        return True, matching_known[0][1]

    # Walk workspace_root skipping IGNORED_DIRS (fast, no node_modules stall)
    matches = []
    for root, dirs, files in os.walk(ws_abs):
        dirs[:] = [d for d in dirs if d not in IGNORED_DIRS and not d.startswith(".")]
        for f in files:
            if f.lower() == filename_lower:
                full_p = os.path.abspath(os.path.join(root, f))
                if is_within_dir(ws_abs, full_p) and not is_blocked_path(full_p):
                    try:
                        matches.append((os.stat(full_p).st_mtime, full_p))
                    except Exception:
                        matches.append((0.0, full_p))
    if matches:
        matches.sort(key=lambda item: item[0], reverse=True)
        return True, matches[0][1]

    return True, direct


def is_safe_path(
    base_dir: str,
    target_path: str,
    known_files: Optional[Set[str]] = None,
) -> tuple[bool, str]:
    return resolve_and_validate_path(base_dir, target_path, known_files)


def normalize_workspace_relative_path(workspace_root: str, target_path: str) -> str:
    """
    Preserves the unambiguous path for reported errors:
      - Inside workspace_root -> workspace-relative POSIX path (e.g. 'lab1/main.py')
      - Outside workspace_root -> full absolute path (NEVER collapsed to basename!)
    """
    if not target_path or not target_path.strip():
        return "script.py"
    raw = target_path.strip()
    if raw.startswith("<") and raw.endswith(">"):
        return raw
    try:
        ws_abs = os.path.abspath(workspace_root)
        cand_abs = os.path.abspath(raw) if is_absolute_any_os(raw) else os.path.abspath(os.path.join(ws_abs, raw))
        if is_within_dir(ws_abs, cand_abs):
            rel = os.path.relpath(cand_abs, ws_abs).replace("\\", "/")
            if not rel.startswith(".."):
                return rel
        # Outside workspace_root: keep full absolute path so teacher reads/edits the exact file
        return cand_abs.replace("\\", "/")
    except Exception:
        return raw.replace("\\", "/")


def capture_desktop_jpeg() -> bytes:
    try:
        import ctypes
        import struct
        import io
        from PIL import Image

        user32 = ctypes.windll.user32
        gdi32 = ctypes.windll.gdi32

        width = user32.GetSystemMetrics(0)
        height = user32.GetSystemMetrics(1)

        hdc_screen = user32.GetDC(0)
        hdc_mem = gdi32.CreateCompatibleDC(hdc_screen)
        hbmp = gdi32.CreateCompatibleBitmap(hdc_screen, width, height)
        gdi32.SelectObject(hdc_mem, hbmp)

        gdi32.BitBlt(hdc_mem, 0, 0, width, height, hdc_screen, 0, 0, 0x00CC0020)

        header = struct.pack('IiiHHIIiiII', 40, width, -height, 1, 32, 0, 0, 0, 0, 0, 0)
        buf = ctypes.create_string_buffer(width * height * 4)
        gdi32.GetDIBits(hdc_screen, hbmp, 0, height, buf, header, 0)

        user32.ReleaseDC(0, hdc_screen)
        gdi32.DeleteDC(hdc_mem)
        gdi32.DeleteObject(hbmp)

        img = Image.frombytes('RGBA', (width, height), buf.raw, 'raw', 'BGRA')
        rgb_img = img.convert('RGB')

        buf_io = io.BytesIO()
        rgb_img.save(buf_io, format='JPEG', quality=75)
        return buf_io.getvalue()
    except Exception as e:
        logger.error(f"Error capturing desktop screen JPEG: {e}")
        return b""


def perform_remote_input(cmd_type: str, payload: str) -> tuple[bool, str]:
    try:
        import ctypes
        user32 = ctypes.windll.user32
        cmd = (cmd_type or "").lower()
        if cmd == "click":
            user32.mouse_event(0x0002, 0, 0, 0, 0)
            user32.mouse_event(0x0004, 0, 0, 0, 0)
            return True, "Executed remote mouse click"
        elif cmd == "type":
            text = payload if payload is not None else ""
            for char in text:
                code = ord(char)
                user32.keybd_event(0, code, 0x0004, 0)
                user32.keybd_event(0, code, 0x0004 | 0x0002, 0)
            return True, f"Typed {len(text)} characters remotely"
        elif cmd == "key":
            key_map = {
                "enter": 0x0D,
                "tab": 0x09,
                "escape": 0x1B,
                "esc": 0x1B,
                "backspace": 0x08,
                "space": 0x20
            }
            vk = key_map.get((payload or "").lower(), 0x0D)
            user32.keybd_event(vk, 0, 0, 0)
            user32.keybd_event(vk, 0, 0x0002, 0)
            return True, f"Pressed key '{payload}'"
        elif cmd == "hotkey":
            p = (payload or "").lower()
            if "ctrl" in p or "control" in p:
                user32.keybd_event(0x11, 0, 0, 0)
                if "s" in p:
                    user32.keybd_event(0x53, 0, 0, 0)
                    user32.keybd_event(0x53, 0, 0x0002, 0)
                elif "c" in p:
                    user32.keybd_event(0x43, 0, 0, 0)
                    user32.keybd_event(0x43, 0, 0x0002, 0)
                elif "v" in p:
                    user32.keybd_event(0x56, 0, 0, 0)
                    user32.keybd_event(0x56, 0, 0x0002, 0)
                user32.keybd_event(0x11, 0, 0x0002, 0)
                return True, f"Executed hotkey '{payload}'"
            return True, f"Executed hotkey '{payload}'"
        return False, f"Unsupported command type '{cmd_type}'"
    except Exception as e:
        logger.error(f"Remote input execution error: {e}")
        return False, str(e)



def _get_agent_port(agent) -> int:
    return getattr(agent, "agent_port", 9988) if agent else 9988


def classify_connection_error(exc: Exception, url: str) -> str:
    """Returns a human-readable network failure category without confusing TCP and HTTP errors."""
    if isinstance(exc, urllib.error.HTTPError):
        return f"HTTP Error {exc.code}: {exc.reason} (backend reached at {url}, request rejected)"

    reason = exc.reason if isinstance(exc, urllib.error.URLError) else exc
    errno = getattr(reason, "errno", None)
    winerror = getattr(reason, "winerror", None)
    msg = str(reason)

    if isinstance(reason, socket.gaierror) or errno in (socket.EAI_AGAIN, getattr(socket, "EAI_NONAME", -2)):
        return f"DNS resolution failure for {url}: {msg}. Check the hostname/IP spelling in config.ini."
    if isinstance(reason, ConnectionRefusedError) or winerror == 10061 or "10061" in msg or "refused" in msg.lower():
        return (
            f"Connection refused by {url}. "
            "Verify the Teacher Spring Boot backend is running and listening on the configured port."
        )
    if isinstance(reason, (socket.timeout, TimeoutError)) or winerror == 10060 or "timed out" in msg.lower():
        return (
            f"Connection timed out reaching {url}. "
            "Check that the Teacher IP is correct, Windows Firewall allows inbound TCP on the backend port, "
            "and Wi-Fi client isolation / VLAN segmentation is not blocking traffic."
        )
    if winerror in (10051, 10065) or "unreachable" in msg.lower():
        return (
            f"Network/host unreachable at {url} ({msg}). "
            "Ensure both laptops are connected to the same Wi-Fi/LAN subnet with no VLAN isolation."
        )
    if isinstance(reason, ConnectionResetError) or winerror == 10054 or "reset" in msg.lower():
        return f"Temporary connection reset by {url}: {msg}. Will retry automatically."
    return f"Network error connecting to {url}: {msg}"


def validate_config(
    mode: str,
    server_url: str,
    workstation_id: str,
    workspace_root: str,
    interval: int,
    agent_port: int,
    timeout_sec: int,
) -> tuple[bool, list[str], str, str]:
    """
    Validates student agent configuration before startup.
    Returns (ok, errors, normalized_mode, normalized_url).
    """
    errors: list[str] = []
    norm_mode = (mode or "").strip().lower()
    if norm_mode not in ("local", "lan"):
        errors.append(
            f"Invalid network mode '{mode}'. Expected 'local' or 'lan' under [SERVER] in config.ini."
        )

    raw_url = (server_url or "").strip().rstrip("/")
    parsed = urllib.parse.urlparse(raw_url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        errors.append(
            f"Invalid backend URL '{server_url}'. Expected format like http://127.0.0.1:8080 or http://<TEACHER_LAN_IP>:8080."
        )
    else:
        host_lower = parsed.hostname.lower()
        if "teacher_laptop_ip" in host_lower or "teacher_ip" in host_lower or "<" in host_lower or ">" in host_lower:
            errors.append(
                f"Placeholder backend URL detected ('{server_url}'). Replace it with the teacher laptop's actual LAN IPv4 address."
            )
        try:
            port = parsed.port
            if port is not None and not (1 <= port <= 65535):
                errors.append(f"Invalid backend port {port} in '{server_url}'. Must be between 1 and 65535.")
        except ValueError:
            errors.append(f"Invalid port specified in backend URL '{server_url}'.")

        # Never silently replace LAN mode with localhost, and catch the common mistake early
        if norm_mode == "lan" and host_lower in ("127.0.0.1", "localhost", "::1", "0.0.0.0"):
            errors.append(
                f"Invalid LAN URL '{server_url}': localhost/127.0.0.1 cannot reach a separate teacher laptop. "
                "Set base_url to the teacher laptop's actual LAN IPv4 address, or switch mode = local."
            )

    if not workstation_id or not workstation_id.strip():
        errors.append("WORKSTATION_ID / workstation_id cannot be empty.")

    if not workspace_root or not workspace_root.strip():
        errors.append("WORKSPACE_ROOT / workspace_root cannot be empty.")
    elif not os.path.isdir(os.path.abspath(workspace_root)):
        errors.append(
            f"Configured workspace directory does not exist: '{os.path.abspath(workspace_root)}'. "
            "Update workspace_root in config.ini to an existing folder on this laptop."
        )

    if interval < 1:
        errors.append(f"Heartbeat interval must be >= 1 second (got {interval}).")

    if not (1 <= agent_port <= 65535):
        errors.append(f"Agent port must be between 1 and 65535 (got {agent_port}).")

    if timeout_sec < 1:
        errors.append(f"Request timeout must be >= 1 second (got {timeout_sec}).")

    return (len(errors) == 0), errors, norm_mode, raw_url


class LocalErrorHandler(http.server.BaseHTTPRequestHandler):
    agent_ref = None

    def _send_json(self, status_code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed_url = urllib.parse.urlparse(self.path)
        params = urllib.parse.parse_qs(parsed_url.query)
        path_only = parsed_url.path

        if path_only.startswith("/api/screen") or path_only.startswith("/screen"):
            try:
                jpeg_bytes = capture_desktop_jpeg()
                if jpeg_bytes:
                    self.send_response(200)
                    self.send_header('Content-Type', 'image/jpeg')
                    self.send_header('Content-Length', str(len(jpeg_bytes)))
                    self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
                    self.end_headers()
                    self.wfile.write(jpeg_bytes)
                else:
                    self._send_json(500, {"success": False, "message": "Screen capture returned 0 bytes"})
            except Exception as e:
                self._send_json(500, {"success": False, "message": str(e)})
            return

        if path_only.startswith("/api/agent/info"):
            try:
                agent = LocalErrorHandler.agent_ref
                info = {
                    "success": True,
                    "pcId": agent.workstation_id if agent else "PC-01",
                    "hostname": agent.hostname if agent else socket.gethostname(),
                    "ipAddress": agent.get_local_ip() if agent else "127.0.0.1",
                    "agentPort": _get_agent_port(agent),
                    "networkMode": getattr(agent, "network_mode", "local") if agent else "local",
                    "teacherServerUrl": getattr(agent, "server_url", "") if agent else "",
                    "workspaceRoot": agent.workspace_root if agent else ".",
                    "knownFilesCount": len(agent.get_known_files()) if agent else 0,
                }
                self._send_json(200, info)
            except Exception as e:
                self._send_json(500, {"success": False, "message": str(e)})
            return

        if path_only == "/api/files/list" or path_only == "/files/list":
            try:
                agent = LocalErrorHandler.agent_ref
                files = agent.list_available_files() if agent else []
                self._send_json(200, {
                    "success": True,
                    "workspaceRoot": agent.workspace_root if agent else ".",
                    "files": files,
                })
            except Exception as e:
                self._send_json(500, {"success": False, "message": str(e)})
            return

        if path_only.startswith("/api/file/resolve"):
            try:
                requested_path = params.get("path", [""])[0]
                agent = LocalErrorHandler.agent_ref
                workspace_root = getattr(agent, "workspace_root", ".")
                known_files = agent.get_known_files() if agent else set()
                safe, full_path = is_safe_path(workspace_root, requested_path, known_files)
                self._send_json(200, {
                    "success": True,
                    "requestedPath": requested_path,
                    "workspaceRoot": workspace_root,
                    "resolvedPath": full_path,
                    "isSafe": safe,
                    "exists": os.path.exists(full_path) if full_path else False
                })
            except Exception as e:
                self._send_json(500, {"success": False, "message": str(e)})
            return

        if path_only.startswith("/api/file/read") or path_only.startswith("/file/read"):
            requested_path = params.get("path", [""])[0]
            try:
                if not requested_path:
                    self._send_json(400, {"success": False, "message": "Missing path parameter"})
                    return

                agent = LocalErrorHandler.agent_ref
                workspace_root = getattr(agent, "workspace_root", ".")
                known_files = agent.get_known_files() if agent else set()
                safe, full_path = is_safe_path(workspace_root, requested_path, known_files)
                logger.info(f"[READ REQUEST] path='{requested_path}' | root='{workspace_root}' | safe={safe} | resolved='{full_path}'")

                if not safe:
                    logger.warning(f"Rejected unauthorized file read access: '{requested_path}' (resolved: '{full_path}')")
                    self._send_json(403, {
                        "success": False,
                        "filePath": requested_path,
                        "resolvedPath": full_path,
                        "message": f"Access denied: Path '{requested_path}' is outside the allowed student workspace and was not registered as a student script."
                    })
                    return

                if not full_path or not os.path.exists(full_path) or not os.path.isfile(full_path):
                    self._send_json(404, {
                        "success": False,
                        "filePath": requested_path,
                        "resolvedPath": full_path,
                        "message": f"File not found on student filesystem: {requested_path}"
                    })
                    return

                content, _line_ending, mtime_ms, size_bytes = read_file_fresh(full_path)
                sha256_hash = compute_sha256(content)
                line_count = len(content.split("\n"))

                workstation_id = agent.workstation_id if agent else "PC-01"
                logger.info(f"[EDIT CODE LIVE READ] workstationId='{workstation_id}' | filePath='{requested_path}' | resolvedPath='{full_path}' | bytes={size_bytes} | sha256={sha256_hash[:12]}")

                self._send_json(200, {
                    "success": True,
                    "filePath": requested_path,
                    "resolvedPath": full_path,
                    "content": content,
                    "bytesWritten": size_bytes,
                    "lastModified": mtime_ms,
                    "sha256": sha256_hash,
                    "lineCount": line_count,
                })
            except Exception as e:
                logger.error(f"Error reading file '{requested_path}': {e}")
                self._send_json(500, {"success": False, "filePath": requested_path, "message": str(e)})
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        if self.path == "/local_error":
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                body = self.rfile.read(content_length)
                data = json.loads(body.decode('utf-8'))

                raw_file = data.get("file", "script.py")
                full_path = data.get("fullPath", "")

                agent = LocalErrorHandler.agent_ref
                file_to_report = raw_file
                if agent and full_path:
                    # Register the exact student file dynamically so /api/file/read & /write
                    # can access the real file even if it lives outside WORKSPACE_ROOT.
                    if not (full_path.startswith("<") and full_path.endswith(">")):
                        agent.register_known_file(full_path)
                    file_to_report = normalize_workspace_relative_path(agent.workspace_root, full_path)
                elif agent and raw_file:
                    file_to_report = normalize_workspace_relative_path(agent.workspace_root, raw_file)

                logger.info(f"Detected real error from student execution: {data.get('errorType')}: {data.get('message')} in {file_to_report}:{data.get('line')} (fullPath={full_path})")

                if agent:
                    agent.report_error(
                        error_type=data.get("errorType", "RuntimeError"),
                        message=data.get("message", "An error occurred"),
                        file_name=file_to_report,
                        line_num=data.get("line", 1),
                        code_excerpt=data.get("codeExcerpt", ""),
                        severity=data.get("severity", "HIGH"),
                        traceback_lines=data.get("tracebackLines")
                    )

                self._send_json(200, {"status": "ok", "reportedPath": file_to_report})
            except Exception as e:
                logger.error(f"Error processing local error payload: {e}")
                self._send_json(500, {"status": "error", "message": str(e)})
        elif self.path == "/local_success":
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                body = self.rfile.read(content_length)
                data = json.loads(body.decode('utf-8'))
                file_name = data.get("file", "script.py")
                full_path = data.get("fullPath", "")

                agent = LocalErrorHandler.agent_ref
                reported_file = file_name
                if agent and full_path and not (full_path.startswith("<") and full_path.endswith(">")):
                    agent.register_known_file(full_path)
                    reported_file = normalize_workspace_relative_path(agent.workspace_root, full_path)

                logger.info(f"Student execution succeeded without error for file: {reported_file}")

                if agent:
                    agent.resolve_active_error(reported_file)

                self._send_json(200, {"status": "ok"})
            except Exception as e:
                logger.error(f"Error processing local success payload: {e}")
                self._send_json(500, {"status": "error", "message": str(e)})
        elif self.path == "/api/file/write" or self.path == "/file/write":
            requested_path = ""
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                body = self.rfile.read(content_length)
                data = json.loads(body.decode('utf-8'))

                requested_path = data.get("filePath", "")
                new_content = data.get("content", "")
                if new_content is None:
                    new_content = ""

                if not requested_path:
                    self._send_json(400, {"success": False, "message": "Missing filePath parameter"})
                    return

                agent = LocalErrorHandler.agent_ref
                workspace_root = getattr(agent, "workspace_root", ".")
                known_files = agent.get_known_files() if agent else set()
                safe, full_path = is_safe_path(workspace_root, requested_path, known_files)
                logger.info(f"[WRITE REQUEST] path='{requested_path}' | root='{workspace_root}' | safe={safe} | resolved='{full_path}'")

                if not safe:
                    logger.warning(f"Rejected unauthorized file write access: '{requested_path}' (resolved: '{full_path}')")
                    self._send_json(403, {
                        "success": False,
                        "filePath": requested_path,
                        "resolvedPath": full_path,
                        "message": f"Access denied: Path '{requested_path}' is outside the allowed student workspace and was not registered as a student script."
                    })
                    return

                # Atomic disk write preserving line endings + read-back verification
                bytes_written, mtime_ms, sha256_hash = atomic_write_text(full_path, new_content)

                # Update watcher mtime cache so agent recognizes this exact write immediately
                if agent:
                    agent.record_file_mtime(full_path)

                workstation_id = agent.workstation_id if agent else "PC-01"
                logger.info(
                    f"[EDIT CODE SAVE] workstationId='{workstation_id}' | filePath='{requested_path}' | "
                    f"resolvedPath='{full_path}' | bytesWritten={bytes_written} | sha256={sha256_hash[:12]} | verification=VERIFIED"
                )

                self._send_json(200, {
                    "success": True,
                    "message": f"Code successfully updated & verified on {workstation_id}",
                    "filePath": requested_path,
                    "resolvedPath": full_path,
                    "bytesWritten": bytes_written,
                    "lastModified": mtime_ms,
                    "sha256": sha256_hash,
                    "lineCount": len(new_content.replace("\r\n", "\n").split("\n")),
                    "verificationResult": "VERIFIED"
                })
            except Exception as e:
                logger.error(f"Error writing file '{requested_path}': {e}")
                self._send_json(500, {"success": False, "filePath": requested_path, "message": str(e)})
        elif self.path == "/api/remote/input" or self.path == "/api/command" or self.path == "/remote/input":
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                body = self.rfile.read(content_length)
                data = json.loads(body.decode('utf-8'))

                cmd_type = data.get("type", "")
                payload = data.get("payload", "")

                ok, msg = perform_remote_input(cmd_type, payload)
                status_code = 200 if ok else 400

                self.send_response(status_code)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({"success": ok, "message": msg}).encode('utf-8'))
            except Exception as e:
                logger.error(f"Error processing remote input payload: {e}")
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "message": str(e)}).encode('utf-8'))
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, format, *args):
        return


def ensure_python_hook():
    try:
        user_site = site.getusersitepackages()
        os.makedirs(user_site, exist_ok=True)
        target_file = os.path.join(user_site, "sitecustomize.py")

        template_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sitecustomize_template.py")
        if os.path.exists(template_file):
            with open(template_file, "r", encoding="utf-8") as f:
                content = f.read()
            with open(target_file, "w", encoding="utf-8") as f:
                f.write(content)
            logger.info(f"Installed/verified Python automatic error hook at {target_file}")
    except Exception as e:
        logger.warning(f"Could not auto-install Python error hook: {e}")


class StudentAgent:
    def __init__(
        self,
        server_url: str,
        workstation_id: str,
        interval: int = 3,
        bay: str = "Bay 304",
        workspace_root: str = ".",
        network_mode: str = "local",
        agent_port: int = 9988,
        request_timeout: int = 5,
    ):
        self.server_url = (server_url or "").strip().rstrip("/")
        self.workstation_id = (workstation_id or "").strip()
        self.interval = interval
        self.bay = bay
        self.workspace_root = os.path.abspath(workspace_root)
        self.network_mode = (network_mode or "local").strip().lower()
        self.agent_port = agent_port
        self.request_timeout = request_timeout
        self.hostname = socket.gethostname()
        self.running = False
        self.is_registered = False
        self.consecutive_failures = 0
        self.last_advertised_ip = None
        self.file_mtimes = {}
        self._files_lock = threading.Lock()
        self._known_files_store = os.path.join(
            tempfile.gettempdir(),
            f"labmonitor_known_files_{self.workstation_id or 'default'}.json",
        )
        self.known_student_files: Set[str] = self._load_known_files()

    def _load_known_files(self) -> Set[str]:
        loaded: Set[str] = set()
        if os.path.exists(self._known_files_store):
            try:
                with open(self._known_files_store, "r", encoding="utf-8") as f:
                    items = json.load(f)
                if isinstance(items, list):
                    for p in items:
                        if isinstance(p, str) and p.strip():
                            abs_p = os.path.abspath(p)
                            if not is_blocked_path(abs_p) and os.path.isfile(abs_p):
                                loaded.add(abs_p)
            except Exception as e:
                logger.warning(f"Could not load known student files cache: {e}")
        return loaded

    def _persist_known_files(self):
        try:
            with open(self._known_files_store, "w", encoding="utf-8") as f:
                json.dump(sorted(self.known_student_files), f, indent=2)
        except Exception as e:
            logger.warning(f"Could not persist known student files cache: {e}")

    def register_known_file(self, raw_path: str):
        if not raw_path or not raw_path.strip():
            return
        try:
            abs_p = os.path.abspath(raw_path.strip())
            if is_blocked_path(abs_p) or not os.path.isfile(abs_p):
                return
            with self._files_lock:
                if abs_p not in self.known_student_files:
                    self.known_student_files.add(abs_p)
                    self._persist_known_files()
                    logger.info(f"[FILE REGISTRY] Registered dynamic student file: '{abs_p}'")
        except Exception as e:
            logger.warning(f"Could not register known file '{raw_path}': {e}")

    def get_known_files(self) -> Set[str]:
        with self._files_lock:
            return set(self.known_student_files)

    def record_file_mtime(self, full_path: str):
        try:
            if full_path and os.path.isfile(full_path):
                with self._files_lock:
                    self.file_mtimes[os.path.abspath(full_path)] = os.stat(full_path).st_mtime
        except Exception:
            pass

    def list_available_files(self) -> list:
        results = {}
        ws_abs = os.path.abspath(self.workspace_root)
        if os.path.exists(ws_abs):
            for root, dirs, files in os.walk(ws_abs):
                dirs[:] = [d for d in dirs if d not in IGNORED_DIRS and not d.startswith(".")]
                for f in files:
                    ext = os.path.splitext(f)[1].lower()
                    if ext not in SUPPORTED_EXTENSIONS or f.startswith("."):
                        continue
                    full_p = os.path.abspath(os.path.join(root, f))
                    if is_blocked_path(full_p):
                        continue
                    try:
                        st = os.stat(full_p)
                        rel_p = os.path.relpath(full_p, ws_abs).replace("\\", "/")
                        results[os.path.normcase(full_p)] = {
                            "path": rel_p,
                            "resolvedPath": full_p,
                            "lastModified": int(st.st_mtime * 1000),
                            "size": st.st_size,
                            "source": "workspace",
                        }
                    except Exception:
                        pass

        for kf in self.get_known_files():
            if not os.path.isfile(kf) or is_blocked_path(kf):
                continue
            key = os.path.normcase(os.path.abspath(kf))
            if key in results:
                continue
            try:
                st = os.stat(kf)
                display_path = normalize_workspace_relative_path(ws_abs, kf)
                results[key] = {
                    "path": display_path,
                    "resolvedPath": os.path.abspath(kf),
                    "lastModified": int(st.st_mtime * 1000),
                    "size": st.st_size,
                    "source": "executed",
                }
            except Exception:
                pass

        return sorted(results.values(), key=lambda x: x["lastModified"], reverse=True)

    def get_local_ip(self) -> str:
        parsed = urllib.parse.urlparse(self.server_url)
        target_host = (parsed.hostname or "").strip().lower()
        target_port = parsed.port or (443 if parsed.scheme == "https" else 80)

        # In LOCAL mode (or when explicitly talking to loopback), advertise 127.0.0.1
        # so same-laptop operation never depends on Wi-Fi or internet connectivity.
        if self.network_mode == "local" and target_host in ("127.0.0.1", "localhost", "::1"):
            return "127.0.0.1"

        # In LAN mode, route a UDP socket toward the configured Teacher Backend IP
        # (no packets sent, works completely offline without internet access!).
        if target_host:
            try:
                s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                s.settimeout(1.0)
                s.connect((target_host, target_port))
                ip = s.getsockname()[0]
                s.close()
                if ip and not ip.startswith("169.254."):
                    return ip
            except Exception:
                pass

        # Fallback to hostname IPv4 address (skip APIPA 169.254.x.x)
        try:
            ip = socket.gethostbyname(socket.gethostname())
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                return ip
        except Exception:
            pass

        return "127.0.0.1"

    def probe_backend_tcp(self, timeout_sec: float = 2.5) -> tuple[bool, str]:
        parsed = urllib.parse.urlparse(self.server_url)
        host = parsed.hostname
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        if not host:
            return False, f"Invalid backend URL: {self.server_url}"
        try:
            with socket.create_connection((host, port), timeout=timeout_sec):
                return True, f"TCP connection succeeded to {host}:{port}"
        except Exception as e:
            return False, classify_connection_error(e, self.server_url)

    def send_request(self, endpoint: str, payload: dict) -> tuple[bool, Optional[dict], str]:
        url = f"{self.server_url}{endpoint}"
        data_bytes = json.dumps(payload).encode("utf-8")

        req = urllib.request.Request(
            url,
            data=data_bytes,
            headers={
                "Content-Type": "application/json",
                "Cache-Control": "no-cache",
                "User-Agent": f"LabMonitorStudentAgent/{self.workstation_id}"
            },
            method="POST"
        )

        try:
            with urllib.request.urlopen(req, timeout=self.request_timeout) as response:
                res_bytes = response.read()
                res_json = json.loads(res_bytes.decode("utf-8")) if res_bytes else {}
                return True, res_json, f"HTTP {response.status}"
        except Exception as e:
            return False, None, classify_connection_error(e, url)

    def register_agent(self) -> tuple[bool, str]:
        if self.is_registered:
            return True, "Already registered"

        local_ip = self.get_local_ip()
        payload = {
            "pcId": self.workstation_id,
            "workstationId": self.workstation_id,
            "hostname": self.hostname,
            "ipAddress": local_ip,
            "agentPort": self.agent_port,
            "workspaceRoot": self.workspace_root,
            "status": "ONLINE",
            "timestamp": int(time.time())
        }
        logger.info(
            f"Registering Student Agent with Teacher Server ({self.server_url}) "
            f"[mode={self.network_mode.upper()}, IP={local_ip}:{self.agent_port}, Workspace={self.workspace_root}]"
        )
        success, _data, msg = self.send_request("/api/agent/register", payload)
        if success:
            self.is_registered = True
            self.last_advertised_ip = local_ip
            logger.info(f"Student Agent successfully registered on Teacher Server! ({msg})")
            return True, msg
        logger.warning(f"Registration failed: {msg}")
        return False, msg

    def get_system_metrics(self) -> dict:
        cpu_usage = 0.0
        ram_usage = 0.0
        disk_usage = 0.0

        try:
            import psutil
            cpu_usage = round(psutil.cpu_percent(interval=None), 1)
            ram_usage = round(psutil.virtual_memory().percent, 1)
            disk_usage = round(psutil.disk_usage("C:\\" if os.name == "nt" else "/").percent, 1)
        except Exception:
            pass

        if ram_usage == 0.0 or disk_usage == 0.0 or cpu_usage == 0.0:
            try:
                import shutil
                total, used, free = shutil.disk_usage("C:\\" if os.name == "nt" else "/")
                disk_usage = round((used / total) * 100, 1)
            except Exception:
                disk_usage = 0.0

            if os.name == "nt":
                try:
                    import ctypes
                    class MEMORYSTATUSEX(ctypes.Structure):
                        _fields_ = [
                            ('dwLength', ctypes.c_uint32),
                            ('dwMemoryLoad', ctypes.c_uint32),
                            ('ullTotalPhys', ctypes.c_uint64),
                            ('ullAvailPhys', ctypes.c_uint64),
                            ('ullTotalPageFile', ctypes.c_uint64),
                            ('ullAvailPageFile', ctypes.c_uint64),
                            ('ullTotalVirtual', ctypes.c_uint64),
                            ('ullAvailVirtual', ctypes.c_uint64),
                            ('sullAvailExtendedVirtual', ctypes.c_uint64),
                        ]
                    mem = MEMORYSTATUSEX()
                    mem.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
                    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(mem))
                    ram_usage = float(mem.dwMemoryLoad)
                except Exception:
                    pass

                try:
                    import ctypes
                    class FILETIME(ctypes.Structure):
                        _fields_ = [('dwLowDateTime', ctypes.c_uint32), ('dwHighDateTime', ctypes.c_uint32)]
                    def ft_to_int(ft):
                        return (ft.dwHighDateTime << 32) + ft.dwLowDateTime
                    idle1, kernel1, user1 = FILETIME(), FILETIME(), FILETIME()
                    if ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle1), ctypes.byref(kernel1), ctypes.byref(user1)):
                        time.sleep(0.05)
                        idle2, kernel2, user2 = FILETIME(), FILETIME(), FILETIME()
                        ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle2), ctypes.byref(kernel2), ctypes.byref(user2))
                        idle = ft_to_int(idle2) - ft_to_int(idle1)
                        kernel = ft_to_int(kernel2) - ft_to_int(kernel1)
                        user = ft_to_int(user2) - ft_to_int(user1)
                        total = kernel + user
                        if total > 0:
                            cpu_usage = round(100.0 * (total - idle) / total, 1)
                except Exception:
                    pass

        return {
            "cpuUsage": cpu_usage,
            "ramUsage": ram_usage,
            "diskUsage": disk_usage,
            "osInfo": f"{platform.system()} {platform.release()}",
            "ipAddress": self.get_local_ip(),
            "hostname": self.hostname,
            "deviceId": f"DEV-{self.hostname}"
        }

    def send_heartbeat(self) -> bool:
        metrics = self.get_system_metrics()
        local_ip = metrics["ipAddress"]
        if self.last_advertised_ip and local_ip != self.last_advertised_ip:
            logger.info(f"Local IP changed ({self.last_advertised_ip} -> {local_ip}); updating backend via heartbeat.")
        self.last_advertised_ip = local_ip

        payload = {
            "workstationId": self.workstation_id,
            "host": f"lab-{self.workstation_id.lower()}.internal.lan",
            "bay": self.bay,
            "status": "ONLINE",
            "screenState": "ACTIVE",
            "cpuUsage": metrics["cpuUsage"],
            "ramUsage": metrics["ramUsage"],
            "diskUsage": metrics["diskUsage"],
            "osInfo": metrics["osInfo"],
            "ipAddress": local_ip,
            "hostname": metrics["hostname"],
            "deviceId": metrics["deviceId"],
            "agentPort": self.agent_port,
            "workspaceRoot": self.workspace_root
        }

        success, _data, msg = self.send_request("/api/agent/heartbeat", payload)
        if success:
            if self.consecutive_failures > 0:
                logger.info(f"Reconnected to Teacher Server at {self.server_url} ({msg})")
            self.consecutive_failures = 0
            logger.debug(f"Heartbeat sent for {self.workstation_id} -> {msg}")
            return True
        else:
            self.consecutive_failures += 1
            if self.consecutive_failures <= 3 or self.consecutive_failures % 10 == 0:
                logger.warning(f"Heartbeat failure #{self.consecutive_failures} to {self.server_url}: {msg}")
            return False

    def report_error(
        self,
        error_type: str,
        message: str,
        file_name: str = "script.py",
        line_num: int = 1,
        code_excerpt: str = "",
        severity: str = "HIGH",
        traceback_lines: Optional[List[str]] = None
    ) -> bool:
        if file_name:
            file_name = normalize_workspace_relative_path(self.workspace_root, file_name)

        if traceback_lines is None:
            traceback_lines = [
                "Traceback (most recent call last):",
                f'  File "{file_name}", line {line_num}',
                f"    {code_excerpt}",
                "    ^",
                f"{error_type}: {message}"
            ]

        payload = {
            "workstationId": self.workstation_id,
            "errorType": error_type,
            "message": message,
            "file": file_name,
            "line": line_num,
            "codeExcerpt": code_excerpt,
            "severity": severity,
            "interpreter": f"Python {platform.python_version()}",
            "tracebackLines": traceback_lines
        }

        logger.info(f"Reporting error '{error_type}: {message}' to Teacher Server...")
        success, data, msg = self.send_request("/api/agent/error", payload)
        if success:
            logger.info(f"Error successfully reported to Teacher Server! ({msg})")
            return True
        else:
            logger.error(f"Failed to report error to Teacher Server: {msg}")
            return False

    def resolve_active_error(self, file_name: str = "") -> bool:
        payload = {
            "workstationId": self.workstation_id,
            "file": file_name
        }
        logger.info(f"Notifying Teacher Server that {self.workstation_id} has resolved active error (clean run)...")
        success, data, msg = self.send_request("/api/agent/resolve", payload)
        if success:
            logger.info(f"Active error resolved on Teacher Server ({msg})")
            return True
        else:
            logger.warning(f"Failed to send resolve notification to Teacher Server: {msg}")
            return False

    def _file_watcher_loop(self):
        logger.info(f"Starting workspace file watcher on root: {self.workspace_root}")
        while self.running:
            try:
                time.sleep(2)
                paths_to_check = []
                if os.path.exists(self.workspace_root):
                    for root, dirs, files in os.walk(self.workspace_root):
                        dirs[:] = [d for d in dirs if d not in IGNORED_DIRS and not d.startswith(".")]
                        for f in files:
                            ext = os.path.splitext(f)[1].lower()
                            if ext in SUPPORTED_EXTENSIONS and not f.startswith("."):
                                paths_to_check.append(os.path.abspath(os.path.join(root, f)))

                for kf in self.get_known_files():
                    if os.path.isfile(kf):
                        paths_to_check.append(os.path.abspath(kf))

                seen = set()
                for full_p in paths_to_check:
                    norm_k = os.path.normcase(full_p)
                    if norm_k in seen or is_blocked_path(full_p):
                        continue
                    seen.add(norm_k)
                    try:
                        mtime = os.stat(full_p).st_mtime
                        with self._files_lock:
                            prev = self.file_mtimes.get(full_p)
                            self.file_mtimes[full_p] = mtime
                        if prev is not None and prev != mtime:
                            rel_p = normalize_workspace_relative_path(self.workspace_root, full_p)
                            logger.info(f"[FILE WATCHER] Detected student edit/save on file: '{rel_p}'")
                            self.send_heartbeat()
                    except Exception:
                        pass
            except Exception as e:
                logger.error(f"Error in file watcher loop: {e}")
                time.sleep(3)

    def start(self):
        self.running = True
        local_ip = self.get_local_ip()

        # Install / verify Python automatic exception hook (default port 9988 only to avoid overwriting secondary test agents)
        if self.agent_port == 9988:
            ensure_python_hook()

        # Start threaded local listener so file reads/writes never block on screenshots.
        # On Windows, SO_REUSEADDR allows two processes to bind the same port silently
        # and hijack /local_error traffic; only enable allow_reuse_address on POSIX.
        listener_ok = False
        try:
            LocalErrorHandler.agent_ref = self
            http.server.ThreadingHTTPServer.allow_reuse_address = (os.name != "nt")
            self.local_server = http.server.ThreadingHTTPServer(('0.0.0.0', self.agent_port), LocalErrorHandler)
            self.local_thread = threading.Thread(target=self.local_server.serve_forever, daemon=True)
            self.local_thread.start()
            listener_ok = True
        except Exception as e:
            logger.warning(
                f"Could not bind Local Listener on port {self.agent_port} "
                f"(another LabMonitor Student Agent may already be running on this port): {e}"
            )

        # Verify actual backend connectivity & register (never fake CONNECTED or fall back to localhost in LAN mode)
        tcp_ok, tcp_msg = self.probe_backend_tcp(timeout_sec=min(self.request_timeout, 3.0))
        reg_ok = False
        reg_msg = tcp_msg
        hb_ok = False
        if tcp_ok:
            reg_ok, reg_msg = self.register_agent()
            if reg_ok:
                hb_ok = self.send_heartbeat()

        print("")
        print("========================================")
        print("LABMONITOR STUDENT AGENT")
        print("========================================")
        print("")
        print(f"Network Mode : {self.network_mode.upper()}")
        print(f"Workstation  : {self.workstation_id}")
        print(f"Teacher URL  : {self.server_url}")
        print(f"Agent Port   : {self.agent_port} ({'LISTENING' if listener_ok else 'FAILED'})")
        print(f"Local IP     : {local_ip}")
        print(f"Workspace    : {self.workspace_root}")
        print(f"Known Files  : {len(self.known_student_files)}")
        print(f"Heartbeat    : Every {self.interval} seconds")
        print("")
        print(f"Backend Connection: {'CONNECTED' if tcp_ok else 'UNREACHABLE'}")
        print(f"Registration      : {'SUCCESSFUL' if reg_ok else 'PENDING / FAILED'}")
        print(f"Heartbeat         : {'ACTIVE' if hb_ok else 'WAITING TO RETRY'}")
        if not tcp_ok:
            print(f"Diagnostic        : {tcp_msg}")
        elif not reg_ok:
            print(f"Diagnostic        : {reg_msg}")
        print("")
        print("========================================")
        print("")

        # Start File Watcher Thread
        self.watcher_thread = threading.Thread(target=self._file_watcher_loop, daemon=True)
        self.watcher_thread.start()

        # Exponential backoff retry loop (1s -> 2s -> 4s -> ... -> max 30s) without duplicate registrations
        backoff_sec = self.interval
        while self.running:
            try:
                sleep_time = self.interval if (self.is_registered and self.consecutive_failures == 0) else backoff_sec
                time.sleep(sleep_time)

                if not self.is_registered:
                    ok, msg = self.register_agent()
                    if ok:
                        backoff_sec = self.interval
                        self.consecutive_failures = 0
                        self.send_heartbeat()
                    else:
                        self.consecutive_failures += 1
                        backoff_sec = min(30, max(1, backoff_sec * 2))
                        if self.consecutive_failures <= 3 or self.consecutive_failures % 5 == 0:
                            logger.warning(f"Retrying registration in {backoff_sec}s: {msg}")
                else:
                    ok = self.send_heartbeat()
                    if ok:
                        backoff_sec = self.interval
                    else:
                        backoff_sec = min(30, max(self.interval, backoff_sec * 2))
            except KeyboardInterrupt:
                logger.info("Agent stopped by user.")
                self.running = False
                break
            except Exception as e:
                logger.error(f"Unexpected error in agent loop: {e}")
                time.sleep(2)


def _default_config_path() -> str:
    script_dir = os.path.dirname(os.path.abspath(__file__))
    config_file = os.path.join(script_dir, "config.ini")
    if os.path.exists(config_file):
        return config_file
    return "config.ini"


def load_agent_config(config_path: Optional[str] = None) -> dict:
    """
    Loads student agent settings from config.ini.
    Supports the new dual-mode [SERVER] section (mode, base_url) and [AGENT]
    section while staying backwards-compatible with legacy [DEFAULT] keys.
    """
    script_dir = os.path.dirname(os.path.abspath(__file__))
    resolved_cfg = os.path.abspath(config_path) if config_path else _default_config_path()

    cfg = {
        "config_path": resolved_cfg,
        "mode": "local",
        "server_url": "http://127.0.0.1:8080",
        "workstation_id": "PC-01",
        "interval": 3,
        "bay": "Bay 304",
        "workspace_root": os.path.abspath(os.path.join(script_dir, "..")),
        "agent_port": 9988,
        "request_timeout": 5,
    }

    if os.path.exists(resolved_cfg):
        parser = configparser.ConfigParser(interpolation=None)
        try:
            parser.read(resolved_cfg, encoding="utf-8")

            # Legacy [DEFAULT] keys (fallback)
            defaults = parser.defaults()
            if "teacher_server_url" in defaults and defaults["teacher_server_url"].strip():
                cfg["server_url"] = defaults["teacher_server_url"].strip()
            if "workstation_id" in defaults and defaults["workstation_id"].strip():
                cfg["workstation_id"] = defaults["workstation_id"].strip()
            if "heartbeat_interval_sec" in defaults and defaults["heartbeat_interval_sec"].strip():
                cfg["interval"] = int(defaults["heartbeat_interval_sec"].strip())
            if "bay" in defaults and defaults["bay"].strip():
                cfg["bay"] = defaults["bay"].strip()
            if "workspace_root" in defaults and defaults["workspace_root"].strip():
                cfg["workspace_root"] = defaults["workspace_root"].strip()
            if "agent_port" in defaults and defaults["agent_port"].strip():
                cfg["agent_port"] = int(defaults["agent_port"].strip())
            if "request_timeout_sec" in defaults and defaults["request_timeout_sec"].strip():
                cfg["request_timeout"] = int(defaults["request_timeout_sec"].strip())

            # Preferred [SERVER] section
            if parser.has_section("SERVER"):
                if parser.has_option("SERVER", "mode"):
                    cfg["mode"] = parser.get("SERVER", "mode").strip()
                if parser.has_option("SERVER", "base_url"):
                    cfg["server_url"] = parser.get("SERVER", "base_url").strip()
            else:
                # Infer mode from URL host for legacy config files without [SERVER]
                host = (urllib.parse.urlparse(cfg["server_url"]).hostname or "").lower()
                cfg["mode"] = "local" if host in ("127.0.0.1", "localhost", "::1") else "lan"

            # Optional [AGENT] section overrides
            if parser.has_section("AGENT"):
                if parser.has_option("AGENT", "workstation_id"):
                    cfg["workstation_id"] = parser.get("AGENT", "workstation_id").strip()
                if parser.has_option("AGENT", "heartbeat_interval_sec"):
                    cfg["interval"] = parser.getint("AGENT", "heartbeat_interval_sec")
                if parser.has_option("AGENT", "bay"):
                    cfg["bay"] = parser.get("AGENT", "bay").strip()
                if parser.has_option("AGENT", "workspace_root"):
                    cfg["workspace_root"] = parser.get("AGENT", "workspace_root").strip()
                if parser.has_option("AGENT", "agent_port"):
                    cfg["agent_port"] = parser.getint("AGENT", "agent_port")
                if parser.has_option("AGENT", "request_timeout_sec"):
                    cfg["request_timeout"] = parser.getint("AGENT", "request_timeout_sec")
        except Exception as e:
            logger.warning(f"Could not parse config file '{resolved_cfg}': {e}. Using defaults.")

    if cfg["workspace_root"] and not os.path.isabs(cfg["workspace_root"]):
        cfg["workspace_root"] = os.path.abspath(os.path.join(script_dir, cfg["workspace_root"]))

    return cfg


def load_config() -> tuple[str, str, int, str, str]:
    """Backwards-compatible 5-tuple helper used by test_error_trigger.py."""
    c = load_agent_config()
    return c["server_url"], c["workstation_id"], c["interval"], c["bay"], c["workspace_root"]


def main():
    # Pre-parse --config so all defaults load from the selected config file
    pre_parser = argparse.ArgumentParser(add_help=False)
    pre_parser.add_argument("--config", type=str, default=None)
    pre_args, _ = pre_parser.parse_known_args()
    cfg = load_agent_config(pre_args.config)

    parser = argparse.ArgumentParser(description="LabMonitor Student Workstation Agent (Local & LAN modes)")
    parser.add_argument("--config", type=str, default=pre_args.config, help="Path to config.ini file")
    parser.add_argument("--mode", type=str, default=cfg["mode"], choices=["local", "lan", "LOCAL", "LAN"], help="Network mode: local or lan")
    parser.add_argument("--server", type=str, default=cfg["server_url"], help="Teacher Server URL (e.g. http://127.0.0.1:8080 or http://<TEACHER_LAN_IP>:8080)")
    parser.add_argument("--pc-id", type=str, default=cfg["workstation_id"], help="Unique Workstation ID (e.g. PC-01, PC-02)")
    parser.add_argument("--interval", type=int, default=cfg["interval"], help="Heartbeat interval in seconds")
    parser.add_argument("--bay", type=str, default=cfg["bay"], help="Lab bay name")
    parser.add_argument("--workspace", type=str, default=cfg["workspace_root"], help="Allowed student workspace directory")
    parser.add_argument("--agent-port", type=int, default=cfg["agent_port"], help="Local HTTP port for file sync/screen listener (default 9988)")
    parser.add_argument("--timeout", type=int, default=cfg["request_timeout"], help="HTTP request timeout in seconds (default 5)")
    parser.add_argument("--trigger-error", action="store_true", help="Send a test Python error to the server and exit")

    args = parser.parse_args()

    ok, errors, norm_mode, norm_url = validate_config(
        mode=args.mode,
        server_url=args.server,
        workstation_id=args.pc_id,
        workspace_root=args.workspace,
        interval=args.interval,
        agent_port=args.agent_port,
        timeout_sec=args.timeout,
    )
    if not ok:
        print("\n[CONFIGURATION ERROR] LabMonitor Student Agent cannot start:")
        for err in errors:
            print(f"  - {err}")
        print(f"\nConfig file checked: {cfg['config_path']}\n")
        sys.exit(1)

    agent = StudentAgent(
        server_url=norm_url,
        workstation_id=args.pc_id,
        interval=args.interval,
        bay=args.bay,
        workspace_root=args.workspace,
        network_mode=norm_mode,
        agent_port=args.agent_port,
        request_timeout=args.timeout,
    )

    if args.trigger_error:
        agent.report_error(
            error_type="SyntaxError",
            message="invalid syntax",
            file_name="student_real_error.py",
            line_num=42,
            code_excerpt="if node.left = None:",
            severity="CRITICAL"
        )
        sys.exit(0)

    agent.start()


if __name__ == "__main__":
    main()
