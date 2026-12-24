// Quem recebeu o link do checkout há mais de 5 h e não pagou. Dados cifrados; a senha abre no navegador.
const $ = (s) => document.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const GUARDA = 'meds-moonshop-senha', ENVIADAS = 'retomada-moonshop-enviadas';
let D = null, senhaAtual = '', filtro = 'falta', plat = 'todas';
let enviadas = new Set(JSON.parse(localStorage.getItem(ENVIADAS) || '[]'));

const baixar = async () => { const r = await fetch('dados.json?t=' + Date.now(), {cache: 'no-store'}); if (!r.ok) throw new Error('rede'); return r.json(); };
const decifrar = async (p, senha) => {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  const chave = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64(p.salt), iterations: p.iter, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(p.iv)}, chave, b64(p.ct))));
};
const dataHora = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + ' às ' + s.slice(11, 16);
const fone = (f) => { const n = String(f).replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return /^\d{10,11}$/.test(n) ? `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}` : f; };
const horas = (s) => (Date.now() - new Date(s + ':00-03:00').getTime()) / 36e5;
const ha = (h) => (h < 24 ? 'há ' + Math.round(h) + ' h' : 'há ' + Math.floor(h / 24) + ' dia' + (h >= 48 ? 's' : '') + (Math.round(h % 24) ? ' e ' + Math.round(h % 24) + ' h' : ''));
const marcar = (id, sim) => { if (sim) enviadas.add(id); else enviadas.delete(id); localStorage.setItem(ENVIADAS, JSON.stringify([...enviadas])); desenhar(); };

const FILTROS = {falta: ['Falta enviar', (p) => !enviadas.has(p.fone)], todas: ['Todas', () => true]};
function desenhar() {
  const base = D.pessoas.filter((p) => horas(p.link) >= 5);
  $('#seg').replaceChildren(...['falta', 'todas'].map((k) => {
    const b = el('button', '', FILTROS[k][0] + ' (' + base.filter(FILTROS[k][1]).length + ')');
    b.type = 'button'; b.setAttribute('aria-pressed', k === filtro); b.onclick = () => { filtro = k; desenhar(); }; return b;
  }));
  const pls = ['todas', ...new Set(base.map((p) => p.plataforma))];
  $('#seg-pl').replaceChildren(...pls.map((k) => {
    const b = el('button', '', k === 'todas' ? 'Todas as plataformas' : k);
    b.type = 'button'; b.setAttribute('aria-pressed', k === plat); b.onclick = () => { plat = k; desenhar(); }; return b;
  }));
  const dig = $('#busca').value.replace(/\D/g, '');
  const ver = base.filter(FILTROS[filtro][1]).filter((p) => plat === 'todas' || p.plataforma === plat).filter((p) => dig.length < 3 || p.fone.includes(dig));
  const g1 = ver.filter((p) => horas(p.link) < 24), g2 = ver.filter((p) => horas(p.link) >= 24);
  const out = [];
  if (g1.length) out.push(el('h2', 'grupo', 'Entre 5 h e 1 dia (' + g1.length + ')'), ...g1.map(cartao));
  if (g2.length) out.push(el('h2', 'grupo', 'Mais de 1 dia (' + g2.length + ')'), ...g2.map(cartao));
  $('#lista').replaceChildren(...(out.length ? out : [el('p', 'nota', dig ? 'Nenhum número encontrado.' : filtro === 'falta' && base.length ? 'Tudo enviado. 🎉' : 'Ninguém na lista agora.')]));
}
function cartao(p) {
  const c = el('article', 'pes' + (enviadas.has(p.fone) ? ' enviada' : ''));
  const t = el('div', 'pes-t'); t.append(el('h2', '', fone(p.fone)), el('span', 'tempo', ha(horas(p.link))));
  const dl = el('dl');
  [['Plataforma', p.plataforma], ...(p.plano ? [['Plano', p.plano]] : []), ['Recebeu o link', dataHora(p.link)]].forEach(([a, b]) => dl.append(el('dt', '', a), el('dd', '', b)));
  const ac = el('div', 'acoes'), z = el('a', 'zap', 'Abrir no WhatsApp');
  z.href = 'https://wa.me/' + p.fone; z.target = '_blank'; z.rel = 'noopener';
  const cp = el('button', '', 'Copiar número'); cp.type = 'button';
  cp.onclick = async () => { try { await navigator.clipboard.writeText(fone(p.fone)); cp.textContent = 'Copiado!'; } catch { cp.textContent = 'Não copiou'; } setTimeout(() => { cp.textContent = 'Copiar número'; }, 2000); };
  const ja = el('button', '', enviadas.has(p.fone) ? 'Desmarcar' : 'Já enviei'); ja.type = 'button'; ja.onclick = () => marcar(p.fone, !enviadas.has(p.fone));
  ac.append(z, cp, ja); c.append(t, dl, ac); return c;
}
async function entrar(senha, lembrar) {
  $('#entrar').disabled = true; $('#erro').hidden = true;
  const falha = (x) => { $('#erro').textContent = x; $('#erro').hidden = false; $('#entrar').disabled = false; };
  let p; try { p = await baixar(); } catch { return falha('Sem conexão com a página. Tente de novo.'); }
  try { D = await decifrar(p, senha); } catch { localStorage.removeItem(GUARDA); return falha('Senha errada. Tente de novo.'); }
  senhaAtual = senha; if (lembrar) localStorage.setItem(GUARDA, senha); else localStorage.removeItem(GUARDA);
  $('#entrada').hidden = true; $('#app').hidden = false; $('#entrar').disabled = false; pronto();
}
function pronto() { $('#atualizado').textContent = 'Lista atualizada em ' + dataHora(D.gerado) + ' · ' + D.pessoas.length + ' pessoas'; desenhar(); }
$('#form-senha').addEventListener('submit', (e) => { e.preventDefault(); entrar($('#senha').value.trim(), $('#lembrar').checked); });
$('#busca').addEventListener('input', desenhar);
$('#sair').addEventListener('click', () => { localStorage.removeItem(GUARDA); location.reload(); });
setInterval(async () => { if (!D) return; try { const n = await decifrar(await baixar(), senhaAtual); if (n.gerado !== D.gerado) { D = n; pronto(); } else desenhar(); } catch { /* tenta na próxima */ } }, 300000);
const guardada = localStorage.getItem(GUARDA);
if (guardada) { $('#senha').value = guardada; entrar(guardada, true); }
