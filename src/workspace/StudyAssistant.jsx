import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ExternalLink, Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getWorkspaceFileBlob } from './deviceFolder';
import { workspaceFileType } from './storage';

const actions = [
  ['explain', 'Explain text'],
  ['summary', 'Summarize'],
  ['questions', 'Interview questions'],
  ['flashcards', 'Flashcards'],
  ['mock', 'Mock interview'],
  ['evaluate', 'Check understanding'],
];

function encodeFile(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the attachment.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(blob);
  });
}

async function getSource(resource, selection, notebook, subjects) {
  let context = selection?.text ? (selection.page ? 'PDF page ' + selection.page + ': ' : 'Selection: ') + selection.text : '';
  if (notebook?.plainText && notebook.id !== resource?.id) context += '\nNotebook: ' + notebook.plainText;
  if (!resource) return { context };
  if (resource.kind === 'note') return { context: context + '\nNotebook: ' + (resource.plainText || '') };
  if (resource.kind === 'link') return { context };
  const blob = await getWorkspaceFileBlob(resource, subjects);
  if (!blob) throw new Error('The source file is missing from your local space on this device.');
  const type = workspaceFileType(resource);
  if (type === 'text') return { context: context + '\n' + await blob.slice(0, 150000).text() };
  if (type === 'docx') {
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ arrayBuffer: await blob.arrayBuffer() });
    return { context: context + '\n' + result.value };
  }
  if (type !== 'image' && type !== 'pdf') throw new Error('Use a PDF, image, notebook, or text document as assistant context.');
  if (blob.size > 12 * 1024 * 1024) {
    if (selection?.text) return { context };
    throw new Error('The assistant can attach up to 12 MB. For a larger PDF, select the relevant text first.');
  }
  let mime = 'application/pdf';
  if (type === 'image') {
    const extension = resource.name.split('.').at(-1).toLowerCase();
    mime = /^image\/(png|jpeg|webp|gif)$/.test(blob.type) ? blob.type : 'image/' + (extension === 'jpg' ? 'jpeg' : extension);
    if (!/^image\/(png|jpeg|webp|gif)$/.test(mime)) throw new Error('Assistant image inputs support PNG, JPEG, WebP, and GIF.');
  }
  return { context, attachment: { mime, name: resource.name, data: await encodeFile(blob) } };
}

export default function StudyAssistant({ hidden, switchTool, resource, notebook, subjects, selection, clearSelection, topic }) {
  const [availability, setAvailability] = useState(null);
  const [include, setInclude] = useState(true);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [mockInterview, setMockInterview] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const log = useRef(null);
  const inputRef = useRef(null);
  const pending = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/study-assistant', { signal: controller.signal })
      .then((response) => response.json())
      .then((value) => setAvailability(Boolean(value.enabled)))
      .catch(() => { if (!controller.signal.aborted) setAvailability(false); });
    return () => { controller.abort(); pending.current?.abort(); };
  }, []);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, busy]);

  async function ask(action) {
    const question = input.trim();
    if (busy || !availability || (action === 'ask' && !question)) return;
    if (action === 'evaluate' && !question && !(include && selection?.text)) {
      setError('Write or select your explanation first.');
      inputRef.current?.focus();
      return;
    }
    const heading = actions.find(([id]) => id === action)?.[1];
    const visible = question || heading;
    const previous = messages.slice(-8);
    const controller = new AbortController();
    pending.current = controller;
    setError('');
    setBusy(true);
    try {
      const source = include ? await getSource(resource, selection, notebook, subjects) : {};
      const headers = { 'Content-Type': 'application/json' };
      if (supabase) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          headers.Authorization = `Bearer ${session.access_token}`;
        }
      }
      const response = await fetch('/api/study-assistant', {
        method: 'POST', headers, signal: controller.signal,
        body: JSON.stringify({
          action: action === 'ask' && mockInterview ? 'mock' : action,
          question, topic, ...source, history: previous,
        }),
      });
      const raw = await response.text();
      let result = {};
      try {
        result = raw ? JSON.parse(raw) : {};
      } catch {
        result = {
          error: response.status === 413
            ? 'This attachment exceeds the deployed server payload limit. Select the relevant text on the page instead.'
            : 'The assistant could not answer.',
        };
      }
      if (!response.ok) throw new Error(result.error || 'The assistant could not answer.');
      if (action !== 'ask') setMockInterview(action === 'mock');
      setMessages((current) => [...current, { role: 'user', text: visible }, { role: 'assistant', text: result.answer }]);
      setInput('');
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message || 'The assistant could not answer.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="focus-ai" aria-label="AI Study Assistant" hidden={hidden}>
      <div className="focus-panel-heading">
        <h2 tabIndex={-1} data-study-tool-heading><Sparkles size={16} /> AI Study Assistant</h2>
        <div className="focus-icon-group">
          {messages.length > 0 && <button type="button" className="focus-small-button" disabled={busy} onClick={() => { setMessages([]); setMockInterview(false); }}>Clear</button>}
          <a className="focus-icon" aria-label="Open ChatGPT in a new tab" title="Open ChatGPT" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /></a>
          {switchTool}
        </div>
      </div>
      <div className="focus-ai-context">
        <span title={topic}>{topic || 'General study'}</span>
        {mockInterview && <button type="button" className="focus-small-button justify-self-start" onClick={() => setMockInterview(false)}>End mock interview</button>}
        <label>
          <input type="checkbox" checked={include} onChange={(event) => setInclude(event.target.checked)} disabled={busy} />
          Include current study material
        </label>
        {selection?.text && include && <div className="flex items-start gap-1">
          <p className="focus-selection-preview flex-1">Selected: {selection.text}</p>
          <button type="button" className="focus-small-button" onClick={clearSelection}>Clear selection</button>
        </div>}
      </div>
      <div className="focus-ai-log" ref={log} role="log" aria-label="Study conversation">
        {availability === false && <div className="focus-ai-empty">
          <strong>Connect the OpenAI API</strong>
          <p>Set <code>OPENAI_API_KEY</code> on the local server to use this panel.</p>
        </div>}
        {availability && !messages.length && !busy && <p className="focus-ai-empty">Ask a question about your open resource or choose a study action.</p>}
        {messages.map((message, index) => (
          <div key={index} className="focus-ai-message" data-role={message.role}>
            <strong>{message.role === 'user' ? 'You' : 'Study Assistant'}</strong>
            <p>{message.text}</p>
          </div>
        ))}
        {busy && <p className="focus-ai-empty" role="status">Preparing an answer…</p>}
      </div>
      <div className="focus-ai-bottom">
        <div className="focus-ai-actions">
          {actions.map(([id, label]) => (
            <button key={id} type="button" className="focus-small-button" disabled={!availability || busy} onClick={() => ask(id)}>{label}</button>
          ))}
        </div>
        {error && <p className="text-xs text-ui-danger-ink" role="alert">{error}</p>}
        <form onSubmit={(event) => { event.preventDefault(); ask('ask'); }} className="focus-ai-form">
          <textarea ref={inputRef} aria-label="Ask the study assistant" className="surface-input min-w-0 flex-1 px-2 py-1.5" rows={2} placeholder="Ask a question…" value={input} maxLength={5000} onChange={(event) => setInput(event.target.value)} disabled={!availability || busy} />
          <button type="submit" className="btn-primary h-9 w-9 shrink-0" aria-label="Send question" disabled={!availability || busy || !input.trim()}><ArrowUp size={16} /></button>
        </form>
        {availability && <p className="text-[11px] text-ui-muted">Questions and included material are sent to OpenAI.</p>}
      </div>
    </section>
  );
}
