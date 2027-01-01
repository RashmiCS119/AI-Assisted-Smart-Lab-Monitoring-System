import sys
import traceback
import json
import urllib.request
import os
import atexit

LOCAL_AGENT_URL = "http://127.0.0.1:9988/local_error"
LOCAL_SUCCESS_URL = "http://127.0.0.1:9988/local_success"

_HAS_ERROR = False

def _normalize_filename(raw_path: str) -> str:
    if not raw_path:
        return "script.py"
    try:
        clean = raw_path.replace("\\", "/")
        return os.path.basename(clean)
    except Exception:
        return os.path.basename(raw_path)

def _lab_monitor_excepthook(exc_type, exc_value, exc_tb):
    global _HAS_ERROR
    _HAS_ERROR = True
    try:
        error_type = exc_type.__name__
        message = str(exc_value)

        file_name = "script.py"
        line_num = 1
        code_excerpt = ""

        raw_fn = ""
        if issubclass(exc_type, SyntaxError):
            raw_fn = getattr(exc_value, 'filename', None) or ""
            if raw_fn:
                file_name = _normalize_filename(raw_fn)
            if getattr(exc_value, 'lineno', None) is not None:
                line_num = exc_value.lineno
            if getattr(exc_value, 'text', None):
                code_excerpt = exc_value.text.strip()
        else:
            tb_list = traceback.extract_tb(exc_tb)
            if tb_list:
                chosen_frame = tb_list[-1]
                cwd = os.getcwd().replace("\\", "/").lower()
                for frame in reversed(tb_list):
                    fn = frame.filename.replace("\\", "/")
                    fn_lower = fn.lower()
                    if "site-packages" in fn_lower or "sitecustomize" in fn_lower or "lib/python" in fn_lower or "lib\\python" in fn_lower:
                        continue
                    chosen_frame = frame
                    if cwd in fn_lower:
                        break

                raw_fn = chosen_frame.filename or ""
                file_name = _normalize_filename(raw_fn)
                line_num = chosen_frame.lineno
                code_excerpt = chosen_frame.line or ""

        full_path = ""
        if raw_fn and not (raw_fn.startswith("<") and raw_fn.endswith(">")):
            try:
                full_path = os.path.abspath(raw_fn)
            except Exception:
                full_path = raw_fn
        elif raw_fn:
            full_path = raw_fn

        tb_formatted = traceback.format_exception(exc_type, exc_value, exc_tb)
        traceback_lines = []
        for line in tb_formatted:
            traceback_lines.extend(line.rstrip('\r\n').split('\n'))

        severity = "HIGH"
        if issubclass(exc_type, (SyntaxError, IndentationError)):
            severity = "CRITICAL"
        elif issubclass(exc_type, (NameError, TypeError, AttributeError, ZeroDivisionError)):
            severity = "HIGH"
        elif issubclass(exc_type, (IndexError, KeyError, ValueError, ImportError, ModuleNotFoundError)):
            severity = "MEDIUM"

        payload = {
            "errorType": error_type,
            "message": message,
            "file": file_name,
            "fullPath": full_path,
            "line": line_num,
            "codeExcerpt": code_excerpt,
            "severity": severity,
            "tracebackLines": traceback_lines
        }

        data_bytes = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            LOCAL_AGENT_URL,
            data=data_bytes,
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=2):
            pass
    except Exception:
        pass
    finally:
        sys.__excepthook__(exc_type, exc_value, exc_tb)

def _lab_monitor_exit_hook():
    if not _HAS_ERROR:
        try:
            main_script = sys.argv[0] if sys.argv and sys.argv[0] else "script.py"
            if main_script and not main_script.startswith("-") and not main_script.endswith("agent.py"):
                file_name = _normalize_filename(main_script)
                full_path = os.path.abspath(main_script) if os.path.exists(main_script) else main_script
                payload = {
                    "file": file_name,
                    "fullPath": full_path,
                    "status": "CLEAN"
                }
                data_bytes = json.dumps(payload).encode("utf-8")
                req = urllib.request.Request(
                    LOCAL_SUCCESS_URL,
                    data=data_bytes,
                    headers={"Content-Type": "application/json"},
                    method="POST"
                )
                with urllib.request.urlopen(req, timeout=2):
                    pass
        except Exception:
            pass

sys.excepthook = _lab_monitor_excepthook
atexit.register(_lab_monitor_exit_hook)

