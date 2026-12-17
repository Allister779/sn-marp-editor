// Pictures stored inside the note.
//
// A picture is a Markdown reference definition at the end of the note:
//     [image-1]: data:image/webp;base64,....
// and slides use it by name:  ![w:800][image-1]   ![bg right:40%][image-1]
// Marp treats reference images exactly like ordinary ones, so the note stays
// a plain Marp deck that renders anywhere. The editor hides the definitions
// (they're long) and puts them back when it saves.

// markdown-it only accepts these data URL types (others are dropped as unsafe)
const DATA_URL = /^data:image\/(?:gif|png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const DEF = /^\[([^\]\n]+)\]:[ \t]*(data:image\/[^\s]+)[ \t]*$/;

/** Split note text into the text the writer sees and the stored pictures. */
export function splitPictures(text) {
  const pictures = [];
  const kept = [];
  for (const line of text.split('\n')) {
    const m = line.match(DEF);
    if (m && DATA_URL.test(m[2])) pictures.push({ name: m[1], url: m[2] });
    else kept.push(line);
  }
  let body = kept.join('\n');
  if (pictures.length) body = body.replace(/\n+$/, '\n');
  return { body, pictures };
}

/** Put the pictures back at the end of the text. */
export function joinPictures(body, pictures) {
  if (!pictures.length) return body;
  const defs = pictures.map((p) => `[${p.name}]: ${p.url}`).join('\n');
  return body.replace(/\s+$/, '') + '\n\n' + defs + '\n';
}

/** Names of pictures the slides refer to, as ![..][name] or ![..][] shortcut forms. */
export function usedNames(body) {
  const used = new Set();
  for (const m of body.matchAll(/!\[([^\]]*)\]\[([^\]]*)\]/g)) used.add((m[2] || m[1]).toLowerCase());
  for (const m of body.matchAll(/!\[([^\]]+)\](?![[(])/g)) used.add(m[1].toLowerCase());
  return used;
}

export function nextName(pictures) {
  let n = 1;
  const taken = new Set(pictures.map((p) => p.name.toLowerCase()));
  while (taken.has(`image-${n}`)) n++;
  return `image-${n}`;
}

export function bytesOf(url) {
  const b64 = url.slice(url.indexOf(',') + 1);
  return Math.floor((b64.length * 3) / 4);
}

export function formatBytes(n) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;
}

/**
 * Turn an image file into a compact data URL.
 * Photos are scaled to at most `maxSide` pixels on the long edge and saved as
 * WebP (or JPEG where WebP isn't available); images with transparency keep
 * it. Small GIFs are kept as they are, so animations still play.
 */
export async function fileToPicture(file, { maxSide = 1920, quality = 0.82 } = {}) {
  if (!file || !/^image\//.test(file.type)) throw new Error(`“${file?.name || 'That file'}” isn't a picture.`);
  if (file.type === 'image/gif' && file.size <= 1.5 * 1048576) {
    return { url: await readAsDataUrl(file), width: null, height: null };
  }
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    try { await img.decode(); } catch { throw new Error(`Couldn't read “${file.name}” as a picture.`); }
    let w = img.naturalWidth || 1600;
    let h = img.naturalHeight || 900;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    const mayHaveAlpha = /png|webp|svg|gif|avif|bmp/.test(file.type) && hasAlpha(ctx, w, h);
    let url = canvas.toDataURL('image/webp', quality);
    if (!url.startsWith('data:image/webp')) {
      url = mayHaveAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality);
    }
    // keep the original if it was already a small, compatible file
    if (DATA_URL.test(`data:${file.type};base64,A`) && scale === 1 && file.size < bytesOf(url)) {
      url = await readAsDataUrl(file);
    }
    return { url, width: w, height: h };
  } finally {
    URL.revokeObjectURL(src);
  }
}

function hasAlpha(ctx, w, h) {
  try {
    const data = ctx.getImageData(0, 0, w, h).data;
    const step = Math.max(4, Math.floor(data.length / 4 / 200000)) * 4;
    for (let i = 3; i < data.length; i += step) if (data[i] < 250) return true;
    return false;
  } catch {
    return true;
  }
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error(`Couldn't read “${file.name}”.`));
    r.readAsDataURL(file);
  });
}
