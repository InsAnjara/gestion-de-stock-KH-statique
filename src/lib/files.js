// Excel : modèle à télécharger + import avec aperçu des erreurs ; exports CSV.
// xlsx est chargé à la demande (import dynamique) pour alléger le chargement initial.
const loadXlsx = () => import('xlsx');
import { toast } from '../store';

export function downloadCsv(name, rows) {
  const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
  toast(`Export ${name} généré.`);
}
export async function downloadSheet(name, rows) {
  const XLSX = await loadXlsx();
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Saisie');
  XLSX.writeFile(wb, name + '.xlsx'); toast(`Modèle ${name}.xlsx téléchargé.`);
}
export function readSheet(file, cb) {
  if (!file) return;
  const rd = new FileReader();
  rd.onload = async ev => {
    let rows;
    try {
      const XLSX = await loadXlsx(); const wb = XLSX.read(ev.target.result, { type: 'array' }); rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); }
    catch (err) { return toast('Fichier illisible : ' + err.message); }
    cb(rows.filter(r => r.some(c => String(c).trim() !== '')));
  };
  rd.readAsArrayBuffer(file);
}
// cols = [[clé, début du nom de colonne en minuscules], ...] ; renvoie {out: {CODE: {clé: valeur}}, errors: [...]}
export function parseImport(rows, codes, cols) {
  const [h = [], ...data] = rows, idx = name => h.findIndex(x => String(x).trim().toLowerCase().startsWith(name));
  const ic = idx('code'), out = {}, errors = [];
  if (ic < 0) return { out, errors: ['Colonne « Code » introuvable : utilisez le modèle.'] };
  data.forEach((r, n) => {
    const code = String(r[ic] || '').trim().toUpperCase(), line = n + 2;
    if (!codes.includes(code)) return errors.push(`Ligne ${line} : code ${code || '(vide)'} absent de cette saisie`);
    if (out[code]) return errors.push(`Ligne ${line} : ${code} en double (ligne ignorée)`);
    const vals = {};
    for (const [k, name] of cols) {
      const raw = idx(name) < 0 ? '' : r[idx(name)];
      if (raw === '' || raw == null) { vals[k] = null; continue; }
      const v = Number(String(raw).replace(',', '.'));
      if (!Number.isInteger(v) || v < 0) return errors.push(`Ligne ${line} : « ${raw} » n'est pas un nombre entier positif`);
      vals[k] = v;
    }
    out[code] = vals;
  });
  return { out, errors };
}

// Import générique d'un éditeur de lignes : en-têtes = libellés des colonnes (« Code » pour l'article).
// Renvoie { out: [lignes], err: [messages] } ; aucune ligne n'est validée ici.
export function parseLines(rows, cols, head, codes) {
  const [h = [], ...data] = rows, artC = cols.find(c => c.type === 'art'), out = [], err = [];
  const ix = c => h.findIndex(x => String(x).trim().toLowerCase() === head(c).toLowerCase());
  if (ix(artC) < 0) return { out, err: ['Colonne « Code » introuvable : utilisez le modèle.'] };
  data.forEach((r, n) => {
    const o = {};
    for (const c of cols) {
      let v = r[ix(c)];
      if (c.type === 'art') { v = String(v || '').trim().toUpperCase(); if (!codes.includes(v)) return err.push(`ligne ${n + 2} : code ${v || '(vide)'} non autorisé ici`); }
      else if (!['text', 'date'].includes(c.type)) { v = Number(String(v ?? '').replace(',', '.')) || 0; if (v < 0) return err.push(`ligne ${n + 2} : valeur négative`); }
      o[c.k] = v;
    }
    out.push(o);
  });
  return { out, err };
}
