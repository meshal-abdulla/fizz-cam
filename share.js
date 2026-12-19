// Sharing: the iPhone share sheet lists WhatsApp, Messages, Save Image, etc.
export function canvasFile(canvas, name = 'fizz') {
  const url = canvas.toDataURL('image/jpeg', 0.92);
  const bin = atob(url.split(',')[1]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], `${name}-${stamp()}.jpg`, { type: 'image/jpeg' });
}
export function blobFile(blob, name = 'fizz') {
  const ext = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('webm') ? 'webm' : 'jpg';
  return new File([blob], `${name}-${stamp()}.${ext}`, { type: blob.type });
}
function stamp() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
export async function shareFile(file, toast, what = 'share') {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; console.warn(e); }
  }
  // Inside a Claude preview: the platform's save (on iPhone this opens the share menu)
  const dl = await window.claude?.use?.('downloads').catch(() => null);
  if (dl) {
    try { await dl.save({ filename: file.name, data: file }); return true; }
    catch (e) { if (e?.code === 'declined') return false; console.warn(e); }
  }
  // Fallback: download the file
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(what === 'whatsapp' ? 'Saved — attach it in WhatsApp' : 'Saved to your downloads');
  return true;
}
