"""
ClassMate Sandboxed Interactive Python Runner
Executed with: python -u -I py_sandbox.py <user_code_file>
Provides beginner-friendly tracebacks, safe standard-library imports,
and interactive input() protocol via stdout marker + stdin line reading.
"""
import builtins
import json
import sys
import traceback

INPUT_MARKER = "\x00CM_INPUT:"

ALLOWED_MODULES = {
    "math",
    "cmath",
    "random",
    "statistics",
    "decimal",
    "fractions",
    "numbers",
    "string",
    "re",
    "datetime",
    "calendar",
    "time",
    "collections",
    "itertools",
    "functools",
    "operator",
    "heapq",
    "bisect",
    "array",
    "copy",
    "json",
    "pprint",
    "textwrap",
    "enum",
    "dataclasses",
    "typing",
    "abc",
    "hashlib",
    "base64",
    "binascii",
    "unicodedata",
    "difflib",
    "csv",
    "io",
    "struct",
}

BLOCKED_AUDIT_PREFIXES = (
    "os.system",
    "os.exec",
    "os.spawn",
    "os.fork",
    "os.popen",
    "os.remove",
    "os.unlink",
    "os.rmdir",
    "os.rename",
    "os.replace",
    "os.mkdir",
    "os.chmod",
    "os.chown",
    "os.kill",
    "os.startfile",
    "subprocess.",
    "socket.",
    "urllib.",
    "http.",
    "ctypes.",
    "shutil.",
    "winreg.",
    "webbrowser.",
)

# Capture real functions before restricting builtins
_real_import = builtins.__import__
_real_stdout = sys.stdout
_real_stderr = sys.stderr
_real_stdin = sys.stdin
_sandbox_active = False


def _audit_hook(event, args):
    if not _sandbox_active:
        return
    for prefix in BLOCKED_AUDIT_PREFIXES:
        if event.startswith(prefix):
            raise PermissionError(f"Operation '{event}' is disabled in the ClassMate classroom sandbox.")
    if event == "open":
        mode = str(args[1]) if len(args) > 1 and args[1] is not None else "r"
        if any(flag in mode for flag in ("w", "a", "x", "+")):
            raise PermissionError("Writing files to disk is disabled in the ClassMate classroom sandbox.")
        path_str = str(args[0]) if args else ""
        # Allow Python stdlib internal read-only loads; block arbitrary user file opens
        if path_str and not path_str.endswith((".py", ".pyc", ".pyd", ".so", ".dll", ".zip")):
            raise PermissionError("Reading external files is disabled in the ClassMate classroom sandbox.")


def _safe_input(prompt=""):
    if prompt is not None and str(prompt) != "":
        _real_stdout.write(str(prompt))
        _real_stdout.flush()
    _real_stdout.write(f"\n{INPUT_MARKER}{json.dumps({'prompt': '' if prompt is None else str(prompt)})}\n")
    _real_stdout.flush()
    line = _real_stdin.readline()
    if line == "":
        raise EOFError("Input cancelled or stream closed.")
    return line.rstrip("\r\n")


def _safe_open(*_args, **_kwargs):
    raise PermissionError("open() is disabled in the ClassMate classroom sandbox for security.")


def _make_safe_time_module(mod):
    class _SafeTime:
        def __getattr__(self, name):
            if name == "sleep":
                def _capped_sleep(seconds):
                    val = float(seconds)
                    if val < 0:
                        raise ValueError("sleep length must be non-negative")
                    return mod.sleep(min(val, 2.0))
                return _capped_sleep
            return getattr(mod, name)
    return _SafeTime()


def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    root_name = name.split(".")[0]
    if level != 0 or root_name not in ALLOWED_MODULES:
        raise ImportError(
            f"Module '{name}' is not available in the ClassMate classroom sandbox. "
            f"Allowed modules include math, random, datetime, statistics, collections, re, json, etc."
        )
    mod = _real_import(name, globals, locals, fromlist, level)
    if root_name == "time" and name == "time" and not fromlist:
        return _make_safe_time_module(mod)
    return mod


def _format_syntax_error(err: SyntaxError) -> str:
    line_no = err.lineno or 1
    msg = err.msg or "Invalid syntax"
    lines = [f"SyntaxError on line {line_no}: {msg}"]
    if err.text:
        code_line = err.text.rstrip("\r\n")
        lines.append(f"  {code_line}")
        if err.offset and err.offset > 0:
            lines.append("  " + " " * (err.offset - 1) + "^")
    return "\n".join(lines) + "\n"


def _format_runtime_error(exc: BaseException) -> str:
    tb = traceback.extract_tb(exc.__traceback__)
    user_frames = [f for f in tb if f.filename == "main.py"]
    lines = []
    if user_frames:
        lines.append("Traceback (your program):")
        for f in user_frames:
            loc = f"  Line {f.lineno}"
            if f.name and f.name != "<module>":
                loc += f", in {f.name}"
            lines.append(loc)
            if f.line:
                lines.append(f"    {f.line}")
    exc_name = type(exc).__name__
    exc_msg = str(exc)
    lines.append(f"{exc_name}: {exc_msg}" if exc_msg else exc_name)
    return "\n".join(lines) + "\n"


def main():
    global _sandbox_active
    if len(sys.argv) < 2:
        _real_stderr.write("Internal runner error: missing code file.\n")
        sys.exit(2)

    code_path = sys.argv[1]
    try:
        with open(code_path, "r", encoding="utf-8") as fh:
            source = fh.read()
    except Exception as exc:
        _real_stderr.write(f"Could not read program: {exc}\n")
        sys.exit(2)

    # Compile before activating strict audit hook
    try:
        compiled = compile(source, "main.py", "exec")
    except SyntaxError as err:
        _real_stderr.write(_format_syntax_error(err))
        _real_stderr.flush()
        sys.exit(1)

    # Pre-import encodings/codecs helpers needed for smooth formatting
    safe_builtins = dict(vars(builtins))
    safe_builtins["__import__"] = _safe_import
    safe_builtins["input"] = _safe_input
    safe_builtins["open"] = _safe_open
    for removed in ("exit", "quit", "breakpoint", "help", "license", "credits"):
        safe_builtins.pop(removed, None)

    user_globals = {
        "__name__": "__main__",
        "__builtins__": safe_builtins,
        "__doc__": None,
        "__package__": None,
    }

    sys.addaudithook(_audit_hook)
    _sandbox_active = True

    try:
        exec(compiled, user_globals)
    except KeyboardInterrupt:
        _real_stderr.write("\nProgram stopped.\n")
        _real_stderr.flush()
        sys.exit(130)
    except SystemExit as se:
        code = se.code if isinstance(se.code, int) else 0
        sys.exit(code)
    except BaseException as exc:
        _real_stderr.write(_format_runtime_error(exc))
        _real_stderr.flush()
        sys.exit(1)
    finally:
        _sandbox_active = False
        _real_stdout.flush()
        _real_stderr.flush()


if __name__ == "__main__":
    main()
