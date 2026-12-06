import { STORE_KEY } from './crypto.js';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!sender.id || sender.id !== chrome.runtime.id) return false;
  if (message?.type === 'vault-exists') {
    chrome.storage.local.get(STORE_KEY).then(data => sendResponse({ exists: Boolean(data[STORE_KEY]) }));
    return true;
  }
  if (message?.type === 'get-current-origin') {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => {
      try {
        const url = new URL(tab?.url);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
        sendResponse({ origin: url.origin });
      } catch { sendResponse({ error: '此页面不支持凭据填充' }); }
    });
    return true;
  }
  if (message?.type === 'store-ciphertext') {
    if (!message.record || message.record.version !== 1 || typeof message.record.ciphertext !== 'string') {
      sendResponse({ error: '存储内容无效' }); return false;
    }
    chrome.storage.local.set({ [STORE_KEY]: message.record }).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === 'read-ciphertext') {
    chrome.storage.local.get(STORE_KEY).then(data => sendResponse({ record: data[STORE_KEY] ?? null }));
    return true;
  }
  if (message?.type === 'fill-current-tab') {
    fillCurrentTab(message.entry).then(sendResponse).catch(() => sendResponse({ error: '无法填入此页面，请确认页面仍处于打开状态' }));
    return true;
  }
  return false;
});

async function fillCurrentTab(entry) {
  if (!entry || typeof entry.username !== 'string' || typeof entry.password !== 'string') return { error: '凭据无效' };
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  let url;
  try { url = new URL(tab?.url); } catch { return { error: '此页面不支持凭据填充' }; }
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== entry.origin) return { error: '当前网站与凭据保存的网站不一致' };
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (username, password) => {
        const visible = element => {
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0;
        };
        const fields = [...document.querySelectorAll('input')].filter(visible);
        const passwords = fields.filter(input => input.type === 'password' && !input.disabled && !input.readOnly);
        if (!passwords.length) return { error: '没有找到可见的密码输入框' };
        const passwordField = passwords[0];
        const form = passwordField.form;
        const candidates = fields.filter(input => input !== passwordField && !input.disabled && !input.readOnly &&
          ['text', 'email', 'tel', 'url', ''].includes(input.type) &&
          (input.autocomplete === 'username' || /user|email|login|account|用户名|邮箱|账号/i.test(`${input.name} ${input.id} ${input.autocomplete} ${input.getAttribute('aria-label') || ''}`)) &&
          (!form || input.form === form));
        const usernameField = candidates.find(input => input.autocomplete === 'username') || candidates[0];
        const setValue = (input, value) => {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          setter.call(input, value);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        };
        if (usernameField) setValue(usernameField, username);
        setValue(passwordField, password);
        return { filled: usernameField ? 2 : 1 };
      },
      args: [entry.username, entry.password]
    });
    return results?.[0]?.result || { error: '网页未返回填充状态' };
  } catch {
    return { error: '浏览器拒绝填充；请确保当前是普通网页并重新点击' };
  }
}
