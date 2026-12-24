// Poczta na komputerze: czyta wiadomość zaznaczoną w Apple Mail albo klasycznym Outlooku i otwiera okno odpowiedzi. Nigdy nic nie wysyła.
const { execFile } = require('node:child_process');
const MAX = 38000;
// Dane trafiają do skryptów tylko jako argument lub wejście, nigdy wklejone w kod.
const JXA_READ = `function run() {
  const out = o => JSON.stringify(o), cut = s => String(s || '').slice(0, ${MAX}); let alive = false;
  try { const mail = Application('Mail'); if (mail.running()) { alive = true; const m = (mail.selection() || [])[0]; if (m) return out({ app: 'Apple Mail', id: m.messageId(), subject: m.subject(), from: m.sender(), text: cut(m.content()) }); } } catch (e) { if (/-1743|authori[sz]ed/.test(String(e))) return out({ error: 'zgoda' }); if (alive) return out({ error: 'blad', detail: String(e).slice(0, 200) }); }
  try { const o = Application('Microsoft Outlook'); if (o.running()) { alive = true; const m = (o.selectedObjects() || [])[0]; if (m) return out({ app: 'Outlook', id: '', subject: m.subject(), from: (m.sender() || {}).address || '', text: cut(m.plainTextContent()) }); } } catch (e) { if (/-1743|authori[sz]ed/.test(String(e))) return out({ error: 'zgoda' }); }
  return out({ error: alive ? 'zaznacz' : 'brak' });
}`;
const JXA_REPLY = `function run(argv) {
  const mail = Application('Mail'), m = (mail.selection() || [])[0];
  if (!m || m.messageId() !== argv[0]) return JSON.stringify({ error: 'inna' });
  mail.reply(m, { openingWindow: true, replyToAll: false }); mail.activate(); return JSON.stringify({ ok: true, paste: true });
}`;
const PS_HEAD = `$ErrorActionPreference = 'Stop'; $utf = New-Object System.Text.UTF8Encoding $false; [Console]::OutputEncoding = $utf; [Console]::InputEncoding = $utf
function Out($o) { [Console]::Out.Write((ConvertTo-Json -Compress -InputObject $o)) }
try { $ol = [Runtime.InteropServices.Marshal]::GetActiveObject('Outlook.Application') } catch { Out @{ error = 'brak' }; exit 0 }
`;
const PS_READ = `${PS_HEAD}$m = $null
try { $w = $ol.ActiveWindow(); if ($w -and $w.Class -eq 35) { $m = $w.CurrentItem } else { $x = $ol.ActiveExplorer(); if ($x -and $x.Selection.Count -gt 0) { $m = $x.Selection.Item(1) } } } catch { $m = $null }
if (-not $m -or $m.Class -ne 43) { Out @{ error = 'zaznacz' }; exit 0 }
$from = [string]$m.SenderName; if ([string]$m.SenderEmailAddress -like '*@*') { $from = "$from <$($m.SenderEmailAddress)>" }
$text = [string]$m.Body; if ($text.Length -gt ${MAX}) { $text = $text.Substring(0, ${MAX}) }
Out @{ app = 'Outlook'; id = [string]$m.EntryID; store = [string]$m.Parent.StoreID; subject = [string]$m.Subject; from = $from; text = $text }`;
const PS_REPLY = `${PS_HEAD}$in = [Console]::In.ReadToEnd() | ConvertFrom-Json
try { $m = $ol.Session.GetItemFromID([string]$in.id, [string]$in.store) } catch { Out @{ error = 'inna' }; exit 0 }
$r = $m.Reply(); $r.Display()
try { $r.GetInspector.WordEditor.Range(0, 0).InsertBefore([string]$in.text + [Environment]::NewLine); Out @{ ok = $true } } catch { Out @{ ok = $true; paste = $true } }`;

function start(file, args, input) {
  return new Promise((done, fail) => {
    const p = execFile(file, args, { timeout: 60000, maxBuffer: 4e6, windowsHide: true, encoding: 'utf8' }, (e, out, err) => {
      if (e) return fail(new Error(String(err || e.message).slice(0, 300)));
      try { done(JSON.parse(out.trim())); } catch { fail(new Error('niezrozumiała odpowiedź programu pocztowego')); }
    });
    p.stdin?.on('error', () => {}); p.stdin?.end(input ?? '');
  });
}
const ps = (script, input) => start('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], input);
const jxa = (script, ...args) => start('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script, ...args]);
const SUPPORTED = ['darwin', 'win32'].includes(process.platform);
const read = () => process.platform === 'darwin' ? jxa(JXA_READ) : ps(PS_READ);
const reply = ({ id, store, text }) => process.platform === 'darwin' ? jxa(JXA_REPLY, String(id)) : ps(PS_REPLY, JSON.stringify({ id: String(id), store: String(store ?? ''), text: String(text) }));
module.exports = { SUPPORTED, read, reply, scripts: { JXA_READ, JXA_REPLY, PS_READ, PS_REPLY } };
