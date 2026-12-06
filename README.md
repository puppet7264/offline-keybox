# 离线钥匙箱（Offline Keybox）

一个原创、轻量的 Chrome Manifest V3 扩展：把登录项用主密码加密后存进本机 `chrome.storage.local`，在你打开扩展并点击“填入此页面…”后才尝试填入。默认不请求网络权限，不包含同步、分析、远端 API、第三方库或自动提交。

> 这是一个可审阅的独立实现，不是经过第三方审计的成熟密码管理器。用于重要账号前，请先审阅代码并备份；不要把它当作已审计或零风险产品。

## 安装（开发者模式）

1. 下载本仓库，解压到本机。
2. 在 Chrome 打开 `chrome://extensions`，启用“开发者模式”。
3. 选择“加载已解压的扩展程序”，选中包含 `manifest.json` 的目录。
4. 点击扩展图标创建保险库。使用独立、强且易于安全保管的主密码（至少 12 个字符）。忘记主密码无法恢复。

## 使用

1. 在目标站点打开登录页，点击扩展图标；仅支持 `http://` 和 `https://` 页面。
2. 解锁后点“＋ 添加”，逐项手动录入该网站账号和密码。
3. 选中匹配登录项，点“填入此页面…”，检查结果，再由你自行提交登录表单。

匹配范围是**完全相同的 origin**（协议、主机名、端口），不按可注册域名、子域名、路径或相似站点扩展匹配；例如 `https://login.example.com` 不会匹配 `https://example.com`。不会在页面打开时自动注入或自动填充。即使匹配成功，填充也会把密码交给该页面；恶意或被攻陷的网站脚本可能读取页面里的输入值。因此请确认地址栏域名可信，只在预期登录页操作。当前实现不支持 iframe、跨域登录表单及受限浏览器页面。

## 加密与数据

- 整个保险库（包括用户名、网站 origin、标题和密码）作为单一 JSON 明文，在写入本地前以 Web Crypto `PBKDF2-HMAC-SHA-256`（600,000 次）派生 AES-256-GCM 密钥，并使用新生成的 16-byte salt 和 12-byte IV 加密。
- 本机只持久化 KDF/算法元数据、salt、IV 和密文；主密码不写入存储。每次解锁都重新派生密钥，扩展弹窗关闭后其内存状态随页面销毁。
- AES-GCM 会验证密文完整性；错误主密码或篡改密文会导致解密失败。主密码忘记后没有重置或恢复机制。
- 本项目提供 JSON 导出/导入的需求尚未实现；不要卸载扩展或清除扩展数据，否则 Chrome 会删除 `storage.local` 内容。对本机数据另做加密备份。
- “不联网”指扩展代码未声明网络权限、未发起联网请求、不提供云同步。浏览器本身、商店更新及目标网页仍由浏览器按其自身机制联网；这不等同于整台设备断网。

## 权限说明

- `storage`：仅保存加密后的保险库密文。
- `activeTab` 与 `scripting`：仅在用户主动打开扩展并点击填充后读取当前 tab 的地址并在该页执行填充；不使用常驻全站内容脚本。
- 未申请 `host_permissions`、`cookies`、`tabs`（使用 `activeTab` 的受限当前标签 API）、网络、身份验证或剪贴板权限。

## 安全边界

加密降低了扩展存储文件被离线读取时直接暴露凭据的风险，但不能保护已解锁时遭入侵的浏览器/操作系统、键盘记录器、恶意扩展、恶意目标网页、弱主密码或用户主动导出的数据。本项目不声称经过安全审计，不负责密码强度检查、钓鱼站识别、密码生成、自动保存、自动提交、跨设备同步或恢复。只在可信设备和确认过的站点使用。

## 本地测试

```sh
node --test
```

当前测试验证 AES-GCM 往返、错误主密码/篡改密文拒绝、每次加密产生不同 IV，以及 manifest 不声明网络和广泛主机权限。它们不是渗透测试或浏览器端到端安全认证。

## 设计参考

- Chrome Extensions, [Content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts), [Storage API](https://developer.chrome.com/docs/extensions/reference/api/storage), [StorageArea](https://developer.chrome.com/docs/extensions/reference/api/storage/StorageArea), [Declare permissions](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions), [Stay secure](https://developer.chrome.com/docs/extensions/develop/security-privacy/stay-secure), [Message passing](https://developer.chrome.com/docs/extensions/develop/concepts/messaging)
- MDN, [SubtleCrypto.deriveKey](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey), [SubtleCrypto.encrypt](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/encrypt), [Crypto.getRandomValues](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues)
- OWASP, [Browser Extension Vulnerabilities Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Browser_Extension_Vulnerabilities_Cheat_Sheet.html), [HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html), [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). 密码存储指南主要针对登录验证密码；本项目用于可逆的本地密码库加密，并未把指南中的哈希方案直接当作可逆加密。
- USENIX Security 2020, [A Security Evaluation of Password Generation, Storage, and Autofill in Browser-Based Password Managers](https://www.usenix.org/conference/usenixsecurity20/presentation/oesch)

## License

MIT，详见 [LICENSE](LICENSE)。
