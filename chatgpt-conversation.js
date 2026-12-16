// Read only the conversation currently open in ChatGPT. The website's private
// endpoints can change, so callers must handle failure and offer a DOM fallback.
globalThis.ChatGPTMarkdownConversation = (() => {
    function getConversationId(pathname) {
        return pathname.match(/\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i)?.[1] || '';
    }

    function visibleMessageText(message) {
        if (!message || !['user', 'assistant'].includes(message.author?.role)) return '';
        const metadata = message.metadata || {};
        if (metadata.is_visually_hidden_from_conversation || metadata.is_hidden || metadata.is_user_system_message) return '';
        if (message.recipient && message.recipient !== 'all') return '';
        if (message.channel && !['final', 'commentary'].includes(message.channel)) return '';
        const content = message.content || {};
        if (!['text', 'multimodal_text', 'code'].includes(content.content_type)) return '';
        const parts = Array.isArray(content.parts) ? content.parts : [content.text];
        const text = parts.map(part => {
            if (typeof part === 'string') return part;
            if (!part || typeof part !== 'object') return '';
            if (typeof part.text === 'string') return part.text;
            if (part.content_type === 'image_asset_pointer') return '[图片附件]';
            if (part.content_type === 'audio_asset_pointer') return '[音频附件]';
            return '';
        }).filter(Boolean).join('\n\n').trim();
        if (!text) return '';
        if (content.content_type === 'code') {
            const language = typeof content.language === 'string' ? content.language.replace(/[^a-z0-9_+-]/gi, '') : '';
            const longest = Math.max(0, ...(text.match(/`+/g) || []).map(run => run.length));
            const fence = '`'.repeat(Math.max(3, longest + 1));
            return `${fence}${language}\n${text}\n${fence}`;
        }
        return text;
    }

    function extractPairs(data) {
        const mapping = data?.mapping;
        if (!mapping || typeof mapping !== 'object' || !data.current_node) {
            throw new Error('对话数据格式无法识别');
        }
        const branch = [];
        const visited = new Set();
        let id = data.current_node;
        while (id) {
            if (visited.has(id) || !mapping[id]) throw new Error('对话分支不完整');
            visited.add(id);
            const node = mapping[id];
            branch.push(node);
            id = node.parent;
        }
        const pairs = [];
        let current = null;
        branch.reverse().forEach(node => {
            const message = node.message;
            const text = visibleMessageText(message);
            if (!text) return;
            if (message.author.role === 'user') {
                if (current) pairs.push(current);
                current = {questionMarkdown: text, answerMarkdown: ''};
            } else if (current) {
                current.answerMarkdown += (current.answerMarkdown ? '\n\n' : '') + text;
            }
        });
        if (current) pairs.push(current);
        return pairs;
    }

    async function readCurrentConversation(id, fetcher = fetch) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
            throw new Error('没有找到当前对话编号');
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20000);
        const options = {credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: controller.signal};
        try {
            const sessionResponse = await fetcher('https://chatgpt.com/api/auth/session', options);
            if (!sessionResponse.ok) throw new Error('无法读取登录状态');
            const session = await sessionResponse.json();
            if (!session.accessToken) throw new Error('登录状态不可用');
            const response = await fetcher(`https://chatgpt.com/backend-api/conversation/${id}`, {
                ...options, headers: {Authorization: `Bearer ${session.accessToken}`}
            });
            if (!response.ok) throw new Error(`对话读取失败（${response.status}）`);
            const pairs = extractPairs(await response.json());
            if (!pairs.length) throw new Error('对话中没有可导出的问答');
            if (pairs.length > 1 && !pairs.some(pair => pair.answerMarkdown)) {
                throw new Error('对话数据中未识别到回答');
            }
            return pairs;
        } finally {
            clearTimeout(timer);
        }
    }

    return {getConversationId, extractPairs, readCurrentConversation};
})();
