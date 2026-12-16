const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../chatgpt-conversation.js');
const api = globalThis.ChatGPTMarkdownConversation;
const id = '11111111-2222-4333-8444-555555555555';

function message(role, text, extra = {}) {
  return {author: {role}, content: {content_type: 'text', parts: [text]}, ...extra};
}

function sample() {
  return {
    current_node: 'answer2',
    mapping: {
      root: {parent: null, message: null},
      q1: {parent: 'root', message: message('user', '第一个问题')},
      old: {parent: 'q1', message: message('assistant', '已放弃的回答')},
      thought: {parent: 'q1', message: message('assistant', '隐藏推理', {channel: 'analysis'})},
      tool: {parent: 'thought', message: message('tool', '工具输出')},
      answer1: {parent: 'tool', message: message('assistant', '**第一条回答**', {channel: 'final'})},
      q2: {parent: 'answer1', message: {author: {role: 'user'}, content: {
        content_type: 'multimodal_text', parts: ['第二个问题', {content_type: 'image_asset_pointer'}]
      }}},
      hidden: {parent: 'q2', message: message('assistant', '隐藏内容', {metadata: {is_visually_hidden_from_conversation: true}})},
      answer2: {parent: 'hidden', message: message('assistant', '第二条回答')}
    }
  };
}

test('extracts the active branch, preserving Markdown and excluding hidden/tool messages', () => {
  assert.deepEqual(api.extractPairs(sample()), [
    {questionMarkdown: '第一个问题', answerMarkdown: '**第一条回答**'},
    {questionMarkdown: '第二个问题\n\n[图片附件]', answerMarkdown: '第二条回答'}
  ]);
});

test('handles code, multiple visible assistant messages, and unanswered questions', () => {
  const data = sample();
  data.mapping.answer2.message = {author: {role: 'assistant'}, content: {
    content_type: 'code', language: 'python', text: 'print(1)'
  }};
  data.mapping.end = {parent: 'answer2', message: message('user', '等待回答')};
  data.current_node = 'end';
  const pairs = api.extractPairs(data);
  assert.equal(pairs[1].answerMarkdown, '```python\nprint(1)\n```');
  assert.equal(pairs[2].answerMarkdown, '');
});

test('rejects incomplete or cyclic branches and accepts project conversation paths', () => {
  assert.equal(api.getConversationId('/g/project/c/' + id), id);
  assert.equal(api.getConversationId('/c/not-an-id'), '');
  const data = sample();
  data.mapping.root.parent = 'answer2';
  assert.throws(() => api.extractPairs(data), /分支不完整/);
  delete data.mapping.root;
  assert.throws(() => api.extractPairs(data), /分支不完整/);
});

test('requests only the current conversation on the same origin', async () => {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({url, options});
    return {ok: true, json: async () => url.endsWith('/api/auth/session') ? {accessToken: 'test-token'} : sample()};
  };
  const pairs = await api.readCurrentConversation(id, fetcher);
  assert.equal(pairs.length, 2);
  assert.deepEqual(calls.map(call => call.url), ['https://chatgpt.com/api/auth/session', 'https://chatgpt.com/backend-api/conversation/' + id]);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
  for (const call of calls) {
    assert.equal(call.options.credentials, 'same-origin');
    assert.equal(call.options.redirect, 'error');
  }
});

test('fails safely for invalid IDs, missing sessions and denied conversations', async () => {
  let calls = 0;
  await assert.rejects(api.readCurrentConversation('../other', async () => { calls++; }), /编号/);
  assert.equal(calls, 0);
  await assert.rejects(api.readCurrentConversation(id, async () => ({ok: true, json: async () => ({})})), /登录状态/);
  await assert.rejects(api.readCurrentConversation(id, async url => url.endsWith('/api/auth/session')
    ? {ok: true, json: async () => ({accessToken: 'test-token'})}
    : {ok: false, status: 403}), /403/);
});
