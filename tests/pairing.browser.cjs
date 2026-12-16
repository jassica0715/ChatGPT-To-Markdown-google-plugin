// Run with Node.js and Chrome or Chromium. Set CHROME_PATH if it is not on a standard path.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].find(candidate => fs.existsSync(candidate));
if (!chrome) throw new Error('Set CHROME_PATH to a Chrome or Chromium executable.');

const source = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');
const encodedSource = JSON.stringify(source).replace(/</g, '\\u003c');
const conversationSource = fs.readFileSync(path.join(__dirname, '..', 'chatgpt-conversation.js'), 'utf8');
const encodedConversationSource = JSON.stringify(conversationSource).replace(/</g, '\\u003c');
const questions = ['一天有多少小时？', '如何标记加粗文字？', '周二之后是哪一天？'];
const answers = ['一天有二十四小时。', '用两颗星号包围文字。', '周三。'];
const turns = questions.map((question, index) => `
  <div class="BQZwFn7g">
    <div class="group/user-message flex flex-col"><div class="w-full"><div class="group/user-message flex w-full">
      <p>${question}</p><div class="flex flex-row-reverse items-center"><div class="flex items-center">
        <button class="no-drag cursor-interaction items-center" aria-label="编辑消息"></button>
      </div></div>
    </div></div></div>
    <div><div class="relative flex flex-col"><div class="group flex flex-col">
      <div class="markdown"><p>${answers[index]}</p></div>
      <div class="nqqZbm7s mt-1.5 flex"><div class="flex items-center">
        <button class="no-drag cursor-interaction items-center" aria-label="朗读"></button>
      </div><div class="flex items-center"><button aria-label="Read aloud"></button></div></div>
    </div></div></div>
  </div>`).join('');
const copies = questions.map((question, index) => `
  <div><p>${question}</p><div><button aria-label="Copy" title="Copy" data-testid="copy-button"></button></div></div>
  <div><p>${answers[index]}</p><div><button aria-label="复制消息" title="复制消息"></button></div></div>`).join('');
const html = `<!doctype html><meta charset="utf-8"><main id="roles">${turns}</main>
  <main id="copies">${copies}</main><pre id="result"></pre><script>
  try {
    const source = ${encodedSource};
    const api = new Function('chrome', source + '; return {extract: getConversationPairsFromRegion, select: showExportSelection, merge: mergePairsIntoCache, keys: getPairSelectionKeys, chatGPT: () => { isChatGPT = true; }, capture: fn => { download = fn; }, runExport: reader => { getCurrentChatGPTSource = () => ({id: "test-conversation", api: reader}); return exportChatAsMarkdown(); }};')(
      {runtime: {onMessage: {addListener() {}}}}
    );
    window.onload = null;
    api.chatGPT();
    const extract = id => api.extract(document.getElementById(id));
    const plain = pairs => pairs.map(pair => [
      pair.questionHtml.replace(/<[^>]*>/g, '').trim(), pair.answerHtml.replace(/<[^>]*>/g, '').trim()
    ]);
    const roles = extract('roles');
    const copies = extract('copies');
    const unmarked = document.getElementById('roles').cloneNode(true);
    unmarked.querySelectorAll('.markdown')[1].parentElement.querySelectorAll('button').forEach(button => button.remove());
    const recovered = plain(api.extract(unmarked));
    const repeated = [
      {questionHtml: '<p>继续</p>', answerHtml: '<p>第一段</p>'},
      {questionHtml: '<p>继续</p>', answerHtml: '<p>第二段</p>'}
    ];
    const cache = {pairs: []};
    api.merge(cache, repeated, 'newer');
    api.merge(cache, repeated, 'older');
    const cacheAnswers = cache.pairs.map(pair => pair.answerHtml.replace(/<[^>]*>/g, ''));
    const selectionKeys = api.keys(repeated);
    let downloaded = '';
    api.capture(markdown => { downloaded = markdown; });
    api.select(roles, true);
    const modal = document.getElementById('markdown-select-modal');
    const boxes = modal.querySelectorAll('input[type=checkbox]');
    boxes[1].click();
    Array.from(modal.querySelectorAll('button')).find(button => button.textContent === '导出所选').click();
    const results = {roles: plain(roles), copies: plain(copies), recovered, cacheAnswers,
      uniqueSelectionKeys: new Set(selectionKeys).size, downloaded, modalClosed: !modal.isConnected};
    const holder = {};
    new Function('globalThis', ${encodedConversationSource})(holder);
    const conversation = holder.ChatGPTMarkdownConversation;
    let requests = 0;
    const data = {current_node: 'a', mapping: {
      root: {parent: null, message: null},
      q: {parent: 'root', message: {author: {role: 'user'}, content: {content_type: 'text', parts: ['测试问题']}}},
      a: {parent: 'q', message: {author: {role: 'assistant'}, content: {content_type: 'text', parts: ['**完整回答**\\n\\n第二段']}}}
    }};
    const reader = {readCurrentConversation: id => conversation.readCurrentConversation('11111111-2222-4333-8444-555555555555', async url => {
      requests++;
      return {ok: true, json: async () => url.endsWith('/api/auth/session') ? {accessToken: 'test'} : data};
    })};
    (async () => {
      await api.runExport(reader);
      let dialog = document.getElementById('markdown-select-modal');
      results.apiAnswer = dialog.textContent.includes('完整回答');
      dialog.querySelectorAll('button')[dialog.querySelectorAll('button').length - 2].click();
      await api.runExport(reader);
      dialog = document.getElementById('markdown-select-modal');
      Array.from(dialog.querySelectorAll('button')).find(button => button.textContent === '导出所选').click();
      results.apiMarkdown = downloaded.includes('**完整回答**') && downloaded.includes('第二段');
      results.requests = requests;
      document.getElementById('result').textContent = JSON.stringify(results);
    })().catch(error => { document.getElementById('result').textContent = JSON.stringify({error: String(error.stack || error)}); });
  } catch (error) {
    document.getElementById('result').textContent = JSON.stringify({error: String(error.stack || error)});
  }
  </script>`;

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatgpt-md-test-'));
try {
  const fixture = path.join(temp, 'fixture.html');
  fs.writeFileSync(fixture, html, 'utf8');
  const {pathToFileURL} = require('node:url');
  const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--user-data-dir=' + path.join(temp, 'profile'), '--dump-dom',
    pathToFileURL(fixture).href];
  if (process.env.CHROME_NO_SANDBOX === '1') args.unshift('--no-sandbox');
  const result = spawnSync(chrome, args, {encoding: 'utf8', timeout: 45000, maxBuffer: 10 * 1024 * 1024, windowsHide: true});
  if (result.error || result.status !== 0) throw result.error || new Error(result.stderr || 'Chrome failed: ' + result.status);
  const match = result.stdout.match(/<pre id="result">([^<]*)<\/pre>/);
  if (!match) throw new Error('Chrome did not return test results.');
  const decoded = match[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const actual = JSON.parse(decoded);
  if (actual.error) throw new Error(actual.error);
  const expected = questions.map((question, index) => [question, answers[index]]);
  for (const name of ['roles', 'copies', 'recovered']) {
    if (JSON.stringify(actual[name]) !== JSON.stringify(expected)) {
      throw new Error(name + ': ' + JSON.stringify(actual[name]));
    }
  }
  if (JSON.stringify(actual.cacheAnswers) !== JSON.stringify(['第一段', '第二段'])) {
    throw new Error('Repeated questions were lost or duplicated: ' + JSON.stringify(actual.cacheAnswers));
  }
  if (actual.uniqueSelectionKeys !== 2) throw new Error('Repeated questions share a selection key.');
  if (!actual.apiAnswer || !actual.apiMarkdown || actual.requests !== 2) {
    throw new Error('Current-conversation export or cache failed: ' + JSON.stringify(actual));
  }
  if (!actual.modalClosed || !actual.downloaded.includes(answers[0]) || !actual.downloaded.includes(answers[2]) ||
      actual.downloaded.includes(questions[1]) || actual.downloaded.includes(answers[1])) {
    throw new Error('Selection or Markdown export failed: ' + actual.downloaded);
  }
  console.log('PASS: Chrome DOM, selection, Markdown export, current-conversation API flow and cache.');
} finally {
  const resolved = path.resolve(temp);
  if (path.dirname(resolved) === path.resolve(os.tmpdir()) && path.basename(resolved).startsWith('chatgpt-md-test-')) {
    try { fs.rmSync(resolved, {recursive: true, force: true}); } catch {}
  }
}
