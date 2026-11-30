/* 《心声》后台：只用 textContent 建页面（玩家名字等都是外部输入，不当成 HTML），所有读写都走数据库里的管理函数。
   就算有人打开这个网页，没有管理员身份也拿不到任何资料——权限检查在数据库里，不在这里。 */
(() => {
'use strict';
const CFG = window.OV_AUTH;
const main = document.getElementById('main'), who = document.getElementById('who');
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e; };
const toast = (m, bad) => { const t = el('div', { class: 'toast' + (bad ? ' err' : ''), text: m, role: 'status' }); document.body.append(t); setTimeout(() => t.remove(), 2400); };
const fmt = d => d ? new Date(d).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const ago = d => { if (!d) return '从未上线'; const s = (Date.now() - new Date(d)) / 1000; if (s < 300) return '在线'; if (s < 3600) return Math.round(s / 60) + ' 分钟前'; if (s < 86400) return Math.round(s / 3600) + ' 小时前'; return Math.round(s / 86400) + ' 天前'; };
const KIND = { login: '登录', start: '开局', end: '完成一局', classroom: '开教室' }, MODE = { solo: '单人', online: '联机', classroom: '教室' };

if (!CFG || !window.supabase) { main.replaceChildren(el('p', { class: 'err', text: '还没有配置登录后台（auth.config.json）。' })); return; }
const sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw error; return data; };
let state = { players: [], events: [], ov: null }, timer = 0, busy = false;

async function start() {
  const { data } = await sb.auth.getSession();
  if (new URL(location.href).searchParams.get('code')) history.replaceState(null, '', location.pathname);
  const s = data && data.session;
  if (!s) return loginView();
  who.replaceChildren(el('span', { text: s.user.email }), el('button', { class: 'ghost', text: '退出', onclick: async () => { await sb.auth.signOut(); location.reload(); } }));
  try { await load(); } catch (e) {
    if (e && (e.code === '42501' || /管理员/.test(e.message || ''))) main.replaceChildren(el('div', { class: 'login' }, el('p', { text: '这个账号不是管理员。' }), el('p', { class: 'muted', text: '管理员要在 Supabase 的 SQL Editor 里指定。' })));
    else main.replaceChildren(el('p', { class: 'err', text: '连不上后台：' + (e.message || e) }));
    return;
  }
  render(); clearInterval(timer); timer = setInterval(() => { if (!busy && document.visibilityState === 'visible' && !main.contains(document.activeElement)) load().then(render).catch(() => {}); }, 20000);
}
function loginView() {
  main.replaceChildren(el('div', { class: 'login' }, el('h1', { text: '心声' }), el('p', { class: 'muted', text: '后台 · 只有管理员可以进入' }),
    el('button', { text: '用 Google 登录', onclick: () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } }) })));
}
async function load() {
  const [ov, players, events] = await Promise.all([rpc('admin_overview'), rpc('admin_players'), rpc('admin_events', { p_limit: 60 })]);
  state = { ov, players: players || [], events: events || [] };
}
async function act(fn, args, ok) { busy = true; try { await rpc(fn, args); if (ok) toast(ok); await load(); render(); } catch (e) { toast('没成功：' + (e.message || e), true); } finally { busy = false; } }

function render() {
  const { ov, players, events } = state, scen = ov.scenarios || [];
  const online = players.filter(p => p.online).length, today = events.filter(e => e.kind === 'start' && new Date(e.created_at).toDateString() === new Date().toDateString()).length;
  const kids = [];
  kids.push(el('div', { class: 'cards' },
    el('div', { class: 'card' }, el('div', { class: 'n', text: players.length }), el('div', { class: 'muted', text: '注册玩家' })),
    el('div', { class: 'card' }, el('div', { class: 'n', text: online }), el('div', { class: 'muted', text: '现在在线（5 分钟内）' })),
    el('div', { class: 'card' }, el('div', { class: 'n', text: today }), el('div', { class: 'muted', text: '今天开局（最近 60 条内）' })),
    el('div', { class: 'card' }, el('div', { class: 'n', text: (ov.allowlist || []).length }), el('div', { class: 'muted', text: '试玩名单人数' }))));

  // 设置：邀请制 + 副本默认开放
  kids.push(el('h2', { text: '开放设置' }));
  const setBox = el('div', { class: 'box' });
  const inv = el('input', { type: 'checkbox', id: 'inv', checked: ov.invite_only, onchange: e => act('admin_set_invite_only', { p_on: e.target.checked }, e.target.checked ? '已改成邀请制：只有名单里的人能玩' : '已改成公开：任何登录的人都能玩') });
  setBox.append(el('div', { class: 'row' }, inv, el('label', { for: 'inv', text: '邀请制（只有试玩名单里的 Google 账号能玩）' })));
  const srow = el('div', { class: 'row' }); srow.style.marginTop = '10px';
  for (const s of scen) { const id = 'sd-' + s.id; srow.append(el('span', { class: 'row' }, el('input', { type: 'checkbox', id, checked: s.default_open, onchange: e => act('admin_set_scenario_default', { p_scenario: s.id, p_open: e.target.checked }, (e.target.checked ? '默认开放：' : '默认关闭：') + s.name) }), el('label', { for: id, text: s.name + ' 默认开放' }))); }
  setBox.append(srow); kids.push(setBox);

  // 试玩名单
  kids.push(el('h2', { text: '试玩名单' }));
  const ta = el('textarea', { placeholder: '贴上 Google 账号 Email，一行一个（可以直接从表单回应的表格里整列复制）', 'aria-label': '要加入名单的 Email' });
  const note = el('input', { placeholder: '备注（例如：第一批）', maxlength: 120, 'aria-label': '名单备注' });
  const list = el('div', { class: 'list' }, (ov.allowlist || []).map(a => el('span', { class: 'chip' }, a.email + (a.note ? '（' + a.note + '）' : ''),
    el('button', { title: '移出名单', 'aria-label': '把 ' + a.email + ' 移出名单', text: '×', onclick: () => { if (confirm('把 ' + a.email + ' 移出试玩名单？')) act('admin_allowlist_remove', { p_email: a.email }, '已移出'); } }))));
  kids.push(el('div', { class: 'box' }, ta, el('div', { class: 'row' }, note, el('button', { text: '加入名单', onclick: async () => { busy = true; try { const n = await rpc('admin_allowlist_add', { p_emails: ta.value, p_note: note.value || null }); toast('加入了 ' + n + ' 个账号'); ta.value = ''; await load(); render(); } catch (e) { toast('没成功：' + (e.message || e), true); } finally { busy = false; } } })), list));

  // 玩家
  kids.push(el('h2', { text: '玩家' }));
  const head = el('tr', {}, ['玩家', '状态', '正在做什么', '开局 / 完成', '名单', ...scen.map(s => s.name), '备注', ''].map(h => el('th', { text: h })));
  const rows = players.map(p => {
    const tags = [p.role === 'admin' ? el('span', { class: 'tag admin', text: '管理员' }) : null, p.status === 'banned' ? el('span', { class: 'tag ban', text: '已封禁' }) : null];
    const cells = [
      el('td', {}, el('div', { text: p.display_name || '（没有名字）' }), el('div', { class: 'small', text: p.email || '' }), el('div', {}, tags)),
      el('td', {}, el('span', { class: 'dot' + (p.online ? ' on' : '') }), ago(p.last_seen), el('div', { class: 'small', text: '注册 ' + fmt(p.created_at) })),
      el('td', { text: p.online ? (p.activity || '—') : '—' }),
      el('td', {}, String(p.games) + ' / ' + String(p.finished), el('div', { class: 'small', text: '上一局 ' + fmt(p.last_game) })),
      el('td', {}, el('span', { class: 'tag ' + (p.listed ? 'ok' : ''), text: p.listed ? '在名单' : '不在' })),
      ...scen.map(s => { const v = p.access && Object.prototype.hasOwnProperty.call(p.access, s.id) ? (p.access[s.id] ? 'on' : 'off') : 'def';
        const sel = el('select', { 'aria-label': (p.email || '') + ' 的 ' + s.name, onchange: e => act('admin_set_access', { p_user: p.id, p_scenario: s.id, p_allowed: e.target.value === 'def' ? null : e.target.value === 'on' }, '已更新 ' + s.name) },
          el('option', { value: 'def', text: '默认（' + (s.default_open ? '开' : '关') + '）' }), el('option', { value: 'on', text: '开放' }), el('option', { value: 'off', text: '关闭' }));
        sel.value = v; return el('td', {}, sel); }),
      el('td', {}, (() => { const i = el('input', { class: 'note', value: p.note || '', maxlength: 300, 'aria-label': '备注' }); i.addEventListener('change', () => act('admin_set_note', { p_user: p.id, p_note: i.value }, '备注已保存')); return i; })()),
      el('td', {}, p.role === 'admin' ? null : p.status === 'banned'
        ? el('button', { class: 'ghost', text: '解封', onclick: () => act('admin_set_status', { p_user: p.id, p_status: 'active' }, '已解封') })
        : el('button', { class: 'danger', text: '封禁', onclick: () => { if (confirm('封禁 ' + (p.display_name || p.email) + '？封禁后他就不能玩了。')) act('admin_set_status', { p_user: p.id, p_status: 'banned' }, '已封禁'); } }))];
    return el('tr', { class: p.status === 'banned' ? 'banned' : '' }, cells);
  });
  kids.push(el('div', { class: 'tblw' }, el('table', {}, el('thead', {}, head), el('tbody', {}, rows))));

  // 最近动态
  kids.push(el('h2', { text: '最近动态' }));
  const sn = Object.fromEntries(scen.map(s => [s.id, s.name]));
  kids.push(el('div', { class: 'tblw' }, el('table', {}, el('thead', {}, el('tr', {}, ['时间', '玩家', '事件', '玩法', '方式', '细节'].map(h => el('th', { text: h })))),
    el('tbody', {}, events.map(e => el('tr', {}, el('td', { text: fmt(e.created_at) }), el('td', { text: e.display_name || e.email }), el('td', { text: KIND[e.kind] || e.kind }),
      el('td', { text: sn[e.scenario_id] || '—' }), el('td', { text: MODE[e.mode] || '—' }),
      el('td', { class: 'small', text: e.detail && Object.keys(e.detail).length ? Object.entries(e.detail).map(([k, v]) => ({ score: '分数', win: '赢了', seasons: '季数', players: '人数' }[k] || k) + '：' + (v === true ? '是' : v === false ? '否' : v)).join('，') : '' })))))));
  kids.push(el('p', { class: 'small', text: '每 20 秒自动刷新 · 最后刷新 ' + new Date().toLocaleTimeString('zh-CN') }));
  main.replaceChildren(...kids);
}
start();
})();
