{
// Painel MoonShop (site próprio). Os dados chegam cifrados em dados.json; a senha abre no navegador.
// ---------- utilidades ----------
const nf = (d) => new Intl.NumberFormat('pt-BR', {minimumFractionDigits: d, maximumFractionDigits: d});
const F2 = nf(2), F1 = nf(1), F0 = nf(0);
const money = (v) => 'R$ ' + F2.format(v), int = (v) => F0.format(v), dec = (v) => F2.format(v), pct = (v) => F1.format(v) + '%';
const num = (v) => (v == null || v === '' ? null : +v);
const mostra = (v, f) => (v == null || Number.isNaN(v) ? '—' : f(v));
const sinal = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '') + f(Math.abs(v));
const dc = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const $ = (s) => document.querySelector(s);
const ESCALA = 20, LIMITE = 25;
const parseCSV = (t) => {
  const o = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const h = t[i];
    if (q) { if (h === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += h; }
    else if (h === '"') q = true; else if (h === ',') { r.push(c); c = ''; }
    else if (h === '\n' || h === '\r') { if (h === '\r' && t[i + 1] === '\n') i++; r.push(c); c = ''; o.push(r); r = []; }
    else c += h;
  }
  if (c || r.length) { r.push(c); o.push(r); }
  const k = o.shift() || [];
  return o.filter((x) => x.length === k.length).map((x) => Object.fromEntries(k.map((n, i) => [n, x[i]])));
};

// ---------- senha e dados ----------
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const abrirDados = async (senha) => {
  const pacote = await (await fetch('dados.json?t=' + Date.now(), {cache: 'no-store'})).json();
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  const chave = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64(pacote.salt), iterations: pacote.iter, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  const claro = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(pacote.iv)}, chave, b64(pacote.ct));
  return JSON.parse(new TextDecoder().decode(claro));
};
const GUARDA = 'painel-moonshop-senha';
let D = null;
const entrar = async (senha, lembrar) => {
  $('#entrar').disabled = true; $('#erro').hidden = true;
  try {
    const bruto = await abrirDados(senha);
    if (lembrar) localStorage.setItem(GUARDA, senha); else localStorage.removeItem(GUARDA);
    D = {gerado: bruto.gerado, img: bruto.img || {}, analises: bruto.analises || []};
    Object.entries(bruto.csv).forEach(([k, t]) => { D[k] = parseCSV(t); });
    $('#entrada').hidden = true; $('#app').hidden = false;
    iniciar();
  } catch (e) { $('#erro').hidden = false; localStorage.removeItem(GUARDA); }
  $('#entrar').disabled = false;
};
$('#form-senha').addEventListener('submit', (ev) => { ev.preventDefault(); entrar($('#senha').value, $('#lembrar').checked); });
$('#sair').addEventListener('click', () => { localStorage.removeItem(GUARDA); location.reload(); });

// ---------- período ----------
const PER = {tipo: 'hoje', de: null, ate: null};
const PM = {analise: 0, adCamp: 'todas', adCpa: 'todas', adVista: 'cards', cMostrar: 'gasto', cOrdem: 'gasto', cAberta: null, janela: 'per', mostrar: 'recentes', ordem: 'gasto', camp: 'per', ck: 'total', aba: 'resumo', funilDia: null};
const diasDisp = () => D.dias.map((r) => r.dia).sort();
const intervalo = () => {
  const Ds = diasDisp(), n = Ds.length; if (!n) return null;
  const ult = Ds[n - 1];
  if (PER.tipo === 'hoje') return [ult, ult];
  if (PER.tipo === 'ontem') return n > 1 ? [Ds[n - 2], Ds[n - 2]] : null;
  if (PER.tipo === 'datas') { let a = PER.de || Ds[0], b = PER.ate || ult; if (a > b) [a, b] = [b, a]; return [a, b]; }
  return [Ds[Math.max(0, n - +PER.tipo)], ult];
};
const noPer = (dia) => { const i = intervalo(); return !!i && dia >= i[0] && dia <= i[1]; };
const anterior = () => {
  const i = intervalo(), Ds = diasDisp(); if (!i) return null;
  const s = Ds.filter((x) => x >= i[0] && x <= i[1]), a = Ds.indexOf(s[0]), k = s.length;
  return k && a - k >= 0 ? [Ds[a - k], Ds[a - 1]] : null;
};
const txtIv = (iv) => (iv[0] === iv[1] ? dc(iv[0]) : dc(iv[0]) + ' a ' + dc(iv[1]));
const completa = (x) => (x ? {...x, custo: x.vendas ? x.gasto / x.vendas : null, roas: x.gasto ? x.receita / x.gasto : null, ticket: x.vendas ? x.receita / x.vendas : null, margem: x.receita ? 100 * x.lucro / x.receita : null} : null);
const somaDias = (iv) => {
  if (!iv) return null;
  const rs = D.dias.filter((r) => r.dia >= iv[0] && r.dia <= iv[1]); if (!rs.length) return null;
  const s = (k) => rs.reduce((t, r) => t + (+r[k] || 0), 0);
  return completa({dias: rs.length, vendas: s('vendas'), receita: s('receita'), gasto: s('gasto'), lucro: s('lucro'), toques: s('toques')});
};
const numeros = () => {
  const iv = intervalo(); if (!iv) return null;
  const ag = D.agora[0], aberto = !!ag && ag.fechado !== 'sim' && iv[1] === ag.dia;
  if (aberto && iv[0] === iv[1]) return {iv, aberto, ag, atual: completa({dias: 1, vendas: +ag.vendas, receita: +ag.receita, gasto: +ag.gasto, lucro: +ag.lucro}), base: completa({vendas: +ag.o_vendas, receita: +ag.o_receita, gasto: +ag.o_gasto, lucro: +ag.o_lucro}), rot: 'vs ontem até a mesma hora'};
  const pv = anterior();
  return {iv, aberto, ag, atual: somaDias(iv), base: pv ? somaDias(pv) : null, rot: pv ? 'vs ' + txtIv(pv) : 'sem período anterior nos dados'};
};
const somaAds = (rows, chave) => {
  const g = new Map();
  rows.forEach((r) => {
    const k = r[chave], x = g.get(k) || {id: k, campanha: r.campanha, gasto: 0, impressoes: 0, cliques: 0, toques: 0, compras: 0, receita: 0};
    ['gasto', 'impressoes', 'cliques', 'toques', 'compras'].forEach((c) => { x[c] += +r[c] || 0; });
    x.receita += +r.receita_meta || 0; g.set(k, x);
  });
  g.forEach((x) => Object.assign(x, {custo_toque: x.toques ? x.gasto / x.toques : null, custo_compra: x.compras ? x.gasto / x.compras : null, roas_meta: x.gasto ? x.receita / x.gasto : null, ctr: x.impressoes ? 100 * x.cliques / x.impressoes : null, cpm: x.impressoes ? 1000 * x.gasto / x.impressoes : null}));
  return g;
};
const adsPer = () => { const iv = intervalo(); return iv ? D.anuncio_dia.filter((r) => r.dia >= iv[0] && r.dia <= iv[1]) : []; };
const imgDe = (u) => (u && D.img[u] ? 'img/' + D.img[u] : '');

// ---------- abas ----------
const ABAS = [['resumo', 'Resumo'], ['analises', 'Análises'], ['anuncios', 'Anúncios'], ['campanhas', 'Campanhas'], ['testes', 'Testes'], ['angulos', 'Ângulos'], ['funil', 'Funil'], ['checkout', 'Checkout'], ['mudancas', 'Mudanças']];
const COM_PERIODO = ['resumo', 'anuncios', 'campanhas'];
const TELAS = {};
const desenha = () => {
  document.querySelectorAll('.abas button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.aba === PM.aba)));
  $('#periodo').hidden = !COM_PERIODO.includes(PM.aba);
  const p = numeros();
  $('#per-txt').textContent = p ? txtIv(p.iv) + (p.atual && p.atual.dias > 1 ? ' · ' + p.atual.dias + ' dias' : '') + (p.aberto ? ' · hoje até ' + (p.ag.hora.split('até as ')[1] || 'agora') : '') : '';
  const m = $('#conteudo'); m.replaceChildren();
  TELAS[PM.aba](m);
};
const vaiPara = (aba) => { PM.aba = aba; desenha(); window.scrollTo({top: 0}); };
const iniciar = () => {
  $('#atualizado').textContent = 'Atualizado em ' + D.gerado;
  $('.abas').replaceChildren(...ABAS.map(([k, t]) => { const b = el('button', null, t); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.aba = k; b.onclick = () => vaiPara(k); return b; }));
  const seg = $('#per-seg');
  seg.replaceChildren(...[['hoje', 'Hoje'], ['ontem', 'Ontem'], ['3', '3 dias'], ['7', '7 dias'], ['14', '14 dias'], ['datas', 'Escolher datas']].map(([v, t]) => {
    const b = el('button', null, t); b.type = 'button'; b.setAttribute('aria-pressed', String(v === PER.tipo));
    b.onclick = () => {
      PER.tipo = v; seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('#per-datas').hidden = v !== 'datas';
      if (v === 'datas') {
        const Ds = diasDisp();
        ['#per-de', '#per-ate'].forEach((s) => { $(s).min = Ds[0]; $(s).max = Ds[Ds.length - 1]; });
        if (!PER.de) { PER.de = Ds[Math.max(0, Ds.length - 7)]; PER.ate = Ds[Ds.length - 1]; }
        $('#per-de').value = PER.de; $('#per-ate').value = PER.ate;
      }
      desenha();
    };
    return b;
  }));
  ['#per-de', '#per-ate'].forEach((s) => $(s).addEventListener('change', () => { PER.de = $('#per-de').value || PER.de; PER.ate = $('#per-ate').value || PER.ate; desenha(); }));
  desenha();
};
const secao = (pai, titulo, sub, botao) => {
  const s = el('section', 'sec'), h = el('div', 'sec-h'), t = el('div');
  t.append(el('h2', null, titulo)); if (sub) t.append(el('p', null, sub)); h.append(t);
  if (botao) { const b = el('button', 'link', botao[0]); b.type = 'button'; b.onclick = () => vaiPara(botao[1]); h.append(b); }
  s.append(h); pai.append(s); return s;
};
// cols: [chave, rótulo, formatação (função de 1 argumento) ou célula (função de 2 argumentos: linha e td)]
const tabela = (cols, rows, opts = {}) => {
  const w = el('div', 'tabw'), t = el('table', opts.cls || ''), th = el('thead'), tr = el('tr');
  cols.forEach(([, rot]) => tr.append(el('th', null, rot))); th.append(tr);
  const tb = el('tbody');
  rows.forEach((r) => {
    const linha = el('tr'); if (opts.linha) opts.linha(r, linha);
    cols.forEach(([k, rot, f]) => {
      const td = el('td'); td.dataset.l = rot;
      if (typeof f === 'function' && f.length === 2) f(r, td); else td.textContent = f ? mostra(num(r[k]), f) : (r[k] || '—');
      linha.append(td);
    });
    tb.append(linha);
  });
  if (!rows.length) { const l = el('tr'), td = el('td', null, opts.vazio || 'Sem dados neste período.'); td.colSpan = cols.length; l.append(td); tb.append(l); }
  t.append(th, tb); w.append(t); return w;
};

// ---------- gráficos (SVG simples) ----------
const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, at, pai) => { const e = document.createElementNS(NS, tag); Object.entries(at).forEach(([k, v]) => e.setAttribute(k, v)); if (pai) pai.append(e); return e; };
const grafico = (pai, tipo) => {
  const box = el('div', 'graf'), svg = sv('svg', {role: 'img'}), tip = el('div', 'tip');
  box.append(svg, tip); pai.append(box);
  const ag = D.agora[0], hoje = ag && ag.fechado !== 'sim' ? ag.dia : null;
  const rows = D.dias.map((r) => ({dia: r.dia, sel: noPer(r.dia), hoje: r.dia === hoje, receita: +r.receita, gasto: +r.gasto, custo: num(r.custo), vendas: +r.vendas, lucro: +r.lucro})).sort((a, b) => (a.dia < b.dia ? -1 : 1));
  svg.setAttribute('aria-label', (tipo === 'custo' ? 'Custo por venda por dia: ' : 'Faturamento e gasto por dia: ') + rows.map((r) => dc(r.dia) + ' ' + (tipo === 'custo' ? mostra(r.custo, money) : money(r.receita) + ' e ' + money(r.gasto))).join('; '));
  const algum = rows.some((r) => r.sel) && !rows.every((r) => r.sel);
  const desenhar = () => {
    svg.replaceChildren();
    const W = Math.max(280, box.clientWidth), H = 240, m = {t: 12, r: tipo === 'custo' ? 82 : 14, b: 26, l: 56};
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const n = rows.length, passo = (W - m.l - m.r) / n, x = (i) => m.l + passo * (i + 0.5);
    const unid = tipo === 'custo' ? 10 : 200;
    const max = tipo === 'custo' ? Math.max(LIMITE * 1.15, ...rows.map((r) => r.custo || 0)) : Math.max(...rows.map((r) => Math.max(r.receita, r.gasto)));
    const topo = Math.ceil(max / unid) * unid, y = (v) => H - m.b - (H - m.t - m.b) * v / topo;
    if (algum) { const s = rows.map((r, i) => (r.sel ? i : -1)).filter((i) => i >= 0); sv('rect', {x: x(s[0]) - passo / 2, y: m.t, width: passo * s.length, height: H - m.t - m.b, rx: 6, fill: 'var(--fg)', opacity: 0.07}, svg); }
    const nt = topo / unid <= 6 ? topo / unid : 4;
    for (let k = 0; k <= nt; k++) { const v = topo * k / nt; sv('line', {x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: 'var(--line)'}, svg); sv('text', {x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end'}, svg).textContent = 'R$ ' + int(v); }
    const cada = Math.max(1, Math.ceil(n * 46 / (W - m.l - m.r)));
    rows.forEach((r, i) => { if ((n - 1 - i) % cada) return; sv('text', {x: x(i), y: H - 6, 'text-anchor': 'middle'}, svg).textContent = r.hoje ? 'hoje' : dc(r.dia); });
    const op = (r) => (!algum || r.sel ? 1 : 0.35);
    if (tipo === 'custo') {
      rows.forEach((r, i) => { if (r.custo == null) return; sv('rect', {x: x(i) - passo * 0.34, y: y(r.custo), width: passo * 0.68, height: Math.max(0, y(0) - y(r.custo)), rx: 4, fill: r.custo > LIMITE ? 'var(--bad)' : 'var(--azul)', opacity: op(r) * (r.hoje ? 0.6 : 1)}, svg); });
      [[LIMITE, 'limite'], [ESCALA, 'escala']].forEach(([v, t]) => { sv('line', {x1: m.l, x2: W - m.r + 4, y1: y(v), y2: y(v), stroke: 'var(--mut)', 'stroke-dasharray': '4 3'}, svg); sv('text', {x: W - m.r + 8, y: y(v) + 4}, svg).textContent = t + ' R$ ' + v; });
    } else {
      [['receita', 'var(--azul)'], ['gasto', 'var(--lar)']].forEach(([k, c]) => {
        sv('path', {d: rows.map((r, i) => (i ? 'L' : 'M') + x(i) + ',' + y(r[k])).join(''), fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round'}, svg);
        rows.forEach((r, i) => sv('circle', {cx: x(i), cy: y(r[k]), r: 3.5, fill: c, opacity: op(r)}, svg));
      });
    }
    const guia = sv('line', {y1: m.t, y2: H - m.b, stroke: 'var(--mut)', opacity: 0}, svg);
    const hit = sv('rect', {x: 0, y: 0, width: W, height: H, fill: 'transparent'}, svg);
    const mover = (ev) => {
      const b = svg.getBoundingClientRect(), px = (ev.clientX - b.left) * W / b.width;
      const i = Math.max(0, Math.min(n - 1, Math.floor((px - m.l) / passo))), r = rows[i];
      guia.setAttribute('x1', x(i)); guia.setAttribute('x2', x(i)); guia.setAttribute('opacity', 0.6);
      tip.replaceChildren(el('b', null, dc(r.dia) + (r.hoje ? ' (até agora)' : '')), el('div', null, 'Faturamento: ' + money(r.receita)), el('div', null, 'Gasto: ' + money(r.gasto)), el('div', null, r.vendas + ' vendas · ' + mostra(r.custo, money) + ' por venda'), el('div', null, 'Lucro depois das taxas: ' + money(r.lucro)));
      tip.style.opacity = 1;
      const xp = x(i) * b.width / W, tw = tip.offsetWidth;
      tip.style.left = (xp + 12 + tw > b.width ? Math.max(0, xp - 12 - tw) : xp + 12) + 'px'; tip.style.top = '8px';
    };
    hit.addEventListener('pointermove', mover); hit.addEventListener('pointerdown', mover);
    hit.addEventListener('pointerleave', () => { tip.style.opacity = 0; guia.setAttribute('opacity', 0); });
  };
  const obs = new ResizeObserver(() => desenhar());
  obs.observe(box);
};

// ---------- CPA (regra: até R$ 20 escala, até R$ 25 fica, acima corta) ----------
const faixaCpa = (v, compras) => (!compras ? 'sem' : v <= ESCALA ? 'ok' : v <= LIMITE ? 'warn' : 'bad');
const cpaTd = (k = 'custo_compra', kc = 'compras') => (r, td) => {
  const v = num(r[k]), c = num(r[kc]) || 0, f = faixaCpa(v, c);
  if (f === 'sem') { td.textContent = '—'; return; }
  td.append(el('span', 'pill ' + f, money(v)));
};
const ORDENS = {gasto: ['Mais gasto', (x) => -(+x.gasto || 0)], cpa: ['Menor R$ por compra', (x) => (+x.compras ? +x.custo_compra : 1e9)], compras: ['Mais compras', (x) => -(+x.compras || 0)], roas: ['Maior ROAS', (x) => -(+x.roas_meta || 0)], ctr: ['Maior CTR', (x) => -(+x.ctr || 0)], toque: ['Toque mais barato', (x) => (+x.custo_toque || 1e9)]};
const ordena = (rows, k) => [...rows].sort((a, b) => ORDENS[k][1](a) - ORDENS[k][1](b) || (+b.gasto || 0) - (+a.gasto || 0));
const metAd = (total) => (total ? new Map(D.metricas.filter((r) => r.janela === 'total').map((r) => [r.id, r])) : somaAds(adsPer(), 'id'));

// ---------- campanhas ----------
const campPer = (total) => {
  if (total) return D.campanhas.filter((r) => r.janela === 'total').map((r) => ({...r})).sort((a, b) => +b.gasto - +a.gasto);
  const info = new Map(D.campanhas.filter((r) => r.janela === 'hoje').map((r) => [r.id, r]));
  return [...somaAds(adsPer(), 'campanha_id').values()].filter((x) => x.gasto > 0).map((x) => { const i = info.get(x.id) || {}; return {...x, situacao: i.situacao || '—', orcamento: num(i.orcamento), tipo: i.tipo, sobre: i.sobre}; }).sort((a, b) => b.gasto - a.gasto);
};
const nomeCamp = (r, td) => {
  td.className = 'cp-n'; td.append(el('b', null, r.campanha));
  if (r.tipo) td.append(el('span', 'tag ' + (r.tipo === 'Teste novo' ? 't-novo' : r.tipo === 'Principal' ? 't-princ' : 't-outro'), r.tipo));
  if (r.sobre) td.append(el('span', 'cp-s', r.sobre));
};
const tabelaCamp = (rows, cheia) => tabela([['campanha', 'Campanha', nomeCamp], ['situacao', 'Situação'], ['orcamento', 'Verba por dia', money], ['gasto', 'Gasto', money], ['toques', 'Toques', int], ...(cheia ? [['custo_toque', 'R$ por toque', money]] : []), ['compras', 'Compras', int], ['custo_compra', 'R$ por compra', money], ['roas_meta', 'ROAS', dec], ['ctr', 'CTR', pct], ...(cheia ? [['cpm', 'CPM', money]] : [])], rows, {cls: 'cards-m', linha: (r, tr) => { if (r.tipo === 'Teste novo') tr.className = 'dest'; }, vazio: 'Nenhuma campanha gastou neste período.'});

// ---------- testes ----------
const testesLados = () => D.testes.map((t) => {
  const lados = D.testes_var.filter((v) => v.teste === t.id).map((v) => ({variante: v.variante, valor: num(v.valor), detalhe: v.detalhe}));
  const com = lados.filter((l) => l.valor != null);
  const lider = com.length && lados.length > 1 ? com.reduce((a, b) => ((t.melhor === 'menor' ? b.valor < a.valor : b.valor > a.valor) ? b : a)).variante : null;
  return {...t, progresso: num(t.progresso), ref_valor: num(t.ref_valor), lados, lider};
});
const fmtT = (t) => (/^R\$/.test(t.metrica) ? money : pct);
const prog = (t) => { const p = el('div', 'prog'), d = el('div'), i = el('i'); i.style.width = Math.min(100, t.progresso || 0) + '%'; d.append(i); p.append(d, el('span', null, t.status === 'Decidido' ? 'decidido' : int(t.progresso || 0) + '% do caminho')); return p; };

// ---------- telas ----------
const ICONES = {receita: 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6', gasto: 'm3 11 18-5v12L3 14v-3zM11.6 16.8a3 3 0 1 1-5.8-1.6', lucro: 'M22 7 13.5 15.5 8.5 10.5 2 17M16 7h6v6', roas: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10', vendas: 'M2 3h2l2.7 12.4a2 2 0 0 0 2 1.6h9.6a2 2 0 0 0 2-1.6L22 7H5.1M8 21h.01M19 21h.01', custo: 'M12 2H2v10l9.3 9.3a1 1 0 0 0 1.4 0l8.6-8.6a1 1 0 0 0 0-1.4ZM7 7h.01', ticket: 'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1ZM16 8H8M16 12H8M13 16H8', margem: 'M21.2 15.9A10 10 0 1 1 8 2.8M22 12A10 10 0 0 0 12 2v10z'};
const icone = (k) => { const s = sv('svg', {viewBox: '0 0 24 24', width: 19, height: 19, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'}); sv('path', {d: ICONES[k]}, s); return s; };
TELAS.resumo = (m) => {
  const p = numeros(); if (!p || !p.atual) { m.append(el('p', 'nota', 'Sem dados para este período.')); return; }
  const x = p.atual, lead = el('p', 'lead'), b = (t) => el('b', null, t);
  const quando = p.iv[0] === p.iv[1] ? (p.aberto ? 'Hoje, ' + p.ag.hora.replace(/^\d\d\/\d\d, /, '') : 'Em ' + txtIv(p.iv)) : 'De ' + txtIv(p.iv);
  lead.append(quando + ', foram ', b(int(x.vendas)), ' vendas e ', b(money(x.receita)), ' de faturamento, com ', b(money(x.gasto)), ' de anúncio. Lucro depois das taxas: ', b(money(x.lucro)), '. Agora há ', b(p.ag.rodando), ' anúncios rodando e ', b(p.ag.reprovados), ' reprovados nas campanhas ligadas.');
  m.append(lead);
  const grade = el('div', 'kpis');
  [['receita', 'Faturamento', money, 1, 'sobe'], ['gasto', 'Gasto com anúncios', money, 1, 'neutro'], ['lucro', 'Lucro depois das taxas', money, 1, 'sobe', 'reais'], ['roas', 'ROAS', dec, 1, 'sobe'], ['vendas', 'Vendas', int, 0, 'sobe'], ['custo', 'Custo por venda', money, 0, 'desce'], ['ticket', 'Ticket médio', money, 0, 'sobe'], ['margem', 'Margem', (v) => int(v) + '%', 0, 'sobe', 'pontos']].forEach(([k, t, f, g, tom, modo]) => {
    const c = el('div', 'kp' + (g ? ' g' : '')), topo = el('div', 'kp-t'), ic = el('span', 'kp-ic');
    ic.append(icone(k)); topo.append(el('span', null, t), ic);
    const a = x[k], bs = p.base ? p.base[k] : null, d = el('div', 'kp-d');
    if (a != null && bs != null) {
      const v = modo ? a - bs : bs ? 100 * (a - bs) / bs : null;
      if (v != null) {
        const igual = Math.abs(v) < 0.5, cor = igual || tom === 'neutro' ? 'neu' : (tom === 'sobe') === (v > 0) ? 'bom' : 'ruim';
        d.append(el('span', 'chip ' + cor, igual ? 'igual' : modo === 'reais' ? sinal(v, money) : modo === 'pontos' ? sinal(v, int) + ' p.p.' : sinal(v, int) + '%'));
      }
    }
    d.append(p.rot);
    c.append(topo, el('div', 'kp-v', mostra(a, f)), d); grade.append(c);
  });
  m.append(grade, el('p', 'nota', 'Vendas e faturamento reais da Centralcart; gasto da Meta. ' + (p.aberto && p.iv[0] === p.iv[1] ? 'A comparação é com ontem até o mesmo horário.' : p.base ? 'A comparação é com o período anterior do mesmo tamanho.' + (p.aberto ? ' Hoje ainda está aberto.' : '') : '')));
  const duas = el('div', 'duas');
  const c1 = el('div', 'caixa'), l1 = el('p', 'leg'); c1.append(el('h2', null, 'Faturamento e gasto por dia'));
  [['var(--azul)', 'Faturamento'], ['var(--lar)', 'Gasto em anúncio']].forEach(([c, t]) => { const s = el('span'), i = el('i'); i.style.background = c; s.append(i, t); l1.append(s); });
  c1.append(l1); grafico(c1, 'linha');
  const c2 = el('div', 'caixa'); c2.append(el('h2', null, 'Custo por venda por dia'), el('p', 'leg', 'Abaixo de R$ 20 dá para escalar; R$ 25 é o limite.')); grafico(c2, 'custo');
  duas.append(c1, c2); m.append(duas);
  const st = secao(m, 'Testes em andamento', 'O que está sendo medido agora e quem está na frente.', ['Ver todos os testes', 'testes']);
  const tl = el('div', 'tr-l');
  testesLados().filter((t) => t.status !== 'Decidido').forEach((t) => {
    const c = el('div', 'tc'), l = t.lados.find((z) => z.variante === t.lider);
    c.append(el('b', null, t.nome), el('span', 'meta', l ? 'Na frente: ' + l.variante + ' (' + fmtT(t)(l.valor) + ')' : 'Ainda sem lado na frente'), prog(t), el('span', 'meta', 'decisão ' + (/^\d/.test(t.decisao) ? t.decisao : 'com mais dados')));
    tl.append(c);
  });
  st.append(tl);
  secao(m, 'Campanhas no período', 'Compras e ROAS são os que a Meta contou.', ['Ver detalhes', 'campanhas']).append(tabelaCamp(campPer(false), false));
  secao(m, 'Dia a dia', 'Os últimos 14 dias; os do período escolhido ficam marcados.').append(tabela([['dia', 'Dia', (r, td) => { td.textContent = dc(r.dia); }], ['vendas', 'Vendas', int], ['receita', 'Faturamento', money], ['gasto', 'Gasto', money], ['lucro', 'Lucro', money], ['custo', 'R$ por venda', money], ['roas', 'ROAS', dec], ['toques', 'Toques', int], ['custo_toque', 'R$ por toque', money], ['ctr', 'CTR', pct], ['cpm', 'CPM', money]], [...D.dias].sort((a, b) => (a.dia < b.dia ? 1 : -1)), {linha: (r, tr) => { if (noPer(r.dia)) tr.className = 'sel'; }}));
};
const SEL = {'Rodando': 'ok', 'Reprovado': 'bad', 'Com erro': 'bad', 'Em revisão': 'warn'};
const leitura = (id) => {
  const r = D.metricas.find((x) => x.id === id && x.janela === '3d'); if (!r) return null;
  const g = +r.gasto, c = +r.compras, ctr = +r.ctr, cu = c ? g / c : null;
  if (!g) return ['Sem gasto em 3 dias', ''];
  if (c >= 4 && cu < 20) return ['Vende por menos de R$ 20', 'ok'];
  if (c >= 4 && cu <= 25) return ['Entre R$ 20 e R$ 25', 'warn'];
  if (c > 0 && cu > 25 && g >= 75) return ['Caro: acima de R$ 25', 'bad'];
  if (c > 0) return ['Vendeu, mas com pouco dado', ''];
  if (g >= 45) return ['Corte: R$ 45 sem venda', 'bad'];
  if (g >= 30 && ctr < 1.2) return ['Sinal fraco', 'warn'];
  return ['Cedo para julgar', ''];
};
const seg2 = (opcoes, atual, ao) => { const s = el('div', 'seg'); opcoes.forEach(([v, t]) => { const b = el('button', null, t); b.type = 'button'; b.setAttribute('aria-pressed', String(v === atual)); b.onclick = () => ao(v); s.append(b); }); return s; };
const sel = (opcoes, atual, ao, rot, id) => { const l = el('label'); l.append(rot + ' '); const s = el('select'); s.id = id; opcoes.forEach(([v, t]) => s.append(new Option(t, v))); s.value = atual; s.onchange = () => ao(s.value); l.append(s); return l; };
TELAS.anuncios = (m) => {
  const ms = metAd(PM.janela === 'total'), g = (r, k) => +((ms.get(r.id) || {})[k]) || 0;
  const camps = [...new Set(D.anuncios.map((r) => r.campanha).filter(Boolean))].sort();
  if (PM.adCamp !== 'todas' && !camps.includes(PM.adCamp)) PM.adCamp = 'todas';
  const bar = el('div', 'barra-f');
  bar.append(seg2([['per', 'Período escolhido acima'], ['total', 'Desde o início']], PM.janela, (v) => { PM.janela = v; desenha(); }),
    sel([['todas', 'Todas'], ...camps.map((c) => [c, c])], PM.adCamp, (v) => { PM.adCamp = v; desenha(); }, 'Campanha', 'sel-camp'),
    sel([['recentes', 'Rodando e desligados no período'], ['rodando', 'Só rodando'], ['desligados', 'Desligados'], ['todos', 'Todos']], PM.mostrar, (v) => { PM.mostrar = v; desenha(); }, 'Mostrar', 'sel-mostrar'),
    sel([['todas', 'Qualquer'], ['ok', 'Até R$ 20'], ['warn', 'R$ 20 a R$ 25'], ['bad', 'Acima de R$ 25'], ['sem', 'Sem compra']], PM.adCpa, (v) => { PM.adCpa = v; desenha(); }, 'R$ por compra', 'sel-cpa'),
    sel(Object.entries(ORDENS).map(([k, v]) => [k, v[0]]), PM.ordem in ORDENS ? PM.ordem : 'gasto', (v) => { PM.ordem = v; desenha(); }, 'Ordenar por', 'sel-ordem'),
    seg2([['cards', 'Cartões'], ['tabela', 'Tabela']], PM.adVista, (v) => { PM.adVista = v; desenha(); }));
  m.append(bar);
  if (PM.adCamp !== 'todas') { const c = el('button', 'filtro', 'Campanha: ' + PM.adCamp + '  ✕'); c.type = 'button'; c.title = 'Tirar o filtro'; c.onclick = () => { PM.adCamp = 'todas'; desenha(); }; m.append(c); }
  const f = {rodando: (r) => r.rodando === 'sim', desligados: (r) => r.rodando !== 'sim', todos: () => true, recentes: (r) => r.rodando === 'sim' || g(r, 'gasto') > 0}[PM.mostrar];
  const base = D.anuncios.filter((r) => f(r) && (PM.adCamp === 'todas' || r.campanha === PM.adCamp) && (PM.adCpa === 'todas' || faixaCpa(g(r, 'custo_compra'), g(r, 'compras')) === PM.adCpa))
    .map((r) => ({...r, ...Object.fromEntries(['gasto', 'compras', 'toques', 'custo_compra', 'custo_toque', 'ctr', 'roas_meta', 'impressoes', 'cpm'].map((k) => [k, (ms.get(r.id) || {})[k]]))}));
  const rows = ordena(base, PM.ordem in ORDENS ? PM.ordem : 'gasto').sort((a, b) => (PM.mostrar === 'recentes' ? (b.rodando === 'sim') - (a.rodando === 'sim') : 0));
  const s = (k) => rows.reduce((t2, r) => t2 + (+r[k] || 0), 0), cs = s('compras');
  m.append(el('p', 'nota', `${rows.length} anúncios: ${money(s('gasto'))} gastos, ${int(s('toques'))} toques, ${int(cs)} compras` + (cs ? ` (${money(s('gasto') / cs)} por compra)` : '') + '. Compras por anúncio são as que a Meta contou. Cores do R$ por compra: verde até R$ 20, amarelo até R$ 25, vermelho acima.'));
  if (!rows.length) { m.append(el('p', 'nota', 'Nenhum anúncio com esses filtros.')); return; }
  if (PM.adVista === 'tabela') {
    const tb = tabela([['nome', 'Anúncio', (r, td) => { td.className = 'cp-n'; td.append(el('b', null, r.nome), el('span', 'cp-s', [r.codigo, r.formato].filter(Boolean).join(' · '))); }], ['campanha', 'Campanha', (r, td) => { const b = el('button', 'link', r.campanha); b.type = 'button'; b.onclick = () => { PM.adCamp = r.campanha; desenha(); }; td.append(b); }], ['status', 'Situação'], ['gasto', 'Gasto', money], ['compras', 'Compras', int], ['custo_compra', 'R$ por compra', cpaTd()], ['toques', 'Toques', int], ['custo_toque', 'R$ por toque', money], ['ctr', 'CTR', pct], ['roas_meta', 'ROAS', dec]], rows, {cls: 'cards-m', linha: (r, tr) => { if (r.rodando !== 'sim') tr.className = 'apag'; }});
    tb.style.marginTop = '12px'; m.append(tb); return;
  }
  const gal = el('div', 'gal'); gal.style.marginTop = '12px';
  rows.forEach((r) => {
    const c = el('article', 'card' + (r.rodando === 'sim' ? '' : ' off')), ft = el('div', 'foto'), src = imgDe(r.imagem);
    if (src) { const i = el('img'); i.src = src; i.alt = r.nome; i.loading = 'lazy'; ft.append(i); }
    ft.append(el('span', 'st ' + (SEL[r.status] || ''), r.status));
    const cb = el('div', 'cb'), mt = el('p', 'meta'); mt.append([r.codigo, r.formato].filter(Boolean).join(' · ') + ' · ');
    const lk = el('button', 'link', r.campanha); lk.type = 'button'; lk.title = 'Ver só os anúncios desta campanha'; lk.onclick = () => { PM.adCamp = r.campanha; desenha(); }; mt.append(lk);
    cb.append(el('h3', null, r.nome), mt);
    const l = r.rodando === 'sim' ? leitura(r.id) : null; if (l) cb.append(el('span', 'selo ' + l[1], l[0]));
    const dl = el('dl', 'nums');
    [['Gasto', 'gasto', money], ['Compras', 'compras', int], ['Toques', 'toques', int], ['R$ por compra', 'custo_compra', null], ['R$ por toque', 'custo_toque', money], ['CTR', 'ctr', pct], ['Impressões', 'impressoes', int], ['CPM', 'cpm', money]].forEach(([t2, k, fm]) => {
      const d = el('div'), dd = el('dd'); if (fm) dd.textContent = mostra(num(r[k]), fm); else cpaTd()(r, dd); d.append(el('dt', null, t2), dd); dl.append(d);
    });
    cb.append(dl); c.append(ft, cb); gal.append(c);
  });
  m.append(gal);
};
TELAS.campanhas = (m) => {
  const total = PM.camp === 'total';
  const bar = el('div', 'barra-f');
  bar.append(seg2([['per', 'Período escolhido acima'], ['total', 'Desde o início']], PM.camp, (v) => { PM.camp = v; PM.cAberta = null; desenha(); }),
    sel([['gasto', 'Com gasto'], ['ligadas', 'Só ligadas'], ['testes', 'Só testes'], ['todas', 'Todas']], PM.cMostrar, (v) => { PM.cMostrar = v; desenha(); }, 'Mostrar', 'sel-cmostrar'),
    sel(Object.entries(ORDENS).map(([k, v]) => [k, v[0]]), PM.cOrdem, (v) => { PM.cOrdem = v; desenha(); }, 'Ordenar por', 'sel-cordem'));
  m.append(bar);
  const hoje = new Map(D.campanhas.filter((r) => r.janela === 'hoje').map((r) => [r.id, r]));
  let rows = campPer(total);
  if (PM.cMostrar !== 'gasto') {
    const tem = new Set(rows.map((r) => r.id));
    hoje.forEach((i, id) => { if (!tem.has(id)) rows.push({id, campanha: i.campanha, situacao: i.situacao, orcamento: num(i.orcamento), tipo: i.tipo, sobre: i.sobre, gasto: 0, compras: 0, toques: 0}); });
  }
  rows = rows.filter({gasto: (r) => +r.gasto > 0, ligadas: (r) => r.situacao === 'Rodando', testes: (r) => /Teste/.test(r.tipo || ''), todas: () => true}[PM.cMostrar]);
  rows = ordena(rows, PM.cOrdem);
  const s = (k) => rows.reduce((t2, r) => t2 + (+r[k] || 0), 0), g = s('gasto'), c = s('compras');
  const kp = el('div', 'kpis-c');
  [['Verba por dia (ligadas)', money(+D.agora[0].orcamento)], ['Gasto', money(g)], ['Compras (Meta)', int(c)], ['R$ por compra', c ? money(g / c) : '—', c ? faixaCpa(g / c, c) : '']].forEach(([t2, v, f]) => { const d = el('div', 'kc'); d.append(el('span', null, t2), el('b', f ? 'cor-' + f : null, v)); kp.append(d); });
  m.append(kp);
  m.append(el('p', 'nota', 'Toque no nome de uma campanha para ver os anúncios dela aqui mesmo. Compras e ROAS são os que a Meta contou.'));
  const ms = metAd(total), ads = (nome) => ordena(D.anuncios.filter((a) => a.campanha === nome && (a.rodando === 'sim' || +((ms.get(a.id) || {}).gasto) > 0)).map((a) => ({...a, ...(ms.get(a.id) || {}), id: a.id})), 'gasto');
  const nomeCl = (r, td) => {
    td.className = 'cp-n'; const b = el('button', 'cp-b'); b.type = 'button'; b.setAttribute('aria-expanded', String(PM.cAberta === r.id));
    b.append(el('span', 'seta', PM.cAberta === r.id ? '▾' : '▸'), el('b', null, r.campanha)); b.onclick = () => { PM.cAberta = PM.cAberta === r.id ? null : r.id; desenha(); };
    td.append(b);
    if (r.tipo) td.append(el('span', 'tag ' + (r.tipo === 'Teste novo' ? 't-novo' : r.tipo === 'Principal' ? 't-princ' : 't-outro'), r.tipo));
    if (r.sobre) td.append(el('span', 'cp-s', r.sobre));
  };
  const cols = [['campanha', 'Campanha', nomeCl], ['situacao', 'Situação'], ['orcamento', 'Verba por dia', money], ['gasto', 'Gasto', money], ['compras', 'Compras', int], ['custo_compra', 'R$ por compra', cpaTd()], ['toques', 'Toques', int], ['custo_toque', 'R$ por toque', money], ['roas_meta', 'ROAS', dec], ['ctr', 'CTR', pct], ['cpm', 'CPM', money]];
  const t = tabela(cols, rows, {cls: 'cards-m', linha: (r, tr) => { if (r.tipo === 'Teste novo') tr.className = 'dest'; }, vazio: 'Nenhuma campanha com esse filtro.'});
  t.style.marginTop = '12px';
  if (PM.cAberta) {
    const tr = [...t.querySelectorAll('tbody tr')][rows.findIndex((r) => r.id === PM.cAberta)], r = rows.find((x) => x.id === PM.cAberta);
    if (tr && r) {
      const ex = el('tr', 'exp'), td = el('td'); td.colSpan = cols.length; const lista = ads(r.campanha);
      td.append(lista.length ? tabela([['nome', 'Anúncio', (a, c2) => { c2.className = 'cp-n'; c2.append(el('b', null, a.nome), el('span', 'cp-s', [a.codigo, a.formato, a.status].filter(Boolean).join(' · '))); }], ['gasto', 'Gasto', money], ['compras', 'Compras', int], ['custo_compra', 'R$ por compra', cpaTd()], ['toques', 'Toques', int], ['ctr', 'CTR', pct]], lista, {cls: 'cards-m mini'}) : el('p', 'nota', 'Nenhum anúncio com gasto neste período.'));
      const ir = el('button', 'link', 'Abrir estes anúncios na aba Anúncios →'); ir.type = 'button'; ir.onclick = () => { PM.adCamp = r.campanha; vaiPara('anuncios'); };
      td.append(ir); ex.append(td); tr.after(ex);
    }
  }
  m.append(t);
  secao(m, 'Onde os anúncios apareceram nos últimos 3 dias', 'Os lugares com pouca verba estão somados em “Outros lugares”.').append(tabela([['posicao', 'Lugar'], ['gasto', 'Gasto', money], ['parte', 'Parte da verba', pct], ['ctr', 'CTR', pct], ['toques', 'Toques', int], ['custo_toque', 'R$ por toque', money], ['compras', 'Compras', int], ['custo_compra', 'R$ por compra', money]], D.posicao));
};
TELAS.testes = (m) => {
  m.append(el('p', 'nota', 'Cada teste com a pergunta, os lados comparados e quanto falta para decidir. A barra azul é o lado que está na frente; a tracejada é a referência.'));
  const g = el('div', 'ts'); g.style.marginTop = '12px';
  testesLados().sort((a, b) => (a.status === 'Decidido') - (b.status === 'Decidido')).forEach((t) => {
    const c = el('article', 'tc'), tp = el('div', 'tc-t');
    tp.append(el('h3', null, t.nome), el('span', 'est ' + (t.status === 'Decidido' ? 'fim' : 'run'), t.status));
    c.append(tp, el('p', 'meta', 'Desde ' + t.inicio + ' · decisão ' + (/^\d/.test(t.decisao) ? 'em ' : '') + t.decisao), el('p', null, t.pergunta), prog(t));
    if (t.lados.length) {
      const max = Math.max(1e-9, ...t.lados.map((l) => l.valor || 0), t.ref_valor || 0), ls = el('div', 'lados');
      ls.append(el('p', 'meta', t.metrica + (t.melhor === 'menor' ? ' · menor é melhor' : ' · maior é melhor')));
      [...t.lados.map((l) => [l, false]), ...(t.ref_valor != null ? [[{variante: t.ref_rotulo, valor: t.ref_valor}, true]] : [])].forEach(([l, ref]) => {
        const r = el('div', 'lado' + (ref ? ' ref' : l.variante === t.lider ? ' lid' : '')), n = el('div'), tr = el('div', 'trilho'), i = el('i');
        n.append(el('b', null, l.variante)); if (l.detalhe) n.append(el('span', null, l.detalhe));
        i.style.width = l.valor == null ? '0%' : Math.max(2, 100 * l.valor / max) + '%'; tr.append(i);
        r.append(n, tr, el('span', 'val', l.valor == null ? 'sem dado' : fmtT(t)(l.valor))); ls.append(r);
      });
      c.append(ls);
    }
    c.append(el('p', 'lei', t.leitura)); g.append(c);
  });
  m.append(g);
};
TELAS.angulos = (m) => {
  m.append(el('p', 'nota', 'Compras que a Meta contou desde 18/11, agrupadas pela ideia de cada criativo.'));
  const mapa = new Map();
  D.criativos.forEach((r) => { const x = mapa.get(r.angulo) || {angulo: r.angulo, gasto: 0, vendas: 0, itens: []}; x.gasto += +r.gasto; x.vendas += +r.vendas; x.itens.push(r); mapa.set(r.angulo, x); });
  const gs = [...mapa.values()].sort((a, b) => b.vendas - a.vendas || b.gasto - a.gasto), max = Math.max(1, ...gs.map((x) => x.vendas));
  gs.forEach((x) => {
    const c = el('article', 'ang'), t = el('div', 'ang-t'), e = el('div'), d = el('div', 'ang-n');
    e.append(el('h2', null, x.angulo), el('p', 'meta', x.itens.length + (x.itens.length === 1 ? ' criativo, ' : ' criativos, ') + money(x.gasto) + ' gastos'));
    d.append(el('b', null, int(x.vendas)), el('span', 'meta', 'vendas' + (x.vendas ? ' · ' + money(x.gasto / x.vendas) + ' cada' : '')));
    t.append(e, d);
    const br = el('div', 'abar'), i = el('i'); i.style.width = 100 * x.vendas / max + '%'; br.append(i);
    const ul = el('ul');
    x.itens.sort((a, b) => b.vendas - a.vendas || b.gasto - a.gasto).forEach((r) => {
      const li = el('li'), src = imgDe(r.imagem), tx = el('div'), n = el('div', 'val');
      if (src) { const im = el('img'); im.src = src; im.alt = r.nome; im.loading = 'lazy'; li.append(im); } else li.append(el('div', 'ph'));
      tx.append(el('b', null, r.nome), el('p', null, r.gancho), el('p', null, money(+r.gasto) + ' gastos'));
      n.append(el('b', null, int(+r.vendas)), el('span', 'meta', +r.vendas === 1 ? ' venda' : ' vendas'));
      li.append(tx, n); ul.append(li);
    });
    c.append(t, br, ul); m.append(c);
  });
};
TELAS.funil = (m) => {
  const dias = [...new Set(D.funil.map((r) => r.dia))].sort();
  if (!PM.funilDia || !dias.includes(PM.funilDia)) PM.funilDia = dias[dias.length - 1];
  const bar = el('div', 'barra-f'); bar.append(sel(dias.slice().reverse().map((d) => [d, dc(d)]), PM.funilDia, (v) => { PM.funilDia = v; desenha(); }, 'Dia', 'sel-funil')); m.append(bar);
  const rs = D.funil.filter((r) => r.dia === PM.funilDia).sort((a, b) => a.ordem - b.ordem);
  const max = Math.max(...rs.map((r) => +r.valor)), cx = el('div', 'caixa'), f = el('div', 'fun');
  rs.forEach((r, i) => {
    const l = el('div', 'fun-l'), t = el('div'), b = el('div', 'b'), p = i ? 100 * r.valor / rs[i - 1].valor : null;
    t.append(el('b', null, int(+r.valor) + ' '), el('span', 'meta', r.etapa));
    b.style.width = Math.max(1.5, 100 * Math.log10(+r.valor + 1) / Math.log10(max + 1)) + '%';
    b.style.opacity = 1 - i * 0.08;
    l.append(t, b, el('span', 'val', p == null ? '' : pct(p))); f.append(l);
  });
  cx.append(el('p', 'meta', 'Pessoas em cada etapa e quantos % passaram da etapa anterior (barra em escala logarítmica).'), f); m.append(cx);
  m.append(el('p', 'nota', 'Este funil é levantado nas análises do dia (Meta, conversas do WhatsApp, registro do site e Centralcart). O último dia levantado é ' + dc(dias[dias.length - 1]) + '.'));
};
TELAS.checkout = (m) => {
  const bar = el('div', 'barra-f'); bar.append(seg2([['dia', 'Último dia'], ['total', 'Desde o início do teste']], PM.ck, (v) => { PM.ck = v; desenha(); })); m.append(bar);
  const ult = D.checkout.map((r) => r.dia).sort().pop(), g = el('div', 'ck');
  ['Atual', 'Simples'].forEach((v) => {
    const rs = D.checkout.filter((r) => r.versao === v && (PM.ck === 'total' || r.dia === ult)), s = (k) => rs.reduce((t, r) => t + (+r[k] || 0), 0);
    const c = el('div', 'caixa'), ab = s('abriram'), pg = s('pagaram');
    c.append(el('h2', null, 'Checkout ' + v.toLowerCase()), el('div', 'big', ab ? int(100 * pg / ab) + '%' : '—'), el('p', 'meta', 'de quem abre, paga'));
    const dl = el('dl', 'nums');
    [['Abriram', int(ab)], ['Geraram o Pix', int(s('pix'))], ['Pagaram', int(pg)], ['Receita', money(s('receita'))]].forEach(([t, v2]) => { const d = el('div'); d.append(el('dt', null, t), el('dd', null, v2)); dl.append(d); });
    c.append(dl); g.append(c);
  });
  m.append(g, el('p', 'nota', 'Pessoas que abriram cada checkout (registro de cliques do site), quantas geraram o Pix e quantas pagaram. Último dia levantado: ' + dc(ult) + '.'));
  secao(m, 'Cada venda do último dia levantado').append(tabela([['hora', 'Hora'], ['checkout', 'Checkout'], ['compra', 'Compra'], ['valor', 'Valor', money]], D.vendas));
};
TELAS.mudancas = (m) => {
  [['decidir', 'Para você decidir'], ['medir', 'O que está em teste'], ['feito', 'O que mudou nos últimos dias'], ['achado', 'O que explica a fase atual']].forEach(([tp, t]) => {
    const rs = D.registro.filter((r) => r.tipo === tp); if (!rs.length) return;
    const s = secao(m, t), ul = el('ul', 'lista');
    rs.forEach((r) => { const li = el('li'), d = el('div'); d.append(el('b', null, r.assunto), el('p', null, r.detalhe)); li.append(el('span', 'q', r.quando), d); ul.append(li); });
    s.append(ul);
  });
};

// ---------- análises (markdown simples, sem HTML de fora) ----------
const inline = (pai, s) => {
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g; let i = 0, x;
  while ((x = re.exec(s))) {
    if (x.index > i) pai.append(s.slice(i, x.index));
    if (x[1] != null) { const b = el('strong'); inline(b, x[1]); pai.append(b); }
    else if (x[2] != null) pai.append(el('code', null, x[2]));
    else if (/^https:\/\//.test(x[4])) { const a = el('a', null, x[3]); a.href = x[4]; a.target = '_blank'; a.rel = 'noopener'; pai.append(a); }
    else pai.append(x[3]);
    i = re.lastIndex;
  }
  if (i < s.length) pai.append(s.slice(i));
  return pai;
};
const celulas = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const markdown = (md) => {
  const box = el('article', 'md'), L = md.replace(/\r/g, '').split('\n'); let i = 0, lista = null;
  const fecha = () => { lista = null; };
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { fecha(); i++; continue; }
    let h = l.match(/^(#{1,3}) (.*)/);
    if (h) { fecha(); box.append(inline(el('h' + (h[1].length + 1)), h[2])); i++; continue; }
    if (l.trim().startsWith('|') && L[i + 1] && /^\s*\|[\s:|-]+\|\s*$/.test(L[i + 1])) {
      fecha(); const cab = celulas(l); i += 2; const rows = [];
      while (i < L.length && L[i].trim().startsWith('|')) rows.push(celulas(L[i++]));
      const w = el('div', 'md-tab'), tb = el('table'), th = el('thead'), tr = el('tr');
      cab.forEach((c) => tr.append(inline(el('th'), c))); th.append(tr); const bd = el('tbody');
      rows.forEach((rw) => { const t2 = el('tr'); rw.forEach((c, k) => { const td = el('td'); td.append(inline(el('span'), c)); td.dataset.c = cab[k] || ''; t2.append(td); }); bd.append(t2); });
      tb.append(th, bd); w.append(tb); box.append(w); continue;
    }
    h = l.match(/^(\s*)([-*]|\d+\.) (.*)/);
    if (h) {
      const tipo = /\d/.test(h[2]) ? 'ol' : 'ul', sub = h[1].length >= 2 && lista && lista.lastChild;
      let alvo = sub ? (sub.querySelector(':scope > ' + tipo) || sub.appendChild(el(tipo))) : lista;
      if (!sub && (!lista || lista.tagName.toLowerCase() !== tipo)) { lista = el(tipo); box.append(lista); alvo = lista; }
      alvo.append(inline(el('li'), h[3])); i++; continue;
    }
    if (l.startsWith('>')) { fecha(); box.append(inline(el('blockquote'), l.replace(/^>\s?/, ''))); i++; continue; }
    fecha(); const p = el('p'); let t = l.trim(); i++;
    while (i < L.length && L[i].trim() && !/^(#|\||\s*[-*] |\s*\d+\. |>)/.test(L[i])) t += ' ' + L[i++].trim();
    box.append(inline(p, t));
  }
  return box;
};
const nomeAnalise = (a) => { const d = a.arquivo.slice(0, 10); return dc(d) + ' · ' + a.titulo; };
TELAS.analises = (m) => {
  if (!D.analises.length) { m.append(el('p', 'nota', 'Nenhuma análise publicada ainda.')); return; }
  const bar = el('div', 'barra-f');
  bar.append(sel(D.analises.map((a, k) => [String(k), nomeAnalise(a)]), String(PM.analise), (v) => { PM.analise = +v; desenha(); }, 'Análise', 'sel-analise'));
  m.append(bar, markdown(D.analises[PM.analise].md));
  m.append(el('p', 'nota', 'Análises escritas pelo Claude, as mais novas primeiro. Os números são os do dia em que cada uma foi feita.'));
};

const salva = localStorage.getItem(GUARDA);
if (salva) entrar(salva, true);
}
