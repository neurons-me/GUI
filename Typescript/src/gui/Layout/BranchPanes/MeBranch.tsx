// MeBranch.tsx — a branch of the identity tree that IS a .me path (Declarative-Branches.md §8, step 1). The tree is what
// the namespace's kernel returns under the path (read from the monad, disclosure checked); a save is one signed write,
// `me.<path>(value)`, shown before it is sent. Reading, walking, the ▾ select and "+ Add" are BranchLevel's, shared;
// each kind of data keeps its own form and validation (a profile field is not a contact).
//
// Rendering never writes: typing only fills a form or filters the ▾; Save is the write.
import * as React from 'react';
import { alpha } from '@mui/material/styles';
import { Box, Typography } from '@/gui/Atoms';
import BranchLevel, { type BranchAdapter, type ChildSpec, type LevelNode } from './BranchLevel';
import {
  PROFILE_FIELDS, contactHandleError, meAt, meChildren, meExpression, meSegment, meWriteCode, visibilityLine,
  type MeFieldSpec, type MeValue, type MeVisibility,
} from './meTree';

/** What a .me branch needs from the session: a confirmed read and a signed write (createCleakerSession). */
export interface MeBranchSession {
  readConfirmed?<T = unknown>(expression: string): Promise<T | undefined>;
  signAndWrite?<T = unknown>(expression: string, value: T): Promise<unknown>;
}

export type MeBranchKind = 'profile' | 'contacts';

interface WalkProps {
  path: string[];
  onPath: (path: string[]) => void;
  walks?: readonly (readonly string[])[];
  onToggle?: (node: string[]) => void;
  leafOnly?: boolean;
}

/** Each kind: its .me root and who can read it -- declared here, never inferred from the data. */
const KINDS: Record<MeBranchKind, { root: string; visibility: MeVisibility }> = {
  profile: { root: 'profile', visibility: 'public' },
  contacts: { root: 'contacts', visibility: 'public' },
};

export default function MeBranch({ kind, session, namespace, ...walk }: WalkProps & { kind: MeBranchKind; session: MeBranchSession; namespace: string }) {
  const { root, visibility } = KINDS[kind];
  const [value, setValue] = React.useState<MeValue>(undefined);
  const [state, setState] = React.useState<{ phase: 'loading' | 'ok' | 'error'; message?: string }>({ phase: 'loading' });
  const canWrite = typeof session.signAndWrite === 'function';

  const reload = React.useCallback(async () => {
    if (typeof session.readConfirmed !== 'function') { setState({ phase: 'error', message: 'This session cannot read the namespace.' }); return; }
    try {
      setValue(await session.readConfirmed(root));
      setState({ phase: 'ok' });
    } catch (e) {
      setState({ phase: 'error', message: String((e as Error)?.message ?? e) });
    }
  }, [session, root]);
  React.useEffect(() => { void reload(); }, [reload]);

  // one signed write per leaf, then read back what the namespace now holds (never the form's own copy)
  const save = React.useCallback(async (writes: ReadonlyArray<{ path: string[]; value: unknown }>) => {
    for (const w of writes) await session.signAndWrite!(meExpression(w.path), w.value);
    await reload();
  }, [session, reload]);

  const banner = () => (
    <Box data-me-branch={root} data-me-visibility={visibility} sx={(t) => ({ display: 'flex', flexDirection: 'column', gap: 0.25, px: 1.25, py: 0.75, borderRadius: 1, border: '1px solid ' + t.palette.divider })}>
      <Typography variant="caption" data-me-visibility-line="" sx={{ color: 'text.secondary', fontSize: '0.72rem' }}>{visibilityLine(visibility, namespace, root)}</Typography>
      {state.phase === 'loading' ? <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: '0.7rem' }}>Reading {root} from {namespace}…</Typography> : null}
      {state.phase === 'error' ? <Typography variant="caption" data-me-branch-error="" sx={{ color: 'error.main', fontSize: '0.7rem' }}>{state.message}</Typography> : null}
    </Box>
  );

  const adapter: BranchAdapter = kind === 'profile' ? {
    branch: 'profile',
    nodeIdPrefix: 'profile.node',
    // the schema decides the children (name, email, phone): a field not set yet is still there, "Not set"
    children: (at) => (at.length ? [] : PROFILE_FIELDS.map((f): LevelNode => {
      const v = meAt(value, [f.id]);
      const set = v !== undefined && v !== null && String(v).trim() !== '';
      return { id: f.id, label: f.label, icon: f.icon, kind: 'leaf', on: set, status: set ? String(v) : 'Not set' };
    })),
    leaf: (at, close) => {
      const f = PROFILE_FIELDS.find((x) => x.id === at[0]);
      if (!f) return null;
      return <FieldForm key={f.id} spec={f} path={[root, f.id]} current={meAt(value, [f.id])} canWrite={canWrite} onClose={close}
        onSave={(v) => save([{ path: [root, f.id], value: v }])} />;
    },
    banner,
  } : {
    branch: 'contacts',
    nodeIdPrefix: 'contacts.node',
    children: (at) => (at.length ? [] : meChildren(value).map((c): LevelNode => {
      const name = meAt(c.value, ['name']); const handle = meAt(c.value, ['handle']);
      return { id: c.id, label: typeof name === 'string' && name ? name : c.id, icon: 'person', kind: 'leaf', status: typeof handle === 'string' ? handle : undefined };
    })),
    leaf: (at, close) => {
      const id = at[0];
      const c = meAt(value, [id]);
      return <ContactForm key={id} id={id} current={c} canWrite={canWrite} onCancel={close}
        onSave={(name, handle) => save([{ path: [root, id, 'name'], value: name }, { path: [root, id, 'handle'], value: handle }]).then(close)} />;
    },
    accepts: (at) => (at.length || !canWrite ? [] : [contactSpec(meChildren(value).map((c) => c.id), (id, name, handle) =>
      save([{ path: [root, id, 'name'], value: name }, { path: [root, id, 'handle'], value: handle }]))]),
    banner,
    empty: () => (
      <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.78rem' }}>No contacts in {namespace} yet. + Add creates the first.</Typography>
    ),
  };

  return <BranchLevel adapter={adapter} {...walk} />;
}

function contactSpec(taken: string[], create: (id: string, name: string, handle: string) => Promise<void>): ChildSpec {
  return {
    kind: 'name', noun: 'contact',
    form: (done, cancel, typed) => (
      <ContactForm taken={taken} initialName={typed} canWrite onCancel={cancel} onSave={async (name, handle, id) => { await create(id!, name, handle); done(); }} />
    ),
  };
}

const inputSx = (t: any) => ({ width: '100%', boxSizing: 'border-box', px: 1, py: 0.75, borderRadius: 1, border: '1px solid ' + t.palette.divider, bgcolor: 'transparent',
  color: t.palette.text.primary, font: 'inherit', fontSize: '0.82rem', outline: 'none', '&:focus': { borderColor: t.palette.primary.main } });
const btnSx = (t: any, primary = false) => ({ px: 1.5, py: 0.5, borderRadius: 1, border: '1px solid ' + (primary ? t.palette.primary.main : t.palette.divider), bgcolor: 'transparent',
  color: primary ? t.palette.primary.main : t.palette.text.secondary, font: 'inherit', fontSize: '0.78rem', cursor: 'pointer', '&:disabled': { opacity: 0.45, cursor: 'default' } });

/** The write, in .me syntax, before it is sent. */
function WriteCode({ lines }: { lines: string[] }) {
  return (
    <Box component="pre" data-me-write="" sx={(t) => ({ m: 0, px: 1, py: 0.75, borderRadius: 1, bgcolor: alpha(t.palette.primary.main, 0.06), color: 'text.secondary',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.72rem', whiteSpace: 'pre-wrap', wordBreak: 'break-all' })}>
      {lines.join('\n')}
    </Box>
  );
}

function useSaving() {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(String((e as Error)?.message ?? e)); } finally { setBusy(false); }
  };
  return { busy, error, run };
}

function FieldForm({ spec, path, current, canWrite, onSave, onClose }: { spec: MeFieldSpec; path: string[]; current: MeValue; canWrite: boolean; onSave: (v: string) => Promise<void>; onClose: () => void }) {
  const was = current === undefined || current === null ? '' : String(current);
  const [text, setText] = React.useState(was);
  React.useEffect(() => { setText(was); }, [was]);
  const v = text.trim();
  const invalid = spec.validate?.(v) ?? null;
  const changed = v !== was.trim();
  const { busy, error, run } = useSaving();
  return (
    <Box component="form" data-me-field={path.join('.')} onSubmit={(e: React.FormEvent) => { e.preventDefault(); if (changed && !invalid) void run(() => onSave(v)); }}
      sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>{spec.label}</Typography>
      <Box component="input" autoFocus value={text} disabled={!canWrite} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setText(e.target.value)} sx={inputSx} aria-label={spec.label} />
      {invalid ? <Typography variant="caption" data-me-invalid="" sx={{ color: 'error.main' }}>{invalid}</Typography> : null}
      {changed && !invalid ? <WriteCode lines={[meWriteCode(path, v)]} /> : null}
      {error ? <Typography variant="caption" data-me-save-error="" sx={{ color: 'error.main' }}>{error}</Typography> : null}
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        <Box component="button" type="button" onClick={onClose} sx={(t) => btnSx(t)}>Close</Box>
        <Box component="button" type="submit" disabled={!canWrite || !changed || Boolean(invalid) || busy} sx={(t) => btnSx(t, true)}>{busy ? 'Saving…' : 'Save'}</Box>
      </Box>
    </Box>
  );
}

function ContactForm({ id, current, taken = [], initialName = '', canWrite, onSave, onCancel }: {
  id?: string; current?: MeValue; taken?: string[]; initialName?: string; canWrite: boolean;
  onSave: (name: string, handle: string, id?: string) => Promise<void>; onCancel: () => void;
}) {
  const wasName = String(meAt(current, ['name']) ?? ''); const wasHandle = String(meAt(current, ['handle']) ?? '');
  const [name, setName] = React.useState(id ? wasName : initialName);
  const [handle, setHandle] = React.useState(id ? wasHandle : '');
  const n = name.trim(); const h = handle.trim().toLowerCase();
  const segment = id ?? meSegment(n, taken);
  const handleError = h ? contactHandleError(h) : 'A namespace is required';
  const changed = !id || n !== wasName || h !== wasHandle;
  const ready = Boolean(n) && !handleError && changed;
  const { busy, error, run } = useSaving();
  return (
    <Box component="form" data-me-contact={segment} onSubmit={(e: React.FormEvent) => { e.preventDefault(); if (ready) void run(() => onSave(n, h, segment)); }}
      sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>Name</Typography>
      <Box component="input" autoFocus value={name} disabled={!canWrite} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)} sx={inputSx} aria-label="Name" />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>Namespace</Typography>
      <Box component="input" value={handle} placeholder="ana.cleaker.me" disabled={!canWrite} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHandle(e.target.value)} sx={inputSx} aria-label="Namespace" />
      {h && handleError ? <Typography variant="caption" data-me-invalid="" sx={{ color: 'error.main' }}>{handleError}</Typography> : null}
      {ready ? <WriteCode lines={[meWriteCode(['contacts', segment, 'name'], n), meWriteCode(['contacts', segment, 'handle'], h)]} /> : null}
      {error ? <Typography variant="caption" data-me-save-error="" sx={{ color: 'error.main' }}>{error}</Typography> : null}
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        <Box component="button" type="button" onClick={onCancel} sx={(t) => btnSx(t)}>{id ? 'Close' : 'Cancel'}</Box>
        <Box component="button" type="submit" disabled={!canWrite || !ready || busy} sx={(t) => btnSx(t, true)}>{busy ? 'Saving…' : 'Save'}</Box>
      </Box>
    </Box>
  );
}
