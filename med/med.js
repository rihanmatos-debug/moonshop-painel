// Página de MEDs do atendente. Os dados chegam cifrados; a senha abre no navegador.
const $ = (s) => document.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const GUARDA = 'meds-moonshop-senha', AVISADAS = 'meds-moonshop-avisadas';
let D = null, senhaAtual = '', filtro = 'todas';
let avisadas = new Set(JSON.parse(localStorage.getItem(AVISADAS) || '[]'));

const baixar = async () => {
  const r = await fetch('dados.json?t=' + Date.now(), {cache: 'no-store'});
  if (!r.ok) throw new Error('rede');
  return r.json();
};
const decifrar = async (p, senha) => {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  const chave = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64(p.salt), iterations: p.iter, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(p.iv)}, chave, b64(p.ct))));
};
const dataHora = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) + ' às ' + s.slice(11, 16);
const dinheiro = (v) => (v == null ? '—' : 'R$ ' + Number(v).toFixed(2).replace('.', ','));
const fone = (f) => {
  const n = String(f).replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  return /^\d{10,11}$/.test(n) ? `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}` : f || '—';
};
const texto = (m) => ['🚨 MED aberta', 'Cliente: ' + (m.nome || '—'), 'Celular: ' + fone(m.fone), 'E-mail: ' + (m.email || '—'), 'Pedido: #' + m.pedido, 'Produto: ' + (m.produto || '—'), 'Valor: ' + dinheiro(m.valor), 'Comprou em: ' + (m.comprou ? dataHora(m.comprou) : '—'), 'Situação: ' + m.situacao, 'Vencimento da disputa: ' + dataHora(m.vence)].join('\n');
const marcar = (id, sim) => { if (sim) avisadas.add(id); else avisadas.delete(id); localStorage.setItem(AVISADAS, JSON.stringify([...avisadas])); desenhar(); };

const FILTROS = {todas: ['Todas', () => true], falta: ['Falta avisar', (m) => !avisadas.has(m.pedido)]};
function desenhar() {
  $('#seg').replaceChildren(...['todas', 'falta'].map((k) => {
    const b = el('button', '', FILTROS[k][0] + ' (' + D.meds.filter(FILTROS[k][1]).length + ')');
    b.type = 'button'; b.setAttribute('aria-pressed', k === filtro); b.onclick = () => { filtro = k; desenhar(); };
    return b;
  }));
  const q = $('#busca').value.trim().toLowerCase(), dig = q.replace(/\D/g, '');
  const ver = D.meds.filter(FILTROS[filtro][1]).filter((m) => !q || [m.nome, m.email, '#' + m.pedido].join(' ').toLowerCase().includes(q) || (dig.length > 3 && !/[a-z@#]/.test(q) && String(m.fone).replace(/\D/g, '').includes(dig)));
  $('#lista').replaceChildren(...(ver.length ? ver.map(cartao) : [el('p', 'nota', q ? 'Nenhuma MED encontrada nessa busca.' : filtro === 'falta' && D.meds.length ? 'Tudo avisado.' : 'Nenhuma MED aberta.')]));
}
function cartao(m) {
  const c = el('article', 'med' + (avisadas.has(m.pedido) ? ' avisada' : ''));
  const t = el('div', 'med-t'), h = el('h2', '', m.nome || 'Pedido #' + m.pedido);
  if (m.nova) h.append(el('span', 'chip nova', 'Nova'));
  t.append(h, el('span', '', dinheiro(m.valor)));
  const dl = el('dl');
  [['Celular', fone(m.fone)], ['E-mail', m.email || '—'], ['Pedido', '#' + m.pedido], ['Produto', m.produto || '—'], ['Comprou em', m.comprou ? dataHora(m.comprou) : '—'], ['Situação', m.situacao], ['Vencimento', dataHora(m.vence)]].forEach(([a, b]) => dl.append(el('dt', '', a), el('dd', '', b)));
  const ac = el('div', 'acoes'), cp = el('button', 'copiar', 'Copiar para o Rihan');
  cp.type = 'button';
  cp.onclick = async () => { try { await navigator.clipboard.writeText(texto(m)); cp.textContent = 'Copiado! Cole na conversa'; } catch { cp.textContent = 'Não copiou. Tente de novo'; } setTimeout(() => { cp.textContent = 'Copiar para o Rihan'; }, 2500); };
  const ja = el('button', '', avisadas.has(m.pedido) ? 'Desmarcar' : 'Já avisei');
  ja.type = 'button'; ja.onclick = () => marcar(m.pedido, !avisadas.has(m.pedido));
  ac.append(cp, ja); c.append(t, dl, ac);
  return c;
}
async function entrar(senha, lembrar) {
  $('#entrar').disabled = true; $('#erro').hidden = true;
  const falha = (x) => { $('#erro').textContent = x; $('#erro').hidden = false; $('#entrar').disabled = false; };
  let p;
  try { p = await baixar(); } catch { return falha('Sem conexão com a página. Tente de novo.'); }
  try { D = await decifrar(p, senha); } catch { localStorage.removeItem(GUARDA); return falha('Senha errada. Tente de novo.'); }
  senhaAtual = senha;
  if (lembrar) localStorage.setItem(GUARDA, senha); else localStorage.removeItem(GUARDA);
  $('#entrada').hidden = true; $('#app').hidden = false; $('#entrar').disabled = false;
  pronto();
}
function pronto() { $('#atualizado').textContent = 'Lista atualizada em ' + dataHora(D.gerado); desenhar(); }
$('#form-senha').addEventListener('submit', (e) => { e.preventDefault(); entrar($('#senha').value.trim(), $('#lembrar').checked); });
$('#busca').addEventListener('input', desenhar);
$('#sair').addEventListener('click', () => { localStorage.removeItem(GUARDA); location.reload(); });
// Página deixada aberta: pega a lista nova sozinha a cada 5 min.
setInterval(async () => { if (!D) return; try { const n = await decifrar(await baixar(), senhaAtual); if (n.gerado !== D.gerado) { D = n; pronto(); } } catch { /* tenta na próxima */ } }, 300000);
const guardada = localStorage.getItem(GUARDA);
if (guardada) { $('#senha').value = guardada; entrar(guardada, true); }
