const API = location.protocol + '//' + 'dgdpylasmnuknlzbugsz' + '.supabase.co/rest/v1/';
const KEY = 'sb_publishable_7qXTrj_9QNCC2iPiSfm-fg_qEVzAfeT';
const HDR = { 'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json', 'Prefer': 'return=representation' };

async function sb(path, method, body) {
  const opt = { method: method || 'GET', headers: HDR };
  if (body) opt.body = JSON.stringify(body);
  const res = await fetch(API + path, opt);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || ('HTTP ' + res.status));
  }
  const txt = await res.text();
  return txt ? JSON.parse(txt) : [];
}

let me = null, aMode = 'reg', regAv = '', setAv = '', stImg = '', chAvTmp = '', selMsg = null, repTo = null;
let rec = null, chunks = [], isRec = false, actAud = null, pollTimer = null;
let chInfo = { id: 'channel_gbr69', title: 'ShogeeGram', avatar: '', admins: [] };
let actChat = { id: 'channel_gbr69', type: 'channel', title: 'ShogeeGram', username: 'gbr69', avatar: '' };
const CHTZ_VIP = ['solomon_74', 'solomon74', 'shogee', 'shogee69'];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function bdg(u) {
  const low = (u || '').toLowerCase();
  if (low === 'gbr69') return '<span class="badge-cr">CREATOR</span>';
  if (CHTZ_VIP.includes(low)) return '<span class="badge">ЧТЗ</span>';
  return '';
}

function compImg(file, max, cb) {
  const r = new FileReader();
  r.onload = e => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      let w = img.width, h = img.height;
      if (w > h && w > max) { h *= max / w; w = max; }
      else if (h > max) { w *= max / h; h = max; }
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      cb(c.toDataURL('image/jpeg', 0.72));
    };
    img.src = e.target.result;
  };
  r.readAsDataURL(file);
}

function syncBtn() {
  const has = $('msgInp').value.trim().length > 0;
  $('micSvg').style.display = has ? 'none' : 'block';
  $('sndSvg').style.display = has ? 'block' : 'none';
}

$('msgInp').oninput = syncBtn;
$('msgInp').onkeydown = e => { if (e.key === 'Enter') sendTxt(); };

document.addEventListener('click', async e => {
  const t = e.target;
  if (!t.closest('#dotsBtn') && !t.closest('#headMenu')) $('headMenu').style.display = 'none';
  if (t.closest('#tabReg')) {
    aMode = 'reg'; $('tabReg').classList.add('active'); $('tabLog').classList.remove('active');
    $('regAvWrap').style.display = 'flex'; $('aName').style.display = 'block';
    $('aSub').textContent = 'Создать аккаунт'; $('aErr').textContent = ''; return;
  }
  if (t.closest('#tabLog')) {
    aMode = 'log'; $('tabLog').classList.add('active'); $('tabReg').classList.remove('active');
    $('regAvWrap').style.display = 'none'; $('aName').style.display = 'none';
    $('aSub').textContent = 'Войти'; $('aErr').textContent = ''; return;
  }
  if (t.closest('#regAvWrap')) { $('regAvInp').click(); return; }
  if (t.closest('#aSub')) { await doAuth(); return; }
  if (t.closest('#mobBack')) { document.body.classList.remove('m-open'); return; }
  if (t.closest('#dotsBtn')) { toggleHeadMenu(); return; }
  if (t.closest('#attBtn')) { $('medInp').click(); return; }
  if (t.closest('#emoBtn')) { $('emojiPop').style.display = $('emojiPop').style.display === 'flex' ? 'none' : 'flex'; return; }
  if (t.closest('.e-item')) { $('msgInp').value += t.textContent; $('msgInp').focus(); syncBtn(); $('emojiPop').style.display = 'none'; return; }
  if (t.closest('#vsBtn')) { if ($('msgInp').value.trim()) await sendTxt(); else await toggleRec(); return; }
  if (t.closest('#canRep')) { repTo = null; $('replyBar').style.display = 'none'; return; }
  const rb = t.closest('.q-btn');
  if (rb && selMsg) { $('actModal').style.display = 'none'; await togReact(selMsg.id, rb.getAttribute('data-r')); return; }
  if (t.closest('#repBtn') && selMsg) {
    $('actModal').style.display = 'none';
    repTo = { id: selMsg.id, sender_name: selMsg.sender_name, text: selMsg.text || (selMsg.audio_data ? '🎤 Голосовое' : '📎 Медиа') };
    $('repAuth').textContent = 'Ответ ' + repTo.sender_name;
    $('repTxt').textContent = repTo.text;
    $('replyBar').style.display = 'flex';
    $('msgInp').focus(); return;
  }
  if (t.closest('#stPick')) { $('stInp').click(); return; }
  if (t.closest('#stPub')) { await pubStory(); return; }
  if (t.closest('#vClose')) { $('viewer').style.display = 'none'; return; }
  if (t.closest('#openSet')) { openSet(); return; }
  if (t.closest('#setAvWrap')) { $('setAvInp').click(); return; }
  if (t.closest('#setSave')) { await saveSet(); return; }
  if (t.closest('#logOut')) { localStorage.removeItem('sg_user'); location.reload(); return; }
  if (t.closest('#chAvWrap')) { $('chAvInp').click(); return; }
  if (t.closest('#addAdmBtn')) { await addChannelAdmin(); return; }
  if (t.closest('#saveChBtn')) { await saveChannelSettings(); return; }
  if (t.closest('#delAll')) { await delMsg(true); return; }
  if (t.closest('#delMe')) { await delMsg(false); return; }
  const xb = t.closest('[data-x]');
  if (xb) { $(xb.getAttribute('data-x')).style.display = 'none'; return; }
});

$('regAvInp').onchange = e => { if (e.target.files[0]) compImg(e.target.files[0], 180, d => { regAv = d; $('regAvPh').style.display = 'none'; $('regAvPrev').src = d; $('regAvPrev').style.display = 'block'; }); };
$('stInp').onchange = e => { if (e.target.files[0]) compImg(e.target.files[0], 600, d => { stImg = d; $('stPrev').src = d; $('stPrev').style.display = 'block'; }); };
$('setAvInp').onchange = e => { if (e.target.files[0]) compImg(e.target.files[0], 180, d => { setAv = d; $('setAvPh').style.display = 'none'; $('setAvPrev').src = d; $('setAvPrev').style.display = 'block'; }); };
$('chAvInp').onchange = e => { if (e.target.files[0]) compImg(e.target.files[0], 180, d => { chAvTmp = d; $('chAvPh').style.display = 'none'; $('chAvPrev').src = d; $('chAvPrev').style.display = 'block'; }); };

$('medInp').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  const rp = repTo ? { ...repTo } : null; repTo = null; $('replyBar').style.display = 'none';
  if (f.type.startsWith('image/')) {
    compImg(f, 720, async b => {
      await sb('shogee_messages', 'POST', { chat_id: actChat.id, sender_username: me.username, sender_name: me.display_name, media_data: b, media_type: 'image', reply_to: rp, views: [me.username] });
      await loadMsgs(true);
    });
  } else if (f.type.startsWith('video/')) {
    if (f.size > 4.5 * 1024 * 1024) { alert('Видео до 4.5 МБ'); return; }
    const r = new FileReader();
    r.onloadend = async () => {
      await sb('shogee_messages', 'POST', { chat_id: actChat.id, sender_username: me.username, sender_name: me.display_name, media_data: r.result, media_type: 'video', reply_to: rp, views: [me.username] });
      await loadMsgs(true);
    };
    r.readAsDataURL(f);
  }
};

async function doAuth() {
  const u = $('aUser').value.trim().toLowerCase().replace(/^@/, ''), p = $('aPass').value.trim(), n = $('aName').value.trim() || u;
  if (!u || !p) { $('aErr').textContent = 'Заполни юзернейм и пароль!'; return; }
  if (!/^[a-z0-9_]{3,20}$/.test(u)) { $('aErr').textContent = 'Юзернейм: 3-20 латинских букв/цифр'; return; }
  $('aSub').disabled = true; $('aErr').textContent = 'Подключение...';
  try {
    if (aMode === 'reg') {
      const ex = await sb('shogee_users?select=id&username=eq.' + encodeURIComponent(u));
      if (ex.length) { $('aErr').textContent = 'Этот @username уже занят!'; return; }
      const res = await sb('shogee_users', 'POST', { username: u, password: p, display_name: n, avatar: regAv, friends: [], last_seen: new Date().toISOString() });
      onLogin(res[0]);
    } else {
      const res = await sb('shogee_users?select=*&username=eq.' + encodeURIComponent(u) + '&password=eq.' + encodeURIComponent(p));
      if (!res.length) { $('aErr').textContent = 'Неверный логин или пароль!'; return; }
      onLogin(res[0]);
    }
  } catch (e) { $('aErr').textContent = 'Ошибка: ' + e.message; } finally { $('aSub').disabled = false; }
}

function onLogin(u) { me = u; localStorage.setItem('sg_user', JSON.stringify(u)); $('authScreen').style.display = 'none'; startApp(); }
