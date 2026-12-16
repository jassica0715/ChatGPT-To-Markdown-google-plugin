/**
 * @Author Ye bv
 * @Time 2024/2/8 15:02
 * @Description
 * Modified in this fork for the updated ChatGPT website, Q&A selection, and history export.
 */

// 全局变量，用于跟踪按钮显示状态
let shouldShowExportButton = true;
let isGrok = false;
let isGemini = false;
let isChatGPT = false;
// Keep the loaded conversation in this tab so closing and reopening the picker is instant.
const conversationPairCache = new Map();
const currentChatGPTRequests = new Map();
const currentChatGPTCache = new Map();
// 监听来自 popup.js 的消息，实现按下按钮后导出或复制聊天记录
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "exportChatAsMarkdown") {
        exportChatAsMarkdown();
    }
    if (request.action === "copyChatAsMarkdown") {
        copyChatAsMarkdown();
    }
    if (request.action === "toggleExportButton") {
        shouldShowExportButton = request.show;
        toggleExportButtonVisibility();
        sendResponse({success: true});
    }
    // 新增：查询当前按钮状态
    if (request.action === "getButtonStatus") {
        sendResponse({show: shouldShowExportButton});
    }
    return true; // 保持消息通道开放，以便异步响应
});

// 在页面加载完成后执行
window.onload = () => {
    // 默认创建按钮
    createExportButton();

    // 定时检查并重新插入按钮（如果应该显示）
    setInterval(() => {
        if (shouldShowExportButton && !document.getElementById('export-chat')) {
            createExportButton();
        } else if (!shouldShowExportButton && document.getElementById('export-chat')) {
            document.getElementById('export-chat').remove();
        }
    }, 1000); // 每秒检查一次
};

// 切换导出按钮的可见性
function toggleExportButtonVisibility() {
    const existingButton = document.getElementById('export-chat');

    if (shouldShowExportButton) {
        // 如果应该显示按钮但不存在，则创建它
        if (!existingButton) {
            createExportButton();
        }
    } else {
        // 如果不应该显示按钮但存在，则移除它
        if (existingButton) {
            existingButton.remove();
        }
    }
}

// 获取对话内容的元素
function getConversationElements() {
    const currentUrl = window.location.href;
    if (currentUrl.includes("openai.com") || currentUrl.includes("chatgpt.com")) {
        // ChatGPT 的对话选择器 - Select all message containers
        isChatGPT = true;
        const messagesById = document.querySelectorAll('div[data-message-id]');
        if (messagesById.length > 0) return messagesById;
        const messagesByRole = document.querySelectorAll('[data-message-author-role]');
        if (messagesByRole.length > 0) return messagesByRole;
        const conversationTurns = document.querySelectorAll('[data-testid*="conversation-turn"]');
        if (conversationTurns.length > 0) return conversationTurns;
        const articles = document.querySelectorAll('main article');
        if (articles.length > 0) return articles;
        const conversationRegions = Array.from(document.querySelectorAll('[role="region"]')).filter(region => {
            const labelledBy = region.getAttribute('aria-labelledby');
            const label = region.getAttribute('aria-label') ||
                (labelledBy ? document.getElementById(labelledBy)?.textContent : '') || '';
            return /conversation|对话|聊天内容/i.test(label);
        });
        if (conversationRegions.length > 0) return conversationRegions;
        return document.querySelectorAll('div[data-message-id]');
    } else if (currentUrl.includes("grok.com")) {
        // Grok 的对话选择器：选择所有消息泡泡 (Keep as is, verify if Grok changed)
        isGrok = true;
        return document.querySelectorAll('div.message-bubble');
    } else if (currentUrl.includes("gemini.google.com")) {
        // Gemini 的对话选择器：选择所有消息容器 —— infinite-scroller 下的第一个div
        isGemini = true;
        result = [];
        // 取出所有的 user-query-content 和 model-response
        const userQueries = document.querySelectorAll('user-query-content');
        const modelResponses = document.querySelectorAll('model-response');
        // 按照顺序将 user-query-content 和 model-response 组合成一对
        for (let i = 0; i < userQueries.length; i++) {
            if (i < modelResponses.length) {
                result.push(userQueries[i]);
                result.push(modelResponses[i]);
            } else {
                result.push(userQueries[i]);
            }
        }
        return result;
    }
    return [];
}

function getAccessibleConversationRegions() {
    return Array.from(document.querySelectorAll('[role="region"]')).filter(region => {
        const labelledBy = region.getAttribute('aria-labelledby');
        const label = region.getAttribute('aria-label') ||
            (labelledBy ? document.getElementById(labelledBy)?.textContent : '') || '';
        return /conversation|对话|聊天内容/i.test(label);
    });
}

function getMessageCopyButtons(root) {
    return Array.from(root.querySelectorAll('button, [role="button"]')).filter(button => {
        const labels = [button.getAttribute('aria-label'), button.title, button.textContent];
        return labels.some(label => /^(复制|复制消息|copy|copy message)$/i.test((label || '').trim())) ||
            /^(copy-button|copy-message-button)$/i.test(button.getAttribute('data-testid') || '');
    });
}

function getMessageRoleMarkers(root) {
    return Array.from(root.querySelectorAll('button, [role="button"]')).map(button => {
        const label = [button.getAttribute('aria-label'), button.title, button.textContent, button.getAttribute('data-testid')]
            .filter(Boolean).join(' ').trim();
        if (/编辑消息|edit message|edit-message/i.test(label)) return {button, role: 'user'};
        if (/朗读|read aloud|play audio|播放音频|read-aloud/i.test(label)) return {button, role: 'assistant'};
        return null;
    }).filter(Boolean);
}

function findMessageContainer(button, region, markerFinder, expectedRole) {
    const turn = button.closest('[data-testid*="conversation-turn"]');
    const boundary = turn || region;
    let container = button.parentElement;
    while (container) {
        const markers = markerFinder(container);
        if (expectedRole && markers.some(marker => marker.role !== expectedRole)) return null;
        if (markers.length > 0) {
            const contentClone = container.cloneNode(true);
            contentClone.querySelectorAll('button, [role="button"], nav, svg, textarea, input').forEach(node => node.remove());
            if ((contentClone.textContent || '').trim()) return container;
        }
        if (container === boundary) break;
        container = container.parentElement;
    }
    return null;
}

function getCleanMessageHtml(element) {
    const clone = element.cloneNode(true);
    clone.querySelectorAll('button, [role="button"], nav, svg, textarea, input').forEach(node => node.remove());
    return clone.innerHTML.trim();
}

function getCleanRoleMessageHtml(element) {
    const clone = element.cloneNode(true);
    const role = element.getAttribute('data-message-author-role');
    clone.querySelectorAll('[data-message-author-role]').forEach(node => {
        if (node.getAttribute('data-message-author-role') !== role) node.remove();
    });
    clone.querySelectorAll('button, [role="button"], nav, svg, textarea, input').forEach(node => node.remove());
    return clone.innerHTML.trim();
}

function pairMessageItems(messages) {
    const pairs = [];
    let current = null;
    messages.forEach((message, index) => {
        const role = message.role || (index % 2 === 0 ? 'user' : 'assistant');
        if (role === 'user') {
            if (current && (current.questionHtml || current.answerHtml)) pairs.push(current);
            current = {questionHtml: message.html, answerHtml: ''};
        } else {
            if (!current) current = {questionHtml: '', answerHtml: ''};
            current.answerHtml += message.html;
        }
    });
    if (current && (current.questionHtml || current.answerHtml)) pairs.push(current);
    return pairs;
}

function getConversationPairsFromRegion(region) {
    const roleMarkers = getMessageRoleMarkers(region);
    const copyButtons = getMessageCopyButtons(region);
    const messages = [];
    const seen = new Set();

    const appendMessage = (button, role, markerFinder) => {
        const container = findMessageContainer(button, region, markerFinder, role);
        if (!container || seen.has(container)) return;
        seen.add(container);
        const html = getCleanMessageHtml(container);
        if (html) messages.push({html, role, element: container});
    };

    if (roleMarkers.length) {
        roleMarkers.forEach(marker => appendMessage(marker.button, marker.role, getMessageRoleMarkers));
        // A response can temporarily lack its action toolbar. ChatGPT still renders
        // its Markdown body in many layouts, so recover bodies between marked turns.
        if (messages.some(message => message.role === 'user')) {
            const bodies = Array.from(region.querySelectorAll('.markdown, .prose'));
            bodies.forEach(body => {
                if (body.closest('nav, aside, [role="dialog"], [contenteditable="true"]')) return;
                if (bodies.some(parent => parent !== body && parent.contains(body))) return;
                if (messages.some(message => message.element.contains(body) || body.contains(message.element))) return;
                const html = getCleanMessageHtml(body);
                if (html && (body.textContent || '').trim()) messages.push({html, role: 'assistant', element: body});
            });
            messages.sort((a, b) => {
                if (a.element === b.element) return 0;
                return a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
            });
        }
    } else {
        copyButtons.forEach(button => appendMessage(button, '', getMessageCopyButtons));
    }

    if (!messages.length) {
        const html = getCleanMessageHtml(region);
        return html ? [{questionHtml: '', answerHtml: html, wholeRegion: true}] : [];
    }
    return pairMessageItems(messages);
}
function getConversationPairs(elements) {
    const list = Array.from(elements || []);
    const region = list.find(element => element.getAttribute?.('role') === 'region');
    if (region) return getConversationPairsFromRegion(region);

    if (list.length && list.every(element => element.matches?.('div[data-message-id]'))) {
        const messageItems = list.map(element => ({
            role: element.getAttribute('data-message-author-role') || '',
            html: getCleanMessageHtml(element)
        }));
        const allRolesKnown = messageItems.every(message => message.role === 'user' || message.role === 'assistant');
        return pairMessageItems(allRolesKnown ? messageItems : messageItems.map(message => ({...message, role: ''})));
    }

    const roleMessages = list.filter(element => {
        const role = element.getAttribute?.('data-message-author-role');
        return role === 'user' || role === 'assistant';
    });
    if (roleMessages.length) {
        return pairMessageItems(roleMessages.map(element => ({
            role: element.getAttribute('data-message-author-role'),
            html: getCleanMessageHtml(element)
        })));
    }

    const messages = list.map(element => ({html: getCleanMessageHtml(element), role: ''}));
    return pairMessageItems(messages);
}

function getChatGPTMessages() {
    const roleSelector = '[data-message-author-role="user"], [data-message-author-role="assistant"]';
    const roleElements = Array.from(document.querySelectorAll(roleSelector));
    const messageItems = roleElements.map(element => ({
        element,
        role: element.getAttribute('data-message-author-role'),
        html: getCleanRoleMessageHtml(element)
    }));

    // Some ChatGPT layouts expose a role for one side of a pair but not the other.
    // Fill only missing roles using the controls attached to each conversation turn.
    const region = document.querySelector('main') || getAccessibleConversationRegions()[0] || document.body;
    const seenFallbackContainers = new Set();
    getMessageRoleMarkers(region).forEach(marker => {
        const turn = marker.button.closest('[data-testid*="conversation-turn"]') || region;
        const roleSelectorForTurn = `[data-message-author-role="${marker.role}"]`;
        if (turn.matches?.(roleSelectorForTurn) || turn.querySelector(roleSelectorForTurn)) return;
        const container = findMessageContainer(marker.button, turn, getMessageRoleMarkers, marker.role) || (turn !== region ? turn : null);
        if (!container || seenFallbackContainers.has(container)) return;
        seenFallbackContainers.add(container);
        const html = getCleanMessageHtml(container);
        if (html) messageItems.push({element: container, role: marker.role, html});
    });

    messageItems.sort((a, b) => {
        if (a.element === b.element) return 0;
        const relation = a.element.compareDocumentPosition(b.element);
        return relation & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    return messageItems;
}

function removeSpeakerLabelLines(markdown) {
    return markdown
        .replace(/(^|\n)[ \t]*(?:#{1,6}[ \t]*)?(?:你[ \t]*说|ChatGPT[ \t]*说|You[ \t]+said|ChatGPT[ \t]+said)[ \t]*[:：][ \t]*(?:你|ChatGPT|You)?[ \t]*(?=\n|$)/gim, '$1')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function getMarkdownFromPairs(pairs) {
    return pairs.map(pair => {
        const question = getPairQuestionMarkdown(pair);
        const answer = getPairAnswerMarkdown(pair);
        let output = '';
        if (question) output += `\n# 用户问题\n${question}`;
        if (answer) output += `\n# 回答\n${answer}`;
        return output;
    }).join('\n');
}

function getPairQuestionMarkdown(pair) {
    return pair.questionMarkdown ?? (pair.questionHtml ? removeSpeakerLabelLines(htmlToMarkdown(pair.questionHtml)) : '');
}

function getPairAnswerMarkdown(pair) {
    return pair.answerMarkdown ?? (pair.answerHtml ? removeSpeakerLabelLines(htmlToMarkdown(pair.answerHtml)) : '');
}

function getMarkdownFromElements(elements) {
    return getMarkdownFromPairs(getConversationPairs(elements));
}
// 复制聊天记录为 Markdown 格式
async function copyChatAsMarkdown() {
    let markdownContent = "";
    let sourceNotice = '';
    const source = getCurrentChatGPTSource();
    if (source) {
        try {
            markdownContent = getMarkdownFromPairs(await readCurrentChatGPTPairs(source));
        } catch {
            sourceNotice = '无法读取完整对话，以下内容仅来自页面，可能缺少回答。';
        }
    }
    if (!markdownContent) {
        if (window.location.hostname === 'chatgpt.com') {
            markdownContent = getMarkdownFromPairs(getLoadedPairsForPage().pairs);
        } else {
            markdownContent = getMarkdownFromElements(getConversationElements());
        }
    }

    markdownContent = markdownContent.replace(/&amp;/g, '&');
    if (!markdownContent) {
        const counts = {
            role: document.querySelectorAll('[data-message-author-role]').length,
            turn: document.querySelectorAll('[data-testid*="conversation-turn"]').length,
            article: document.querySelectorAll('main article').length,
            region: document.querySelectorAll('[role="region"]').length,
            messageId: document.querySelectorAll('div[data-message-id]').length
        };
        alert(`未找到对话内容。匹配数量：role=${counts.role}, turn=${counts.turn}, article=${counts.article}, region=${counts.region}, messageId=${counts.messageId}。`);
        return;
    }

    // 检查是否已经存在模态框
    if (document.getElementById('markdown-modal')) return;

    // 创建模态背景
    const modal = document.createElement('div');
    modal.id = 'markdown-modal';
    Object.assign(modal.style, {
        position: 'fixed',
        top: '0',
        left: '0',
        width: '100%',
        height: '100%',
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: '1000'
    });

    // 创建模态内容容器
    const modalContent = document.createElement('div');
    Object.assign(modalContent.style, {
        backgroundColor: '#fff',
        color: '#000',
        padding: '20px',
        borderRadius: '8px',
        width: '50%',
        height: '80%',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 2px 10px rgba(0,0,0,0.1)',
        overflow: 'hidden'
    });

    // 创建文本区域
    const textarea = document.createElement('textarea');
    textarea.value = markdownContent;
    Object.assign(textarea.style, {
        flex: '1',
        resize: 'none',
        width: '100%',
        padding: '10px',
        fontSize: '14px',
        fontFamily: 'monospace',
        marginBottom: '10px',
        boxSizing: 'border-box',
        color: '#000',
        backgroundColor: '#f9f9f9',
        border: '1px solid #ccc',
        borderRadius: '4px'
    });
    textarea.setAttribute('readonly', true);

    // 创建按钮容器
    const buttonContainer = document.createElement('div');
    Object.assign(buttonContainer.style, {
        display: 'flex',
        justifyContent: 'flex-end'
    });

    // 创建复制按钮
    const copyButton = document.createElement('button');
    copyButton.textContent = '复制';
    Object.assign(copyButton.style, {
        padding: '8px 16px',
        fontSize: '14px',
        cursor: 'pointer',
        backgroundColor: '#28A745',
        color: '#fff',
        border: 'none',
        borderRadius: '4px',
        marginRight: '10px'
    });

    // 创建关闭按钮
    const closeButton = document.createElement('button');
    closeButton.textContent = '关闭';
    Object.assign(closeButton.style, {
        padding: '8px 16px',
        fontSize: '14px',
        cursor: 'pointer',
        backgroundColor: '#007BFF',
        color: '#fff',
        border: 'none',
        borderRadius: '4px'
    });

    buttonContainer.appendChild(copyButton);
    buttonContainer.appendChild(closeButton);
    if (sourceNotice) {
        const notice = document.createElement('div');
        notice.textContent = sourceNotice;
        Object.assign(notice.style, {color: '#8a5a00', marginBottom: '8px'});
        modalContent.appendChild(notice);
    }
    modalContent.appendChild(textarea);
    modalContent.appendChild(buttonContainer);
    modal.appendChild(modalContent);
    document.body.appendChild(modal);

    textarea.focus();

    copyButton.addEventListener('click', () => {
        textarea.select();
        navigator.clipboard.writeText(textarea.value)
            .then(() => {
                copyButton.textContent = '已复制';
                setTimeout(() => {
                    copyButton.textContent = '复制';
                }, 2000);
            })
            .catch(err => console.error('复制失败', err));
    });

    closeButton.addEventListener('click', () => {
        document.body.removeChild(modal);
    });

    const escListener = (e) => {
        if (e.key === 'Escape' && document.getElementById('markdown-modal')) {
            document.body.removeChild(modal);
            document.removeEventListener('keydown', escListener);
        }
    };
    document.addEventListener('keydown', escListener);

    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            document.body.removeChild(modal);
            document.removeEventListener('keydown', escListener);
        }
    });
}

// 创建导出按钮
function createExportButton() {
    const exportButton = document.createElement('button');
    exportButton.textContent = 'Export Chat';
    exportButton.id = 'export-chat';
    const styles = {
        position: 'fixed',
        height: '36px',
        top: '10px',
        right: '35%',
        zIndex: '10000',
        padding: '10px',
        backgroundColor: '#4cafa3',
        color: 'white',
        border: 'none',
        borderRadius: '5px',
        cursor: 'pointer',
        textAlign: 'center',
        lineHeight: '16px'
    };
    document.body.appendChild(exportButton);
    Object.assign(exportButton.style, styles);
    exportButton.addEventListener('click', () => exportChatAsMarkdown());
}

// 导出聊天记录为 Markdown 格式
function waitForConversationUpdate(region, timeoutMs = 1400) {
    return new Promise(resolve => {
        let settleTimer;
        let maxTimer;
        const observer = new MutationObserver(() => {
            clearTimeout(settleTimer);
            settleTimer = setTimeout(done, 450);
        });
        function done() {
            observer.disconnect();
            clearTimeout(settleTimer);
            clearTimeout(maxTimer);
            resolve();
        }
        observer.observe(region, {childList: true, subtree: true, characterData: true});
        settleTimer = setTimeout(done, 850);
        maxTimer = setTimeout(done, timeoutMs);
    });
}

function findConversationScroller(region) {
    const candidates = [region, ...region.querySelectorAll('*')];
    let ancestor = region.parentElement;
    while (ancestor && ancestor !== document.body) {
        candidates.push(ancestor);
        ancestor = ancestor.parentElement;
    }
    const scrollable = candidates.filter(element => {
        const style = getComputedStyle(element);
        return element.scrollHeight > element.clientHeight + 40 && /(auto|scroll)/.test(style.overflowY);
    });
    if (scrollable.length) return scrollable.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    return document.scrollingElement || document.documentElement;
}

function setConversationScrollTop(scroller) {
    if (scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body) {
        window.scrollTo(0, 0);
        window.dispatchEvent(new Event('scroll'));
    } else {
        scroller.scrollTop = 0;
        scroller.dispatchEvent(new Event('scroll', {bubbles: true}));
    }
}

function getLoadedPairsForPage() {
    isChatGPT = /chatgpt\.com|openai\.com/i.test(window.location.hostname);
    const region = (isChatGPT ? document.querySelector('main') : null) || getAccessibleConversationRegions()[0];
    if (isChatGPT) {
        if (region) {
            const markerPairs = getConversationPairsFromRegion(region);
            const correctlyPaired = markerPairs.some(pair => pair.questionHtml && pair.answerHtml && !pair.wholeRegion);
            if (correctlyPaired) return {region, pairs: markerPairs};
        }
        const messages = getChatGPTMessages();
        if (messages.length) return {region: region || null, pairs: pairMessageItems(messages)};
        const messagesById = document.querySelectorAll('div[data-message-id]');
        if (messagesById.length) return {region: region || null, pairs: getConversationPairs(messagesById)};
    }
    if (region) return {region, pairs: getConversationPairsFromRegion(region)};
    return {region: null, pairs: getConversationPairs(getConversationElements())};
}

function makePairKey(pair) {
    const question = getPairQuestionMarkdown(pair).replace(/\s+/g, ' ').trim();
    if (question) return `q:${question}`;
    const answer = getPairAnswerMarkdown(pair).replace(/\s+/g, ' ').trim();
    return `a:${answer}`;
}

function getPairSelectionKeys(pairs) {
    const occurrences = new Map();
    return pairs.map(pair => {
        const answer = getPairAnswerMarkdown(pair).replace(/\s+/g, ' ').trim();
        const base = JSON.stringify([makePairKey(pair), answer]);
        const occurrence = occurrences.get(base) || 0;
        occurrences.set(base, occurrence + 1);
        return JSON.stringify([base, occurrence]);
    });
}

function getConversationCacheKey() {
    const conversationId = window.location.pathname.match(/\/c\/([^/?#]+)/)?.[1];
    return `${window.location.hostname}:${conversationId || window.location.pathname}`;
}

function mergePairsIntoCache(entry, incomingPairs, direction = 'older') {
    const candidatesByKey = new Map();
    entry.pairs.forEach(pair => {
        const key = makePairKey(pair);
        if (!candidatesByKey.has(key)) candidatesByKey.set(key, []);
        candidatesByKey.get(key).push(pair);
    });
    const used = new Set();
    const added = [];
    incomingPairs.forEach(pair => {
        const key = makePairKey(pair);
        if (!key || key === 'a:') return;
        const candidates = (candidatesByKey.get(key) || []).filter(candidate => !used.has(candidate));
        const answerText = html => html ? removeSpeakerLabelLines(htmlToMarkdown(html)).replace(/\s+/g, ' ').trim() : '';
        const incomingAnswer = candidates.length ? answerText(pair.answerHtml) : '';
        const existing = candidates.find(candidate => {
            const currentAnswer = answerText(candidate.answerHtml);
            return !incomingAnswer || !currentAnswer || currentAnswer.startsWith(incomingAnswer) ||
                incomingAnswer.startsWith(currentAnswer);
        });
        if (existing) {
            used.add(existing);
            if (!existing.questionHtml && pair.questionHtml) existing.questionHtml = pair.questionHtml;
            if (pair.answerHtml && (!existing.answerHtml || pair.answerHtml.length > existing.answerHtml.length)) {
                existing.answerHtml = pair.answerHtml;
            }
            return;
        }
        added.push({...pair});
    });
    if (direction === 'older') entry.pairs.unshift(...added);
    else entry.pairs.push(...added);
    return added.length;
}

function showLoadingStatus() {
    const status = document.createElement('div');
    status.id = 'markdown-loading-status';
    status.textContent = '正在加载历史消息…';
    Object.assign(status.style, {
        position: 'fixed', top: '16px', left: '50%', transform: 'translateX(-50%)',
        zIndex: '2147483647', background: '#222', color: '#fff', padding: '10px 16px',
        borderRadius: '8px', font: '14px Arial, sans-serif', boxShadow: '0 4px 16px rgba(0,0,0,.25)'
    });
    document.body.appendChild(status);
    return status;
}

async function loadAllLoadedHistory() {
    const initial = getLoadedPairsForPage();
    if (!isChatGPT) return {pairs: initial.pairs, complete: true};
    if (!initial.region) return {pairs: initial.pairs, complete: false};

    const cacheKey = getConversationCacheKey();
    let cacheEntry = conversationPairCache.get(cacheKey);
    if (cacheEntry?.complete) {
        mergePairsIntoCache(cacheEntry, initial.pairs, 'newer');
        return {pairs: cacheEntry.pairs.map(pair => ({...pair})), complete: true, cached: true};
    }
    if (!cacheEntry) {
        cacheEntry = {pairs: [], complete: false};
        conversationPairCache.set(cacheKey, cacheEntry);
    }

    const status = showLoadingStatus();
    mergePairsIntoCache(cacheEntry, initial.pairs, 'newer');

    let snapshot = getLoadedPairsForPage();
    mergePairsIntoCache(cacheEntry, snapshot.pairs, 'newer');
    let scroller = findConversationScroller(initial.region);
    const savedScrollTop = scroller.scrollTop;
    let noProgress = 0;
    let passes = 0;
    const maxPasses = 60;

    try {
        while (noProgress < 3 && passes < maxPasses) {
            passes++;
            const region = getAccessibleConversationRegions()[0] || initial.region;
            if (!scroller?.isConnected) scroller = findConversationScroller(region);
            setConversationScrollTop(scroller);
            await waitForConversationUpdate(region);
            snapshot = getLoadedPairsForPage();
            const added = mergePairsIntoCache(cacheEntry, snapshot.pairs, 'older');
            status.textContent = `正在加载历史消息… 已找到 ${cacheEntry.pairs.length} 组`;
            noProgress = added ? 0 : noProgress + 1;
        }
    } finally {
        const region = getAccessibleConversationRegions()[0] || initial.region;
        const currentScroller = findConversationScroller(region);
        if (currentScroller === scroller || currentScroller === document.scrollingElement) {
            currentScroller.scrollTop = savedScrollTop;
        }
        status.remove();
    }

    cacheEntry.complete = passes < maxPasses;
    return {pairs: cacheEntry.pairs.map(pair => ({...pair})), complete: cacheEntry.complete};
}

function getCurrentChatGPTSource() {
    const api = globalThis.ChatGPTMarkdownConversation;
    if (!api || window.location.hostname !== 'chatgpt.com') return null;
    const id = api.getConversationId(window.location.pathname);
    return id ? {api, id} : null;
}

function getPageConversationSignature() {
    const text = document.querySelector('main')?.textContent || '';
    return `${text.length}:${text.slice(-2000)}`;
}

async function readCurrentChatGPTPairs(source, force = false) {
    const signature = getPageConversationSignature();
    const cached = currentChatGPTCache.get(source.id);
    if (!force && cached?.signature === signature) return cached.pairs;
    if (force) currentChatGPTCache.delete(source.id);
    if (currentChatGPTRequests.has(source.id)) return currentChatGPTRequests.get(source.id);
    const request = source.api.readCurrentConversation(source.id).then(pairs => {
        currentChatGPTCache.set(source.id, {signature, pairs});
        return pairs;
    }).finally(() => currentChatGPTRequests.delete(source.id));
    currentChatGPTRequests.set(source.id, request);
    return request;
}

async function exportChatAsMarkdown(force = false, selectionStates = null) {
    if (document.getElementById('markdown-select-modal')) return;
    const source = getCurrentChatGPTSource();
    let sourceNotice = '';
    if (source) {
        isChatGPT = true;
        const status = showLoadingStatus();
        status.textContent = '正在读取当前对话…';
        try {
            const pairs = await readCurrentChatGPTPairs(source, force);
            if (getCurrentChatGPTSource()?.id !== source.id) return;
            showExportSelection(pairs, true, selectionStates, '', true);
            return;
        } catch (error) {
            if (getCurrentChatGPTSource()?.id !== source.id) return;
            sourceNotice = `无法直接读取完整对话。当前仅显示页面识别结果，可能缺少回答。(${error.message || '读取失败'})`;
        } finally {
            status.remove();
        }
    }
    const current = getLoadedPairsForPage();
    let pairs = current.pairs;
    let historyComplete = true;
    if (isChatGPT) {
        const cacheKey = getConversationCacheKey();
        let entry = conversationPairCache.get(cacheKey);
        if (!entry) {
            entry = {pairs: [], complete: false};
            conversationPairCache.set(cacheKey, entry);
        }
        mergePairsIntoCache(entry, pairs, 'newer');
        pairs = entry.pairs.map(pair => ({...pair}));
        historyComplete = entry.complete;
    }
    if (!pairs.length) {
        const counts = {
            role: document.querySelectorAll('[data-message-author-role]').length,
            turn: document.querySelectorAll('[data-testid*="conversation-turn"]').length,
            article: document.querySelectorAll('main article').length,
            region: getAccessibleConversationRegions().length,
            messageId: document.querySelectorAll('div[data-message-id]').length
        };
        alert(`未找到对话内容。匹配数量：role=${counts.role}, turn=${counts.turn}, article=${counts.article}, region=${counts.region}, messageId=${counts.messageId}。`);
        return;
    }
    showExportSelection(pairs, historyComplete, selectionStates, sourceNotice);
}
function showExportSelection(pairs, historyLoaded = true, selectionStates = null, sourceNotice = '', fromChatGPT = false) {
    document.getElementById('markdown-select-modal')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'markdown-select-modal';
    Object.assign(overlay.style, {
        position: 'fixed', inset: '0', zIndex: '2147483647',
        background: 'rgba(0,0,0,.55)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', padding: '20px',
        fontFamily: 'Arial, sans-serif'
    });
    const panel = document.createElement('div');
    Object.assign(panel.style, {
        width: 'min(760px, 95vw)', maxHeight: '85vh', background: '#fff', color: '#222',
        borderRadius: '12px', boxShadow: '0 12px 40px rgba(0,0,0,.3)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden'
    });
    const heading = document.createElement('div');
    const answeredCount = pairs.filter(pair => getPairAnswerMarkdown(pair).trim()).length;
    heading.textContent = historyLoaded
        ? `选择要导出的问答（共 ${pairs.length} 组，识别到 ${answeredCount} 个回答）`
        : `选择要导出的问答（当前已加载 ${pairs.length} 组，识别到 ${answeredCount} 个回答）`;
    Object.assign(heading.style, {fontSize: '18px', fontWeight: '600', padding: '18px 20px 10px'});
    const controls = document.createElement('div');
    Object.assign(controls.style, {display: 'flex', flexWrap: 'wrap', gap: '8px', padding: '0 20px 12px'});
    if (fromChatGPT) {
        const sourceLabel = document.createElement('div');
        sourceLabel.textContent = '数据来源：ChatGPT 当前对话 · 扩展 5.8';
        Object.assign(sourceLabel.style, {fontSize: '13px', color: '#28743d', flexBasis: '100%'});
        controls.appendChild(sourceLabel);
    }
    if (sourceNotice) {
        const notice = document.createElement('div');
        notice.textContent = sourceNotice;
        Object.assign(notice.style, {fontSize: '13px', color: '#8a5a00', flexBasis: '100%'});
        controls.appendChild(notice);
    }
    if (isChatGPT && answeredCount < pairs.length) {
        const diagnosticsRoot = document.querySelector('main') || document.body;
        const roles = Array.from(diagnosticsRoot.querySelectorAll('[data-message-author-role]'));
        const userRoles = roles.filter(element => element.getAttribute('data-message-author-role') === 'user').length;
        const assistantRoles = roles.filter(element => element.getAttribute('data-message-author-role') === 'assistant').length;
        const markers = getMessageRoleMarkers(diagnosticsRoot);
        const diagnostic = document.createElement('div');
        diagnostic.textContent = `页面识别信息：角色节点 用户 ${userRoles} / 助手 ${assistantRoles}；消息控件 用户 ${markers.filter(item => item.role === 'user').length} / 助手 ${markers.filter(item => item.role === 'assistant').length}；消息 ID 节点 ${diagnosticsRoot.querySelectorAll('div[data-message-id]').length}`;
        Object.assign(diagnostic.style, {fontSize: '12px', color: '#8a5a00', padding: '0 20px 10px', flexBasis: '100%'});
        controls.appendChild(diagnostic);

        const probe = document.createElement('details');
        probe.open = false;
        Object.assign(probe.style, {fontSize: '11px', color: '#6b4d16', flexBasis: '100%', maxHeight: '130px', overflowY: 'auto'});
        const probeSummary = document.createElement('summary');
        probeSummary.textContent = 'DOM 单步信息（只含节点标签/类名/长度）';
        probe.appendChild(probeSummary);
        markers.forEach((marker, markerIndex) => {
            const chain = [];
            let node = marker.button;
            for (let depth = 0; node && node !== diagnosticsRoot && depth < 7; depth++, node = node.parentElement) {
                const className = typeof node.className === 'string' ? node.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
                const testId = node.getAttribute('data-testid') || '';
                const textLength = (node.textContent || '').trim().length;
                const controlCount = getMessageRoleMarkers(node).length;
                chain.push(`${node.tagName.toLowerCase()}${testId ? `[${testId}]` : ''}${className ? `.${className}` : ''}:text=${textLength},controls=${controlCount}`);
            }
            const line = document.createElement('div');
            line.textContent = `${markerIndex + 1}.${marker.role}: ${chain.join(' ← ')}`;
            probe.appendChild(line);
        });
        controls.appendChild(probe);
    }
    const list = document.createElement('div');
    Object.assign(list.style, {overflowY: 'auto', padding: '0 20px 12px', borderTop: '1px solid #eee'});
    const checkboxes = [];
    const selectionKeys = getPairSelectionKeys(pairs);

    pairs.forEach((pair, index) => {
        const row = document.createElement('label');
        Object.assign(row.style, {
            display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '12px 4px',
            borderBottom: '1px solid #eee', cursor: 'pointer', background: '#f3faf4'
        });
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        const pairKey = selectionKeys[index];
        checkbox.checked = selectionStates?.has(pairKey) ? selectionStates.get(pairKey) : true;
        row.style.background = checkbox.checked ? '#f3faf4' : '#fff';
        Object.assign(checkbox.style, {
            appearance: 'auto',
            WebkitAppearance: 'checkbox',
            display: 'inline-block',
            visibility: 'visible',
            opacity: '1',
            width: '18px',
            height: '18px',
            minWidth: '18px',
            margin: '3px 2px 0 0',
            flex: '0 0 18px',
            accentColor: '#328a43',
            cursor: 'pointer'
        });
        checkbox.addEventListener('change', () => {
            row.style.background = checkbox.checked ? '#f3faf4' : '#fff';
        });
        checkboxes.push(checkbox);
        const textWrap = document.createElement('span');
        const question = getPairQuestionMarkdown(pair).replace(/\s+/g, ' ').trim();
        const answer = getPairAnswerMarkdown(pair).replace(/\s+/g, ' ').trim();
        const title = document.createElement('strong');
        title.textContent = question ? `第 ${index + 1} 组：${question.slice(0, 110)}${question.length > 110 ? '…' : ''}` : `第 ${index + 1} 组对话`;
        const preview = document.createElement('div');
        preview.textContent = answer ? `回答：${answer.slice(0, 180)}${answer.length > 180 ? '…' : ''}` : (pair.wholeRegion ? '整段对话区域' : '暂无回答内容');
        Object.assign(preview.style, {fontSize: '13px', color: '#666', marginTop: '5px', lineHeight: '1.45'});
        textWrap.append(title, preview);
        row.append(checkbox, textWrap);
        list.appendChild(row);
    });

    function addSmallButton(label, action) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        Object.assign(button.style, {padding: '6px 10px', border: '1px solid #ccc', borderRadius: '6px', background: '#fff', cursor: 'pointer'});
        button.addEventListener('click', action);
        controls.appendChild(button);
        return button;
    }
    if (fromChatGPT) {
        addSmallButton('重新读取', () => {
            const previousSelection = new Map(selectionKeys.map((key, index) => [key, checkboxes[index].checked]));
            overlay.remove();
            exportChatAsMarkdown(true, previousSelection);
        });
    }
    if (sourceNotice) {
        addSmallButton('重试读取完整对话', () => {
            overlay.remove();
            exportChatAsMarkdown(true);
        });
    }
    if (isChatGPT && !historyLoaded) {
        const loadHistoryButton = addSmallButton('加载更早消息（可选）', async () => {
            const previousSelection = new Map(selectionKeys.map((key, index) => [key, checkboxes[index].checked]));
            loadHistoryButton.disabled = true;
            loadHistoryButton.textContent = '正在加载…';
            try {
                const result = await loadAllLoadedHistory();
                if (!overlay.isConnected) return;
                overlay.remove();
                showExportSelection(result.pairs, result.complete, previousSelection);
            } catch (error) {
                console.error('读取历史消息失败', error);
                loadHistoryButton.disabled = false;
                loadHistoryButton.textContent = '加载更早消息（重试）';
            }
        });
        loadHistoryButton.title = '只在需要更早的消息时加载；结果会缓存到当前页面。';
    }
    addSmallButton('全选', () => checkboxes.forEach(box => {
        box.checked = true;
        box.dispatchEvent(new Event('change'));
    }));
    addSmallButton('取消全选', () => checkboxes.forEach(box => {
        box.checked = false;
        box.dispatchEvent(new Event('change'));
    }));

    const footer = document.createElement('div');
    Object.assign(footer.style, {display: 'flex', justifyContent: 'flex-end', gap: '10px', padding: '14px 20px', borderTop: '1px solid #eee'});
    const cancel = document.createElement('button');
    cancel.textContent = '取消';
    const exportButton = document.createElement('button');
    exportButton.textContent = '导出所选';
    Object.assign(cancel.style, {padding: '9px 16px', border: '1px solid #bbb', borderRadius: '7px', background: '#fff', cursor: 'pointer'});
    Object.assign(exportButton.style, {padding: '9px 16px', border: '0', borderRadius: '7px', background: '#328a43', color: '#fff', cursor: 'pointer'});
    cancel.addEventListener('click', () => overlay.remove());
    exportButton.addEventListener('click', () => {
        const selected = pairs.filter((_, index) => checkboxes[index].checked);
        if (!selected.length) {
            alert('请至少选择一组问答。');
            return;
        }
        const markdown = getMarkdownFromPairs(selected).replace(/&amp;/g, '&');
        const title = document.querySelector('main h1')?.textContent?.trim() || '';
        const filename = (title || getConversationFilename() || 'chat-export').replace(/[\\/:*?"<>|]/g, '_');
        overlay.remove();
        download(markdown, `${filename}.md`, 'text/markdown');
    });
    footer.append(cancel, exportButton);
    panel.append(heading, controls, list, footer);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    function getConversationFilename() {
        if (isGrok) {
            const el = document.querySelector('.bg-button-ghost-hover');
            return el?.textContent?.trim() || '';
        }
        return '';
    }
}
// 下载函数
function download(data, filename, type) {
    var file = new Blob([data], {type: type});
    if (window.navigator.msSaveOrOpenBlob) {
        window.navigator.msSaveOrOpenBlob(file, filename);
    } else {
        var a = document.createElement('a'),
            url = URL.createObjectURL(file);
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        }, 0);
    }
}

// 将 HTML 转换为 Markdown
function htmlToMarkdown(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // 1. 处理公式
    // FIXME: Gemini 公式处理时渲染使用html前端渲染控制角标等，所以行内公式只能按照文本格式显示
    if (!isGemini) {
        doc.querySelectorAll('span.katex-html').forEach(element => element.remove());
    }
    doc.querySelectorAll('mrow').forEach(mrow => mrow.remove());
    doc.querySelectorAll('annotation[encoding="application/x-tex"]').forEach(element => {
        if (element.closest('.katex-display')) {
            const latex = element.textContent;
            // 删除latex两边的空格
            const trimmedLatex = latex.trim();
            element.replaceWith(`\n$$\n${trimmedLatex}\n$$\n`);
        } else {
            const latex = element.textContent;
            const trimmedLatex = latex.trim();
            element.replaceWith(`$${trimmedLatex}$`);
        }
    });

    // 2. 加粗处理
    doc.querySelectorAll('strong, b').forEach(bold => {
        const markdownBold = `**${bold.textContent}**`;
        bold.parentNode.replaceChild(document.createTextNode(markdownBold), bold);
    });

    // 3. 斜体处理
    doc.querySelectorAll('em, i').forEach(italic => {
        const markdownItalic = `*${italic.textContent}*`;
        italic.parentNode.replaceChild(document.createTextNode(markdownItalic), italic);
    });

    // 4. 行内代码处理
    doc.querySelectorAll('p code').forEach(code => {
        const markdownCode = `\`${code.textContent}\``;
        code.parentNode.replaceChild(document.createTextNode(markdownCode), code);
    });

    // 5. 链接处理
    doc.querySelectorAll('a').forEach(link => {
        const markdownLink = `[${link.textContent}](${link.href})`;
        link.parentNode.replaceChild(document.createTextNode(markdownLink), link);
    });

    // 6. 处理图片
    doc.querySelectorAll('img').forEach(img => {
        const markdownImage = `![${img.alt}](${img.src})`;
        img.parentNode.replaceChild(document.createTextNode(markdownImage), img);
    });

    // 7. 代码块处理
    if (isChatGPT) {
        doc.querySelectorAll('pre').forEach(pre => {
            const codeType = pre.querySelector('div > div:first-child')?.textContent || '';
            const markdownCode = pre.querySelector('div > div:nth-child(3) > code')?.textContent || pre.textContent;
            pre.innerHTML = `\n\`\`\`${codeType}\n${markdownCode}\n\`\`\``;
        });
    } else if (isGrok) {
        // 控制台打印
        // 选择 class="not-prose" 的 div
        doc.querySelectorAll('div.not-prose').forEach(div => {

            // 获取第一个子元素的文本内容
            const codeType = div.querySelector('div > div > span')?.textContent || '';
            // 获取第三个子元素的文本内容
            let markdownCode = div.querySelector('div > div:nth-child(3) > pre code')?.textContent || div.textContent;
            markdownCode = escapeCodeBlock(markdownCode); // escape < > 
            // 替换内容
            div.innerHTML = `\n\`\`\`${codeType}\n${markdownCode}\n\`\`\``;
        });
    } else if (isGemini) {
        // 取出class="code-block“
        doc.querySelectorAll('code-block').forEach(div => {
            const codeType = div.querySelector('div > div > span')?.textContent || '';
            const markdownCode = div.querySelector('div > div:nth-child(2) > div > pre')?.textContent || div.textContent;
            div.innerHTML = `\n\`\`\`${codeType}\n${markdownCode}\n\`\`\``;
        });
    }

    // 在處理程式碼塊時，把內容先 escape
    function escapeCodeBlock(content) {
        return content.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // 8. 处理列表
    doc.querySelectorAll('ul').forEach(ul => {
        let markdown = '';
        ul.querySelectorAll(':scope > li').forEach(li => {
            markdown += `- ${li.textContent.trim()}\n`;
        });
        ul.parentNode.replaceChild(document.createTextNode('\n' + markdown.trim()), ul);
    });

    doc.querySelectorAll('ol').forEach(ol => {
        let markdown = '';
        ol.querySelectorAll(':scope > li').forEach((li, index) => {
            markdown += `${index + 1}. ${li.textContent.trim()}\n`;
        });
        ol.parentNode.replaceChild(document.createTextNode('\n' + markdown.trim()), ol);
    });

    // 9. 标题处理
    for (let i = 1; i <= 6; i++) {
        doc.querySelectorAll(`h${i}`).forEach(header => {
            const markdownHeader = '\n' + `${'#'.repeat(i)} ${header.textContent}\n`;
            header.parentNode.replaceChild(document.createTextNode(markdownHeader), header);
        });
    }

    // 10. 段落处理
    doc.querySelectorAll('p').forEach(p => {
        const markdownParagraph = '\n' + p.textContent + '\n';
        p.parentNode.replaceChild(document.createTextNode(markdownParagraph), p);
    });

    // 11. 表格处理
    doc.querySelectorAll('table').forEach(table => {
        let markdown = '';
        table.querySelectorAll('thead tr').forEach(tr => {
            tr.querySelectorAll('th').forEach(th => {
                markdown += `| ${th.textContent} `;
            });
            markdown += '|\n';
            tr.querySelectorAll('th').forEach(() => {
                markdown += '| ---- ';
            });
            markdown += '|\n';
        });
        table.querySelectorAll('tbody tr').forEach(tr => {
            tr.querySelectorAll('td').forEach(td => {
                markdown += `| ${td.textContent} `;
            });
            markdown += '|\n';
        });
        table.parentNode.replaceChild(document.createTextNode('\n' + markdown.trim() + '\n'), table);
    });

    // 12. 处理引用块（只能处理一级引用，不能处理嵌套引用）
    doc.querySelectorAll('blockquote').forEach(blockquote => {
        const lines = blockquote.textContent.trim().split('\n');
        const markdownQuote = lines.map(line => `> ${line.trim()}`).join('\n');
        blockquote.parentNode.replaceChild(document.createTextNode('\n' + markdownQuote + '\n'), blockquote);
    });

    let markdown = doc.body.textContent || '';
    // 將連續 3 行以上空行壓縮成 2 行
    markdown = markdown.replace(/\n{3,}/g, '\n\n');
    return markdown.trim();

    // let markdown = doc.body.innerHTML.replace(/<[^>]*>/g, '');
    // markdown = markdown.replaceAll(/- &gt;/g, '- $\\gt$');
    // markdown = markdown.replaceAll(/>/g, '>');
    // markdown = markdown.replaceAll(/</g, '<');
    // markdown = markdown.replaceAll(/≥/g, '>=');
    // markdown = markdown.replaceAll(/≤/g, '<=');
    // markdown = markdown.replaceAll(/≠/g, '\\neq');

    // return markdown.trim();
}
