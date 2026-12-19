import { it, expect } from 'vitest';
import { DeletionService } from '../src/deletions';
import { AttachmentRegistry } from '../src/registry';
import { ReferenceService } from '../src/references';
import { DEFAULT_SETTINGS } from '../src/types';
import { fixture } from './fixture';
it('requires execute confirmation and trashes asset before metadata locally', async () => {
    const f = fixture({ 'a.png': 'x', 'Library/a.md': '---\n_filePath: a.png\nattachment: "[[a.png]]"\n---\n' });
    const registry = new AttachmentRegistry(f.app, { ...DEFAULT_SETTINGS });
    const refs = new ReferenceService(f.app, registry);
    const deletions = new DeletionService(f.app, registry, refs);
    const plan = await deletions.prepare(['a.png'], 'pair');
    expect(f.writes).toHaveLength(0);
    const result = await deletions.execute(plan);
    expect(result.status).toBe('complete');
    expect(f.writes).toEqual(['trash:a.png', 'trash:Library/a.md']);
    expect(f.app.vault.trash).toHaveBeenCalledWith(expect.anything(), false);
});
import { vi } from 'vitest';
import { MarkdownView } from 'obsidian';
async function setup(extra: Record<string, string> = {}, overrides: any = {}) { const f = fixture({ 'a.png': 'image', 'Library/a.md': '---\n_filePath: a.png\nattachment: "[[a.png]]"\n---\nOCR text', ...extra }); const r = new AttachmentRegistry(f.app, { ...DEFAULT_SETTINGS, ...overrides }); const refs = new ReferenceService(f.app, r); const d = new DeletionService(f.app, r, refs); return { ...f, r, refs, d }; }
it('checks reading-view data even when the hidden Markdown editor retains pre-cleanup text', async () => {
    const before = 'Before\n\n![[a.png]]\n\nAfter';
    const f = await setup({ 'note.md': before });
    let staleRead = true;
    const view = Object.assign(new MarkdownView(), {
        file: f.files.get('note.md'), editor: { getValue: () => before },
        getMode: () => 'preview' as const,
        getViewData: () => {
            const text = f.data.get('note.md')!;
            if (text === before || !staleRead) return text;
            staleRead = false;
            return before;
        },
    });
    f.app.workspace.getLeavesOfType = type => type === 'markdown' ? [{ view }] : [];
    const plan = await f.d.prepare(['a.png'], 'pair');
    expect((await f.d.execute(plan)).status).toBe('complete');
    expect(staleRead).toBe(false);
    expect(f.data.get('note.md')).toBe('Before\n\n\n\nAfter');
});
it('deduplicates selection and skips keep/conflict/unknown records in mixed selection', async () => { const f = await setup({ 'b.png': 'image', 'Library/b.md': '---\n_filePath: b.png\nattachment: "[[b.png]]"\nal_keep: true\n---\n' }); const plan = await f.d.prepare(['a.png', 'Library/a.md', 'b.png', 'unmanaged.png'], 'pair'); expect(plan.targets).toHaveLength(1); expect(plan.skipped).toHaveLength(2); expect(plan.targets[0].hasUserBody).toBe(true); await f.d.execute(plan); expect(f.files.has('b.png')).toBe(true); });
it('blocks all protected, missing index and empty selections', async () => { const f = await setup({ 'b.png': 'x', 'n.md': '[[a.png]]' }); expect((await f.d.prepare(['a.png'], 'pair')).changes).toHaveLength(1); expect((await f.d.prepare(['b.png'], 'pair')).skipped[0].reason).toContain('No unique metadata'); expect((await f.d.prepare([], 'pair')).targets).toHaveLength(0); });
it('metadata-only preserves used asset but refuses any incoming index links', async () => { const f = await setup({ 'n.md': '[[a.png]]' }); const plan = await f.d.prepare(['a.png'], 'metadata-only'); await f.d.execute(plan); expect(f.files.has('a.png')).toBe(true); expect(f.files.has('Library/a.md')).toBe(false); const g = await setup({ 'n.md': '[[Library/a.md]]' }); expect((await g.d.prepare(['a.png'], 'metadata-only')).skipped[0].reason).toContain('referenced'); });
it('permits metadata-only cleanup for missing assets and refuses out-of-scope pairs', async () => { const f = await setup(); f.files.delete('a.png'); const p = await f.d.prepare(['Library/a.md'], 'metadata-only'); expect((await f.d.execute(p)).status).toBe('complete'); const g = await setup({}, { indexScope: 'folder' }); expect((await g.d.prepare(['a.png'], 'pair')).targets).toHaveLength(0); });
it('confirmation canceled by not executing makes no writes; consumed and tampered plans abort', async () => { const f = await setup(); const plan = await f.d.prepare(['a.png'], 'pair'); expect(f.writes).toHaveLength(0); const bad = { ...plan, mode: 'metadata-only' as const }; expect((await f.d.execute(bad)).status).toBe('aborted'); expect((await f.d.execute(plan)).status).toBe('complete'); expect((await f.d.execute(plan)).status).toBe('aborted'); });
it('aborts after adding a reference, including fresh YAML property links before cache updates', async () => { for (const next of ['[[a.png]]', '---\nrelated: "[[a.png]]"\n---\n']) {
    const f = await setup({ 'note.md': '' });
    const cache = { links: [], embeds: [] };
    f.app.metadataCache.getFileCache = () => cache;
    const plan = await f.d.prepare(['a.png'], 'pair');
    f.data.set('note.md', next);
    const result = await f.d.execute(plan);
    expect(result.status).toBe('aborted');
    expect(f.app.vault.trash).not.toHaveBeenCalled();
} });
it('aborts changed asset fingerprints even when size and mtime remain same', async () => { const f = await setup(); const p = await f.d.prepare(['a.png'], 'pair'); f.data.set('a.png', 'other'); expect((await f.d.execute(p)).status).toBe('aborted'); expect(f.writes).toHaveLength(0); });
it('aborts changed associations and protection flags after preview', async () => { const f = await setup(); const p = await f.d.prepare(['a.png'], 'pair'); f.data.set('Library/a.md', f.data.get('Library/a.md')!.replace('---\nOCR', 'al_keep: true\n---\nOCR')); expect((await f.d.execute(p)).status).toBe('aborted'); const g = await setup(); const plan = await g.d.prepare(['a.png'], 'pair'); g.files.delete('Library/a.md'); expect((await g.d.execute(plan)).status).toBe('aborted'); });
it('only relevant dirty editors block deletion without saving notes', async () => { const f = await setup({ 'note.md': '[[a.png]]' }); const view = new MarkdownView(); view.file = f.files.get('note.md'); view.editor = { getValue: () => 'unsaved' }; f.app.workspace.getLeavesOfType = type => type === 'markdown' ? [{ view }] : []; expect((await f.d.prepare(['a.png'], 'pair')).skipped[0].reason).toContain('Unsaved'); expect(f.writes).toHaveLength(0); view.editor.getValue = () => '[[a.png]]'; const p = await f.d.prepare(['a.png'], 'pair'); view.editor.getValue = () => 'new unsaved'; expect((await f.d.execute(p)).status).toBe('aborted'); });
it('never trashes the index if asset trash fails and does not automatically retry', async () => { const f = await setup(); const p = await f.d.prepare(['a.png'], 'pair'); f.app.vault.trash.mockRejectedValue(new Error('denied')); const result = await f.d.execute(p); expect(result.status).toBe('aborted'); expect(result.steps).toEqual([expect.objectContaining({ path: 'a.png', status: 'failed' })]); expect(f.app.vault.trash).toHaveBeenCalledTimes(1); expect(f.files.has('Library/a.md')).toBe(true); expect(f.d.logs).toHaveLength(1); });
it('reports partial when index trash fails, preserving missing metadata for recovery', async () => { const f = await setup(); const p = await f.d.prepare(['a.png'], 'pair'); const trash = f.app.vault.trash.getMockImplementation()!; f.app.vault.trash.mockImplementation(async (file: any) => { if (file.extension === 'md')
    throw new Error('index failure'); return trash(file); }); const result = await f.d.execute(p); expect(result.status).toBe('rolled-back'); expect(result.steps.map(s => s.status)).toEqual(['trashed', 'failed']); expect(f.r.state(f.r.records.get('a.png')!)).toBe(null); expect(f.files.has('Library/a.md')).toBe(true); });
it('rechecks each later pair and stops when a new business reference appears mid-batch', async () => { const f = await setup({ 'b.png': 'image', 'Library/b.md': '---\n_filePath: b.png\nattachment: "[[b.png]]"\n---\n', 'note.md': '' }); const p = await f.d.prepare(['a.png', 'b.png'], 'pair'); const trash = f.app.vault.trash.getMockImplementation()!; f.app.vault.trash.mockImplementation(async (file: any) => { await trash(file); if (file.path === 'Library/a.md')
    f.data.set('note.md', '[[b.png]]'); }); const result = await f.d.execute(p); expect(result.status).toBe('rolled-back'); expect(f.files.has('b.png')).toBe(true); expect(f.files.has('Library/b.md')).toBe(true); expect(result.steps).toHaveLength(2); });
it('serializes transactions and refuses concurrent preparation/execution', async () => { const f = await setup(); const p = await f.d.prepare(['a.png'], 'pair'); let release: any; const gate = new Promise<void>(resolve => release = resolve); const original = f.app.vault.trash.getMockImplementation()!; f.app.vault.trash.mockImplementation(async (file: any) => { await gate; await original(file); }); const run = f.d.execute(p); await expect(f.d.prepare(['a.png'], 'pair')).rejects.toThrow('progress'); expect((await f.d.execute(p)).status).toBe('aborted'); release(); await run; });
it('persists original paths and every transaction result outside Vault sources, retaining corrupt logs', async () => { const f = await setup(); const path = '.obsidian/plugins/attachments-library-peng/deletion-log.json'; f.logData.set(path, 'broken json'); const p = await f.d.prepare(['a.png'], 'pair'); await f.d.execute(p); const entries = JSON.parse(f.logData.get(path)!); expect(entries.at(-1).transactionId).toBe(p.token); expect(entries.at(-1).targets[0]).toEqual({ assetPath: 'a.png', indexPath: 'Library/a.md' }); expect(entries.at(-1).steps).toHaveLength(2); expect(entries.at(-1).recoveryDirectory).toBe('.trash'); expect([...f.logData.keys()].some(k => k.includes('.corrupt-'))).toBe(true); });
it('refuses unlogged deletion and stops after a progress log failure with accurate step status', async () => { const f = await setup(); const p = await f.d.prepare(['a.png'], 'pair'); f.app.vault.adapter.write.mockRejectedValue(new Error('disk full')); const result = await f.d.execute(p); expect(result.status).toBe('aborted'); expect(result.message).toContain('log'); expect(f.app.vault.trash).not.toHaveBeenCalled(); const g = await setup(); const q = await g.d.prepare(['a.png'], 'pair'); const original = g.app.vault.adapter.write.getMockImplementation()!; let writes = 0; g.app.vault.adapter.write.mockImplementation(async (...args: any[]) => { if (++writes > 1)
    throw new Error('disk full'); return original(...args); }); const partial = await g.d.execute(q); expect(partial.status).toBe('rolled-back'); expect(partial.steps).toEqual([expect.objectContaining({ path: 'a.png', status: 'trashed' })]); expect(g.files.has('Library/a.md')).toBe(true); });
it('stopped plugin cannot prepare or execute a destructive operation', async () => { const f = await setup(); const p = await f.d.prepare(['a.png'], 'pair'); f.d.isActive = () => false; await expect(f.d.prepare(['a.png'], 'pair')).rejects.toThrow('stopped'); expect((await f.d.execute(p)).status).toBe('aborted'); expect(f.writes).toHaveLength(0); });
