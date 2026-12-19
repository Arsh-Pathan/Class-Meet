import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { HighlightStyle, syntaxHighlighting, indentOnInput, bracketMatching, indentUnit } from '@codemirror/language';
import { python } from '@codemirror/lang-python';
import { tags } from '@lezer/highlight';
import {
  Check,
  Copy,
  Eraser,
  Maximize2,
  Minimize2,
  Play,
  Radio,
  RotateCcw,
  Share2,
  Sparkles,
  Square,
  TerminalSquare,
  X,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import { formatPythonCode, PYTHON_EXAMPLES } from '../../lib/formatPython';
import type { SharedCodeState } from '../../types';

const pyHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#C084FC', fontWeight: '600' },
  { tag: [tags.name, tags.deleted, tags.character, tags.propertyName, tags.macroName], color: '#E2E8F0' },
  { tag: [tags.function(tags.variableName), tags.labelName], color: '#FBBF24' },
  { tag: [tags.color, tags.constant(tags.name), tags.standard(tags.name)], color: '#38BDF8' },
  { tag: [tags.definition(tags.name), tags.separator], color: '#E2E8F0' },
  { tag: [tags.typeName, tags.className, tags.number, tags.changed, tags.annotation], color: '#38BDF8' },
  { tag: [tags.operator, tags.operatorKeyword], color: '#93C5FD' },
  { tag: [tags.meta, tags.comment], color: '#64748B', fontStyle: 'italic' },
  { tag: tags.string, color: '#4ADE80' },
  { tag: tags.bool, color: '#FB923C' },
]);

const cmDarkTheme = EditorView.theme(
  {
    '&': { height: '100%', backgroundColor: '#0F172A', color: '#E2E8F0' },
    '.cm-content': { padding: '12px 0', caretColor: '#60A5FA' },
    '.cm-line': { padding: '0 14px' },
    '.cm-scroller': { overflow: 'auto', fontFamily: 'var(--cm-font-mono)', fontSize: '13.5px' },
    '.cm-gutters': { backgroundColor: '#0B1120', color: '#64748B', borderRight: '1px solid #1E293B' },
    '.cm-activeLine': { backgroundColor: 'rgba(56, 189, 248, 0.08)' },
    '.cm-activeLineGutter': { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#93C5FD' },
    '&.cm-focused .cm-selectionBackground, ::selection': { backgroundColor: 'rgba(59, 130, 246, 0.35)' },
  },
  { dark: true }
);

interface OutputLine {
  kind: 'stdout' | 'stderr' | 'system' | 'stdin';
  text: string;
}

interface PythonLabProps {
  socket: Socket | null;
  meetingId: string;
  isAdmin: boolean;
  sharedCode: SharedCodeState;
  expanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
  hasNewTeacherCode: boolean;
  onSeenTeacherCode: () => void;
}

export function PythonLab({
  socket,
  meetingId,
  isAdmin,
  sharedCode,
  expanded,
  onToggleExpand,
  onClose,
  hasNewTeacherCode,
  onSeenTeacherCode,
}: PythonLabProps) {
  const storageKey = `classmate_py_${meetingId}`;
  const [activeTab, setActiveTab] = useState<'workspace' | 'teacher'>('workspace');
  const [code, setCode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved && saved.trim().length > 0) return saved;
    } catch {
      // ignore storage errors
    }
    return PYTHON_EXAMPLES[0].code;
  });

  const [exampleTitle, setExampleTitle] = useState(sharedCode.title || 'Python Example');
  const [liveSync, setLiveSync] = useState(false);
  const [justShared, setJustShared] = useState(false);
  const [justCopied, setJustCopied] = useState(false);

  // Console state
  const [outputLines, setOutputLines] = useState<OutputLine[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [awaitingInput, setAwaitingInput] = useState<{ prompt: string } | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);

  const editorContainerRef = useRef<HTMLDivElement>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  const consoleEndRef = useRef<HTMLDivElement>(null);
  const inputFieldRef = useRef<HTMLInputElement>(null);
  const runIdRef = useRef<string>('');
  const rawOutputRef = useRef<string>('');
  const liveDebounceRef = useRef<number | null>(null);

  const codeRef = useRef(code);
  codeRef.current = code;

  // Save student workspace to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, code);
    } catch {
      // ignore
    }
  }, [code, storageKey]);

  // Auto-scroll console when output updates
  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [outputLines, awaitingInput]);

  // Focus inline stdin field when program asks for input()
  useEffect(() => {
    if (awaitingInput) {
      window.setTimeout(() => inputFieldRef.current?.focus(), 20);
    }
  }, [awaitingInput]);

  // Listen for Python execution events on Socket.IO
  useEffect(() => {
    if (!socket) return;

    const onStdout = (payload: { runId: string; chunk: string }) => {
      if (payload.runId !== runIdRef.current) return;
      rawOutputRef.current += payload.chunk;
      setOutputLines((prev) => [...prev, { kind: 'stdout', text: payload.chunk }]);
    };

    const onStderr = (payload: { runId: string; chunk: string }) => {
      if (payload.runId !== runIdRef.current) return;
      rawOutputRef.current += payload.chunk;
      setOutputLines((prev) => [...prev, { kind: 'stderr', text: payload.chunk }]);
    };

    const onInputReq = (payload: { runId: string; prompt: string }) => {
      if (payload.runId !== runIdRef.current) return;
      setAwaitingInput({ prompt: payload.prompt || '' });
    };

    const onExit = (payload: {
      runId: string;
      code: number | null;
      timedOut: boolean;
      stopped: boolean;
      durationMs: number;
    }) => {
      if (payload.runId !== runIdRef.current) return;
      setIsRunning(false);
      setAwaitingInput(null);
      setLastDurationMs(payload.durationMs);

      let statusNote = '';
      if (payload.timedOut) {
        statusNote = 'Program stopped after 30s timeout (possible infinite loop).';
      } else if (payload.stopped) {
        statusNote = 'Program stopped.';
      } else if (payload.code === 0) {
        statusNote = `Finished successfully (${(payload.durationMs / 1000).toFixed(2)}s).`;
      } else {
        statusNote = `Exited with error (code ${payload.code ?? 1}).`;
      }
      setOutputLines((prev) => [...prev, { kind: 'system', text: statusNote }]);

      // If teacher has Live Broadcast enabled, push the latest output
      if (isAdmin && liveSync) {
        socket.emit('code:live-update', {
          code: codeRef.current,
          title: exampleTitle,
          lastOutput: rawOutputRef.current.slice(-8000),
          liveSync: true,
        });
      }
    };

    socket.on('python:stdout', onStdout);
    socket.on('python:stderr', onStderr);
    socket.on('python:input_request', onInputReq);
    socket.on('python:exit', onExit);

    return () => {
      socket.off('python:stdout', onStdout);
      socket.off('python:stderr', onStderr);
      socket.off('python:input_request', onInputReq);
      socket.off('python:exit', onExit);
    };
  }, [socket, isAdmin, liveSync, exampleTitle]);

  const handleRunCode = useCallback(
    (sourceToRun?: string) => {
      if (!socket) {
        setOutputLines([{ kind: 'stderr', text: 'Not connected to classroom server yet.' }]);
        return;
      }
      const targetCode =
        sourceToRun !== undefined
          ? sourceToRun
          : activeTab === 'teacher' && !isAdmin
            ? sharedCode.code
            : codeRef.current;

      const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      runIdRef.current = runId;
      rawOutputRef.current = '';
      setOutputLines([]);
      setAwaitingInput(null);
      setInputValue('');
      setLastDurationMs(null);
      setIsRunning(true);
      socket.emit('python:run', { code: targetCode, runId });
    },
    [socket, activeTab, isAdmin, sharedCode.code]
  );

  const handleStopCode = () => {
    if (!socket) return;
    socket.emit('python:stop');
    setAwaitingInput(null);
  };

  // Mount CodeMirror 6 when editing own workspace
  useEffect(() => {
    if (activeTab !== 'workspace' && !isAdmin) return;
    const parent = editorContainerRef.current;
    if (!parent) return;

    const runShortcut = keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          handleRunCode(codeRef.current);
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: codeRef.current,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        history(),
        bracketMatching(),
        indentOnInput(),
        indentUnit.of('    '),
        python(),
        syntaxHighlighting(pyHighlight),
        cmDarkTheme,
        runShortcut,
        keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const nextVal = update.state.doc.toString();
            setCode(nextVal);
            if (isAdmin && liveSync && socket) {
              if (liveDebounceRef.current) window.clearTimeout(liveDebounceRef.current);
              liveDebounceRef.current = window.setTimeout(() => {
                socket.emit('code:live-update', {
                  code: nextVal,
                  title: exampleTitle,
                  liveSync: true,
                });
              }, 250);
            }
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    editorViewRef.current = view;

    return () => {
      view.destroy();
      editorViewRef.current = null;
    };
    // Re-create only when switching tab back to editable workspace
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isAdmin]);

  // Keep liveSync emission up-to-date when teacher types
  const syncEditorContent = (nextCode: string) => {
    setCode(nextCode);
    const view = editorViewRef.current;
    if (view && view.state.doc.toString() !== nextCode) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: nextCode },
      });
    }
    if (isAdmin && liveSync && socket) {
      socket.emit('code:live-update', { code: nextCode, title: exampleTitle, liveSync: true });
    }
  };

  const handleFormat = () => {
    const formatted = formatPythonCode(codeRef.current);
    syncEditorContent(formatted);
  };

  const handleClearEditor = () => {
    syncEditorContent('');
    setOutputLines([]);
    setAwaitingInput(null);
  };

  const handleSubmitInput = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !awaitingInput) return;
    const val = inputValue;
    setOutputLines((prev) => [...prev, { kind: 'stdin', text: `${val}\n` }]);
    rawOutputRef.current += `${val}\n`;
    setInputValue('');
    setAwaitingInput(null);
    socket.emit('python:stdin', { line: val });
  };

  const handleShareWithClass = () => {
    if (!socket || !isAdmin) return;
    socket.emit('code:share', {
      code: codeRef.current,
      title: exampleTitle.trim() || "Teacher's Example",
      lastOutput: rawOutputRef.current.slice(-8000),
      liveSync,
    });
    setJustShared(true);
    window.setTimeout(() => setJustShared(false), 2000);
  };

  const handleToggleLiveSync = () => {
    if (!socket || !isAdmin) return;
    const next = !liveSync;
    setLiveSync(next);
    socket.emit('code:live-update', {
      code: codeRef.current,
      title: exampleTitle.trim() || "Teacher's Example",
      lastOutput: rawOutputRef.current.slice(-8000),
      liveSync: next,
    });
  };

  const handleResetShared = () => {
    if (!socket || !isAdmin) return;
    setLiveSync(false);
    socket.emit('code:reset');
  };

  const handleCopyTeacherCode = () => {
    if (!sharedCode.code) return;
    setActiveTab('workspace');
    window.setTimeout(() => {
      syncEditorContent(sharedCode.code);
    }, 30);
    setJustCopied(true);
    window.setTimeout(() => setJustCopied(false), 2000);
  };

  return (
    <section
      aria-label="Python Code Lab"
      className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0F172A] text-slate-100 shadow-xl"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#141C2F] px-3 py-2">
        <div className="flex items-center gap-2">
          <TerminalSquare className="h-4.5 w-4.5 text-[#60A5FA]" />
          <span className="text-sm font-bold text-white">Python Lab</span>

          {/* Tabs for Students */}
          {!isAdmin && (
            <div className="ml-1 flex rounded-lg bg-black/30 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('workspace')}
                aria-pressed={activeTab === 'workspace'}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  activeTab === 'workspace'
                    ? 'bg-[#1A73E8] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                My Workspace
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('teacher');
                  onSeenTeacherCode();
                }}
                aria-pressed={activeTab === 'teacher'}
                className={`relative rounded-md px-2.5 py-1 transition-colors ${
                  activeTab === 'teacher'
                    ? 'bg-[#1A73E8] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Teacher&apos;s Example
                {hasNewTeacherCode && activeTab !== 'teacher' && (
                  <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#34A853] ring-2 ring-[#141C2F]" />
                )}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={expanded ? 'Exit expanded code view' : 'Expand Python Lab'}
            title={expanded ? 'Split view' : 'Expand'}
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white sm:flex"
          >
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Python Lab"
            title="Close Python Lab"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Editor Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1120] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {isRunning ? (
            <button
              type="button"
              onClick={handleStopCode}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#D93025] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#B3261E]"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleRunCode()}
              title="Run Python code (Ctrl+Enter)"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#1E8E3E] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#177833]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Run
            </button>
          )}

          {(activeTab === 'workspace' || isAdmin) && (
            <>
              <button
                type="button"
                onClick={handleFormat}
                title="Format Python code"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                Format
              </button>
              <button
                type="button"
                onClick={handleClearEditor}
                title="Clear code and output"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear
              </button>

              <select
                aria-label="Load Python example program"
                defaultValue=""
                onChange={(e) => {
                  const found = PYTHON_EXAMPLES.find((ex) => ex.id === e.target.value);
                  if (found) {
                    syncEditorContent(found.code);
                    setExampleTitle(found.label);
                  }
                  e.target.value = '';
                }}
                className="min-h-[34px] rounded-lg border border-white/10 bg-[#141C2F] px-2 text-xs font-medium text-slate-200 focus:border-[#60A5FA] focus:outline-none"
              >
                <option value="" disabled>
                  Examples…
                </option>
                {PYTHON_EXAMPLES.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {!isAdmin && activeTab === 'teacher' && sharedCode.visible && (
            <button
              type="button"
              onClick={handleCopyTeacherCode}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#1A73E8] px-3 text-xs font-semibold text-white hover:bg-[#1557B0]"
            >
              {justCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {justCopied ? 'Copied!' : 'Copy to My Workspace'}
            </button>
          )}
        </div>

        {/* Teacher Sharing Controls */}
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleShareWithClass}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#1A73E8] px-3 text-xs font-semibold text-white hover:bg-[#1557B0]"
            >
              {justShared ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
              {justShared ? 'Shared!' : 'Share with Class'}
            </button>
            <button
              type="button"
              onClick={handleToggleLiveSync}
              aria-pressed={liveSync}
              title="Stream your typing live to students' Teacher Example tab"
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                liveSync
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Radio className={`h-3.5 w-3.5 ${liveSync ? 'animate-pulse' : ''}`} />
              Live
            </button>
            {sharedCode.visible && (
              <button
                type="button"
                onClick={handleResetShared}
                title="Clear shared example from students"
                aria-label="Reset shared example"
                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-red-500/20 hover:text-red-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Editor Area */}
      <div className="relative min-h-[190px] flex-1 overflow-hidden">
        {!isAdmin && activeTab === 'teacher' ? (
          sharedCode.visible && sharedCode.code ? (
            <div className="cm-scroll-dark flex h-full flex-col overflow-auto bg-[#0F172A]">
              <div className="flex items-center justify-between border-b border-white/10 bg-[#141C2F]/60 px-4 py-1.5 text-[11px] text-slate-400">
                <span>
                  <strong className="text-slate-200">{sharedCode.title}</strong>
                  {sharedCode.liveSync && (
                    <span className="ml-2 inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      LIVE
                    </span>
                  )}
                </span>
                <span>Read-only • Copy to edit</span>
              </div>
              <pre className="flex-1 p-4 font-mono text-[13.5px] leading-relaxed text-slate-200 whitespace-pre-wrap">
                {sharedCode.code}
              </pre>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-400">
              <TerminalSquare className="h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-300">
                No example shared yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                When your teacher shares Python code, it will appear right here automatically.
              </p>
            </div>
          )
        ) : (
          <div ref={editorContainerRef} className="cm-editor-wrapper h-full w-full" />
        )}
      </div>

      {/* Interactive Output Console */}
      <div className="flex h-[38%] min-h-[150px] flex-col border-t border-white/15 bg-[#020617]">
        <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[11px] font-semibold text-slate-400">
          <div className="flex items-center gap-2">
            <span className="uppercase tracking-wider">Output Console</span>
            {isRunning && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-semibold text-blue-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-400" />
                Running
              </span>
            )}
            {!isRunning && lastDurationMs !== null && (
              <span className="text-[10px] font-normal text-slate-500">
                {(lastDurationMs / 1000).toFixed(2)}s
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setOutputLines([])}
            className="text-[11px] text-slate-400 hover:text-white"
          >
            Clear output
          </button>
        </div>

        <div className="cm-scroll-dark flex-1 overflow-auto p-3 font-mono text-[13px] leading-relaxed">
          {outputLines.length === 0 && !awaitingInput ? (
            <p className="text-slate-500">
              Press <span className="font-semibold text-emerald-400">Run</span> (or{' '}
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-slate-300">
                Ctrl+Enter
              </kbd>
              ) to see output here.
            </p>
          ) : (
            <div className="whitespace-pre-wrap break-words">
              {outputLines.map((line, i) => (
                <span
                  key={i}
                  className={
                    line.kind === 'stderr'
                      ? 'text-red-400'
                      : line.kind === 'system'
                        ? 'mt-1.5 block text-[11px] italic text-slate-400'
                        : line.kind === 'stdin'
                          ? 'text-sky-300'
                          : 'text-emerald-300'
                  }
                >
                  {line.text}
                </span>
              ))}
            </div>
          )}

          {/* Live inline input() prompt */}
          {awaitingInput && (
            <form onSubmit={handleSubmitInput} className="mt-1.5 flex items-center gap-2">
              <span className="text-amber-300 font-semibold">&gt;</span>
              <input
                ref={inputFieldRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                }}
                placeholder={awaitingInput.prompt || 'Type input and press Enter…'}
                aria-label={awaitingInput.prompt || 'Program input'}
                className="flex-1 rounded-md border border-sky-500/60 bg-slate-900 px-2.5 py-1 text-sm text-sky-200 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-md bg-[#1A73E8] px-3 py-1 font-sans text-xs font-semibold text-white hover:bg-[#1557B0]"
              >
                Send
              </button>
            </form>
          )}
          <div ref={consoleEndRef} />
        </div>
      </div>
    </section>
  );
}
