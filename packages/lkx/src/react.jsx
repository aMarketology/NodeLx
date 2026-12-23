'use client';
import React, { useEffect, useState } from 'react';

/**
 * <LkxEditor /> — Shared Austin-Web LKX inline editor for Next.js & Astro.
 *
 * Features:
 *   - Inline click-to-edit text on any [data-editable="dot.path"] element
 *   - Duda-style list controls on any [data-lkx-list="array.path"] container
 *     with [data-lkx-item-index="0..n"] children: Add, Move Up, Move Down, Delete
 *   - Floating Austin-Web LKX AdminBar with Save / Discard / Sign Out
 */
export default function LkxEditor({
  page = 'home',
  brand = 'AUSTIN-WEB LKX',
  sessionEndpoint = '/api/admin/session',
  saveEndpoint = '/api/admin/save',
  opsEndpoint = '/api/admin/ops',
  logoutEndpoint = '/api/admin/logout',
}) {
  const [authed, setAuthed] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [changes, setChanges] = useState({});
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(sessionEndpoint)
      .then((r) => r.json())
      .then((d) => {
        if (d?.authenticated) setAuthed(true);
      })
      .catch(() => {});
  }, [sessionEndpoint]);

  const runListOp = async (op) => {
    setBusy(true);
    setStatus('Updating list…');
    try {
      const res = await fetch(opsEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page, ops: [op] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'List update failed');
      window.location.reload();
    } catch (err) {
      setStatus(`Error: ${err.message}`);
      setBusy(false);
    }
  };

  useEffect(() => {
    const cleanups = [];

    // 1. Inline text editing on [data-editable]
    const editableNodes = Array.from(document.querySelectorAll('[data-editable]'));
    editableNodes.forEach((el) => {
      const key = el.getAttribute('data-editable');
      if (!key) return;
      if (editMode) {
        el.contentEditable = 'true';
        el.style.outline = '1.5px dashed rgba(172, 52, 72, 0.55)';
        el.style.outlineOffset = '4px';
        el.style.borderRadius = '4px';
        const onInput = () => {
          setChanges((prev) => ({ ...prev, [key]: el.innerText }));
        };
        el.addEventListener('input', onInput);
        cleanups.push(() => {
          el.removeEventListener('input', onInput);
          el.contentEditable = 'false';
          el.style.outline = '';
          el.style.outlineOffset = '';
        });
      }
    });

    // 2. Duda-style list controls on [data-lkx-list]
    if (editMode) {
      const listContainers = Array.from(document.querySelectorAll('[data-lkx-list]'));
      listContainers.forEach((container) => {
        const listPath = container.getAttribute('data-lkx-list');
        const templateRaw = container.getAttribute('data-lkx-template');
        const items = Array.from(container.querySelectorAll(':scope > [data-lkx-item-index]'));

        items.forEach((itemEl, idx) => {
          const prevPos = itemEl.style.position;
          itemEl.style.position = 'relative';

          const bar = document.createElement('div');
          bar.setAttribute('data-lkx-ui', 'true');
          Object.assign(bar.style, {
            position: 'absolute',
            top: '8px',
            right: '8px',
            display: 'flex',
            gap: '4px',
            zIndex: '40',
            background: '#0f172a',
            padding: '3px 5px',
            borderRadius: '6px',
            boxShadow: '0 4px 12px rgba(15,23,42,0.2)',
          });

          const makeBtn = (label, title, disabled, onClick, danger = false) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = label;
            b.title = title;
            b.disabled = disabled;
            Object.assign(b.style, {
              border: 'none',
              borderRadius: '4px',
              padding: '2px 6px',
              fontSize: '11px',
              fontWeight: '700',
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled ? '0.4' : '1',
              background: danger ? '#b91c1c' : '#1e293b',
              color: '#fff',
            });
            b.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              onClick();
            });
            return b;
          };

          bar.appendChild(
            makeBtn('↑', 'Move up', idx === 0, () =>
              runListOp({ op: 'reorder', path: listPath, fromIndex: idx, toIndex: idx - 1 }),
            ),
          );
          bar.appendChild(
            makeBtn('↓', 'Move down', idx === items.length - 1, () =>
              runListOp({ op: 'reorder', path: listPath, fromIndex: idx, toIndex: idx + 1 }),
            ),
          );
          bar.appendChild(
            makeBtn(
              '✕',
              'Delete item',
              items.length <= 1,
              () => {
                if (window.confirm('Delete this item from the list?')) {
                  runListOp({ op: 'remove', path: listPath, index: idx });
                }
              },
              true,
            ),
          );

          itemEl.appendChild(bar);
          cleanups.push(() => {
            bar.remove();
            itemEl.style.position = prevPos;
          });
        });

        if (templateRaw) {
          const addWrap = document.createElement('div');
          addWrap.setAttribute('data-lkx-ui', 'true');
          Object.assign(addWrap.style, {
            marginTop: '14px',
            display: 'flex',
            justifyContent: 'flex-start',
          });
          const addBtn = document.createElement('button');
          addBtn.type = 'button';
          addBtn.textContent = `+ Add item to ${listPath}`;
          Object.assign(addBtn.style, {
            padding: '7px 14px',
            borderRadius: '8px',
            border: '1.5px dashed #ac3448',
            background: 'rgba(172, 52, 72, 0.08)',
            color: '#ac3448',
            fontWeight: '700',
            fontSize: '13px',
            cursor: 'pointer',
          });
          addBtn.addEventListener('click', () => {
            try {
              const item = JSON.parse(templateRaw);
              runListOp({ op: 'add', path: listPath, item });
            } catch {
              setStatus('Invalid item template');
            }
          });
          addWrap.appendChild(addBtn);
          container.insertAdjacentElement('afterend', addWrap);
          cleanups.push(() => addWrap.remove());
        }
      });
    }

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [editMode, page]);

  if (!authed) return null;

  const pendingCount = Object.keys(changes).length;

  const handleSave = async () => {
    if (pendingCount === 0) return;
    setBusy(true);
    setStatus('Saving…');
    try {
      const res = await fetch(saveEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page, changes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Save failed');
      setChanges({});
      setStatus(data.mode === 'local' ? 'Saved locally!' : 'Saved & committed!');
      setTimeout(() => setStatus(''), 3000);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch(logoutEndpoint, { method: 'POST' });
    setAuthed(false);
    setEditMode(false);
  };

  return (
    <div
      data-lkx-ui="true"
      style={{
        position: 'fixed',
        bottom: '20px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '10px 16px',
        borderRadius: '999px',
        background: '#0f172a',
        color: '#f8fafc',
        fontFamily: 'system-ui, sans-serif',
        fontSize: '13px',
        boxShadow: '0 12px 32px rgba(15, 23, 42, 0.3)',
      }}
    >
      <strong style={{ letterSpacing: '0.08em', fontSize: '11px', color: '#fda4af' }}>{brand}</strong>
      <button
        type="button"
        onClick={() => setEditMode((v) => !v)}
        style={{
          padding: '6px 12px',
          borderRadius: '999px',
          border: 'none',
          cursor: 'pointer',
          fontWeight: 600,
          background: editMode ? '#ac3448' : '#1e293b',
          color: '#fff',
        }}
      >
        {editMode ? 'Editing ON (Text + Lists)' : 'Edit Page'}
      </button>
      {pendingCount > 0 && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={handleSave}
            style={{
              padding: '6px 12px',
              borderRadius: '999px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              background: '#10b981',
              color: '#022c22',
            }}
          >
            {busy ? 'Saving…' : `Save (${pendingCount})`}
          </button>
          <button
            type="button"
            onClick={() => {
              setChanges({});
              window.location.reload();
            }}
            style={{
              padding: '6px 10px',
              borderRadius: '999px',
              border: '1px solid #334155',
              background: 'transparent',
              color: '#cbd5e1',
              cursor: 'pointer',
            }}
          >
            Discard
          </button>
        </>
      )}
      {status && <span style={{ color: '#cbd5e1', fontSize: '12px' }}>{status}</span>}
      <button
        type="button"
        onClick={handleLogout}
        style={{
          padding: '6px 10px',
          borderRadius: '999px',
          border: 'none',
          background: 'transparent',
          color: '#94a3b8',
          cursor: 'pointer',
        }}
      >
        Sign out
      </button>
    </div>
  );
}
