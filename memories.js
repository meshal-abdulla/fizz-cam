import { shareFile } from './share.js';
const $ = (id) => document.getElementById(id);

// Snaps saved on this phone (IndexedDB). Falls back to this session only.
let dbp;
function db() {
  return (dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('fizzcam', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('snaps', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction('snaps', mode); const out = fn(t.objectStore('snaps')); t.oncomplete = () => res(out?.result); t.onerror = () => rej(t.error); });
}
const mem = [];

export class Memories {
  constructor({ toast }) {
    this.toast = toast; this.urls = [];
    $('mclose').onclick = () => this.close();
    $('vclose').onclick = () => this.closeViewer();
    $('vshare').onclick = () => shareFile(this.cur.file, toast);
    $('vwa').onclick = () => { toast('Pick WhatsApp in the share menu'); shareFile(this.cur.file, toast, 'whatsapp'); };
    $('vdel').onclick = () => this.del();
    $('mgrid').onclick = (e) => { const b = e.target.closest('button'); if (b) this.view(this.list.find((s) => s.id === b.dataset.id)); };
  }
  async add(file) {
    const snap = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), time: Date.now(), file };
    try { await tx('readwrite', (s) => s.put(snap)); } catch (e) { mem.push(snap); }
  }
  async all() {
    try { const r = await tx('readonly', (s) => s.getAll()); return [...(r || []), ...mem].sort((a, b) => b.time - a.time); }
    catch (e) { return [...mem].reverse(); }
  }
  async open() {
    $('memoriesview').hidden = false;
    this.list = await this.all();
    this.urls.forEach(URL.revokeObjectURL); this.urls = [];
    $('mgrid').innerHTML = this.list.length ? this.list.map((s) => {
      const u = URL.createObjectURL(s.file); this.urls.push(u);
      return `<button data-id="${s.id}">${s.file.type.startsWith('video') ? `<video src="${u}#t=0.1" muted playsinline preload="metadata"></video><i>▶</i>` : `<img src="${u}" alt="">`}</button>`;
    }).join('') : '<p class="empty">No memories yet. Take a snap and tap <b>Save</b> to keep it here.</p>';
  }
  close() { $('memoriesview').hidden = true; }
  view(s) {
    if (!s) return; this.cur = s;
    const u = URL.createObjectURL(s.file); this.urls.push(u);
    $('vmedia').innerHTML = s.file.type.startsWith('video') ? `<video src="${u}" autoplay loop playsinline controls></video>` : `<img src="${u}" alt="">`;
    $('viewer').hidden = false;
  }
  closeViewer() { $('viewer').hidden = true; $('vmedia').innerHTML = ''; }
  async del() {
    const id = this.cur.id;
    try { await tx('readwrite', (s) => s.delete(id)); } catch (e) {}
    const i = mem.findIndex((m) => m.id === id); if (i >= 0) mem.splice(i, 1);
    this.closeViewer(); this.toast('Deleted'); this.open();
  }
}
