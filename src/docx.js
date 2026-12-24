// Dokumenty Word (.docx) bez serwera: zwykły tekst -> plik do edycji oraz wypełnianie własnych szablonów Worda polami {{nazwa}}.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&amp;/g, '&');
export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const FIELD = /\{\{\s*([^{}]+?)\s*\}\}/g;
export const fieldsOf = text => [...new Set([...text.matchAll(FIELD)].map(m => m[1]))];
export const fillText = (text, values) => text.replace(FIELD, (all, k) => values[k]?.trim() ? values[k].trim() : all);
const run = t => t.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(p => { const b = /^\*\*.+\*\*$/.test(p); return `<w:r>${b ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${esc(b ? p.slice(2, -2) : p)}</w:t></w:r>`; }).join('');
const para = (t, style, extra = '') => `<w:p>${style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>` : ''}${run(t)}</w:p>`;
function table(rows) {
  const cells = rows.map(r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim())), n = Math.max(...cells.map(c => c.length)), w = Math.floor(9000 / n);
  const side = s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${w * n}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(side).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(n)}</w:tblGrid>${cells.map((c, i) => `<w:tr>${c.some(Boolean) ? '' : '<w:trPr><w:trHeight w:val="900"/></w:trPr>'}${Array.from({ length: n }, (_, k) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${para(i || !c[k] ? c[k] ?? '' : `**${c[k]}**`)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${para('')}`;
}
// Zapis: "# Tytuł", "## Nagłówek", "- punkt", "| a | b |" tabela, **pogrubienie**, reszta to akapity.
export function textToDocx(text) {
  const lines = text.replace(/\r/g, '').split('\n'), body = []; let rows = [];
  const flush = () => { if (rows.length) body.push(table(rows)); rows = []; };
  for (const l of lines) {
    if (/^\s*\|.*\|\s*$/.test(l)) { if (!/^[\s|:-]*-[\s|:-]*$/.test(l)) rows.push(l.trim()); continue; }
    flush();
    if (/^# /.test(l)) body.push(para(l.slice(2), 'Title')); else if (/^#{2,} /.test(l)) body.push(para(l.replace(/^#+ /, ''), 'Heading1'));
    else if (/^\s*[-•] /.test(l)) body.push(para(l.replace(/^\s*[-•] /, ''), 'ListParagraph', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>')); else body.push(para(l.trimEnd()));
  }
  flush();
  const style = (id, name, ppr, rpr) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const T = 'application/vnd.openxmlformats-officedocument.wordprocessingml', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006';
  const files = {
    '[Content_Types].xml': `${XML}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${T}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${T}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${T}.numbering+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${XML}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}/numbering" Target="numbering.xml"/></Relationships>`,
    'word/styles.xml': `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="pl-PL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${style('Title', 'Title', '<w:spacing w:after="240"/>', '<w:b/><w:sz w:val="36"/>')}${style('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="26"/>')}${style('ListParagraph', 'List Paragraph', '<w:ind w:left="720"/><w:contextualSpacing/>', '')}</w:styles>`,
    'word/numbering.xml': `${XML}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    'word/document.xml': `${XML}<w:document ${W}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}
// ---- własny szablon Worda
const PART = /^word\/(document|header\d*|footer\d*)\.xml$/, NODE = /(<w:t(?: [^>]*)?>)([^<]*)<\/w:t>/g;
// Word dzieli tekst akapitu na kawałki, więc {{pole}} bywa rozcięte. Sklejam akapit, a wynik wpisuję w pierwszy kawałek.
const eachParagraph = (xml, f) => xml.split(/(?<=<\/w:p>)/).map(f).join('');
export function fillXml(xml, values) {
  return eachParagraph(xml, p => {
    const nodes = [...p.matchAll(NODE)].map(m => ({ at: m.index, len: m[0].length, text: unesc(m[2]) })), whole = nodes.map(n => n.text).join('');
    const hits = [...whole.matchAll(FIELD)].filter(m => values[m[1]]?.trim()); if (!hits.length) return p;
    let pos = 0; for (const n of nodes) { n.from = pos; pos += n.text.length; n.out = ''; }
    for (const n of nodes) for (let i = 0; i < n.text.length; i++) {
      const abs = n.from + i, h = hits.find(m => abs >= m.index && abs < m.index + m[0].length);
      n.out += !h ? n.text[i] : abs === h.index ? values[h[1]].trim() : '';
    }
    let out = '', last = 0;
    for (const n of nodes) { out += p.slice(last, n.at) + n.out.split('\n').map(t => `<w:t xml:space="preserve">${esc(t)}</w:t>`).join('<w:br/>'); last = n.at + n.len; }
    return out + p.slice(last);
  });
}
function open(bytes) { try { const z = unzipSync(bytes); if (z['word/document.xml']) return z; } catch { /* niżej */ } throw new Error('To nie jest dokument Word (.docx).'); }
export function docxFields(bytes) {
  const z = open(bytes), out = new Set();
  for (const k of Object.keys(z)) if (PART.test(k)) eachParagraph(strFromU8(z[k]), p => { fieldsOf([...p.matchAll(NODE)].map(m => unesc(m[2])).join('')).forEach(f => out.add(f)); return p; });
  return [...out];
}
export function docxText(bytes) { return strFromU8(open(bytes)['word/document.xml']).split('</w:p>').map(p => unesc([...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br)(?: [^>]*)?\/>/g)].map(m => m[1] ?? ' ').join(''))).join('\n').replace(/\n{3,}/g, '\n\n').trim(); }
export function fillDocx(bytes, values) { const z = open(bytes); for (const k of Object.keys(z)) if (PART.test(k)) z[k] = strToU8(fillXml(strFromU8(z[k]), values)); return zipSync(z); }
