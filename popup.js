import { openVault, sealVault, STORE_KEY } from './crypto.js';
const $ = id => document.getElementById(id);
const sections = ['setup', 'unlock', 'app'];
let vault = null;
let unlockedMaster = null;
let currentOrigin = null;
const send = message => chrome.runtime.sendMessage(message);
function status(text='') { $('status').textContent = text; }
function show(name) { sections.forEach(id => $(id).classList.toggle('hidden', id !== name)); $('lock').classList.toggle('hidden', name !== 'app'); }
function cleanOrigin(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('仅支持普通 HTTP/HTTPS 网站');
  return url.origin;
}
async function initialize() {
  const [page, existing] = await Promise.all([send({type:'get-current-origin'}), send({type:'vault-exists'})]);
  if (page.error) { $('origin').textContent = page.error; $('origin').title = ''; $('add-toggle').disabled = true; }
  else { currentOrigin = cleanOrigin(page.origin); $('origin').textContent = currentOrigin; $('origin').title = currentOrigin; }
  show(existing.exists ? 'unlock' : 'setup');
}
async function persist() {
  if (!unlockedMaster) throw new Error('保险库已锁定，请重新解锁');
  const record = await sealVault(vault, unlockedMaster);
  const result = await send({type:'store-ciphertext', record});
  if (!result?.ok) throw new Error(result?.error || '写入本地失败');
}
function renderEntries() {
  const root = $('entries'); root.replaceChildren();
  const matched = vault.entries.filter(e => e.origin === currentOrigin);
  for (const entry of matched) {
    const item = document.createElement('div'); item.className = 'entry';
    const title = document.createElement('strong'); title.textContent = entry.title;
    const username = document.createElement('div'); username.className = 'user'; username.textContent = entry.username;
    const fill = document.createElement('button'); fill.type = 'button'; fill.textContent = '填入此页面…';
    fill.addEventListener('click', async () => {
      fill.disabled = true; status('正在填入…');
      const result = await send({type:'fill-current-tab', entry});
      status(result?.error || (result?.filled ? '已填入；请核对后自行提交登录' : '未填入'));
      fill.disabled = false;
    });
    item.append(title, username, fill); root.append(item);
  }
}
$('create-vault').addEventListener('click', async () => {
  const password = $('new-master').value;
  if (password.length < 12) return status('主密码至少需要 12 个字符。');
  if (password !== $('confirm-master').value) return status('两次输入的主密码不一致。');
  try {
    vault = {version:1, entries:[]};
    const record = await sealVault(vault, password);
    const result = await send({type:'store-ciphertext', record});
    if (!result?.ok) throw new Error(result?.error || '无法保存保险库');
    unlockedMaster = password; $('new-master').value = ''; $('confirm-master').value = '';
    show('app'); renderEntries(); status('保险库已创建。');
  } catch (error) { vault = null; unlockedMaster = null; status(error.message); }
});
$('unlock-vault').addEventListener('click', async () => {
  const password = $('master').value;
  try {
    const result = await send({type:'read-ciphertext'});
    if (!result?.record) throw new Error('找不到本地保险库');
    vault = await openVault(result.record, password);
    unlockedMaster = password; $('master').value = ''; show('app'); renderEntries(); status('已解锁。');
  } catch { vault = null; unlockedMaster = null; status('解锁失败：请检查主密码或保险库数据。'); }
});
$('lock').addEventListener('click', () => { vault = null; unlockedMaster = null; $('entries').replaceChildren(); show('unlock'); status('已锁定。'); });
$('add-toggle').addEventListener('click', () => { $('add-form').classList.toggle('hidden'); status(); });
$('cancel-add').addEventListener('click', () => { $('add-form').reset(); $('add-form').classList.add('hidden'); });
$('add-form').addEventListener('submit', async event => {
  event.preventDefault(); if (!currentOrigin) return status('无法识别当前网站');
  const entry = {id: crypto.randomUUID(), origin:currentOrigin, title:$('entry-title').value.trim(), username:$('entry-user').value, password:$('entry-pass').value};
  if (!entry.title || !entry.username || !entry.password) return status('请完整填写名称、用户名和密码。');
  if (vault.entries.some(e => e.origin === currentOrigin && e.username === entry.username)) return status('该网站已存在相同用户名的登录项。');
  vault.entries.push(entry);
  try { await persist(); $('add-form').reset(); $('add-form').classList.add('hidden'); renderEntries(); status('已加密保存到本机。'); }
  catch (error) { vault.entries.pop(); status(error.message); }
});
initialize().catch(() => { status('无法读取扩展本地状态。'); });
