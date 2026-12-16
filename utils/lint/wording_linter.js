/**
 * Wording Linter
 * 職責：檢查投影片文字裡的「AI 味」，對應 docs/ANTI_AI_FLAVOR.md 標 🤖 的項目。
 *
 * - 只看文字內容，不看版面；全部是警告，引用、專有名詞或使用者指定的用語可以忽略
 * - 單頁檢查：流行語、填充句、對岸用語、簡體字、中文旁的半形標點、emoji、破折號
 * - 整份檢查：對比句型的總數、中英文間空格是否一致、最後一頁的主標題是不是只有「謝謝」
 *
 * 輸入是每頁的文字（每段 text 的內容與字級），不需要瀏覽器，方便單獨測試。
 */

const DOC = 'ANTI_AI_FLAVOR';

const CJK = '\\u3400-\\u4dbf\\u4e00-\\u9fff';

const BUZZWORDS_ZH = [
    '賦能', '抓手', '閉環', '賽道', '底層邏輯', '頂層設計', '顆粒度', '打造', '助力', '全方位', '一站式',
    '無縫', '極致', '顛覆', '革命性', '引領', '新篇章', '新紀元', '深度融合', '生態圈'
];
const BUZZWORDS_EN = /\b(unlock(?:s|ed|ing)?|empower(?:s|ed|ing|ment)?|revolutioni[sz](?:e|es|ed|ing)|elevat(?:e|es|ed|ing)|seamless(?:ly)?|leverag(?:e|es|ed|ing)|harness(?:es|ed|ing)?|robust|cutting[- ]edge|game[- ]chang(?:er|ers|ing)|next[- ]level|delv(?:e|es|ed|ing)|synerg(?:y|ies|istic))\b/gi;

const FILLERS = [
    /讓我們/g, new RegExp(`在這個[^，。！？\\n]{0,12}的?時代`, 'g'), /值得注意的是/g, /眾所周知/g, /總而言之/g,
    /綜上所述/g, /至關重要/g,
    /\bin today'?s (?:fast[- ]paced|rapidly|ever[- ]changing|digital)[^.\n]*/gi, /\blet'?s dive\b/gi, /\bit'?s worth noting\b/gi
];

// 對比句型：偶爾一次是正常寫法，整份出現兩次以上才警告
const CONTRASTS = [
    /不是[^。！？\n]{1,25}而是/g,
    /不(?:僅|只)(?:是)?[^。！？\n]{1,25}更(?:是)?/g,
    /\bnot (?:just|only|merely)\b[^.\n]{1,40}?\bbut\b/gi,
    /\bit'?s not\b[^.\n]{1,30}?,\s*it'?s\b/gi
];

// [對岸用語, 台灣用語]；用正規表示式排除台灣也會用的組合（落地窗、交互作用、演算法）
const MAINLAND_TERMS = [
    ['視頻', '影片'], ['質量', '品質'], ['信息', '資訊'], ['軟件', '軟體'], ['硬件', '硬體'], ['網絡', '網路'],
    ['默認', '預設'], ['鏈接', '連結'], ['屏幕', '螢幕'], ['激活', '啟用'], ['反饋', '回饋'], ['運營', '營運'],
    ['渠道', '通路'], ['落地(?![窗燈鏡])', '落實、上線'], ['對接', '銜接、串接'], ['智能', '智慧'],
    ['(?<!演)算法', '演算法'], ['數據庫', '資料庫'], ['服務器', '伺服器'], ['芯片', '晶片'], ['互聯網', '網路'],
    ['文檔', '文件'], ['交互(?!作用)', '互動'], ['性價比', 'CP 值']
].map(([from, to]) => ({ re: new RegExp(from, 'g'), to }));

// 只出現在簡體或只出現在繁體的常用字，用來判斷整份簡報的字體，以及找出混進繁體簡報的簡體字
const SIMPLIFIED_ONLY = '这们个为时说国会发对现实经业动关门问题应级产开长东书车马认让设计话语读请证试该过还进从么样见间区观边联线组织网络数据库软视频质页务员报场优势价销户项将万亿营运战统';
const TRADITIONAL_ONLY = '這們個為時說國會發對現實經業動關門問題應級產開長東書車馬認讓設計話語讀請證試該過還進從麼樣見間區觀邊聯線組織網絡數據庫軟視頻質頁務員報場優勢價銷戶項將萬億營運戰統';
const countChars = (text, set) => [...text].filter(c => set.includes(c)).length;

const HALF_WIDTH_PUNCT = new RegExp(`[${CJK}] *[,;:?!] *[${CJK}]?|[,;:?!] *[${CJK}]|[${CJK}]\\.(?![\\w.])`, 'g');
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/gu;
const EM_DASH = /—+/g;
const SPACED = new RegExp(`[${CJK}] +[A-Za-z]|[A-Za-z] +[${CJK}]`, 'g');
const TIGHT = new RegExp(`[${CJK}][A-Za-z]|[A-Za-z][${CJK}]`, 'g');
// 警告裡引用的片段：從交界往外取到整個詞（「使用AI工具」而不是「用A」）
const SPACED_WORDS = new RegExp(`[${CJK}]{1,4} +[A-Za-z]+(?: +[${CJK}]{1,4})?|[A-Za-z]+ +[${CJK}]{1,4}`, 'g');
const TIGHT_WORDS = new RegExp(`[${CJK}]{1,4}[A-Za-z]+[${CJK}]{0,4}|[A-Za-z]+[${CJK}]{1,4}`, 'g');

// 結尾頁主標題只有致謝或提問（比對前先拿掉空白與標點）
const CLOSING_ONLY = [
    /^(謝謝|感謝|多謝)(大家|各位|您)?(的)?(耐心)?(聆聽|收看|觀看|指教|參與|蒞臨)?$/,
    /^(thankyou|thanks)(for(your)?(attention|listening|watching|time))?$/,
    /^(q&a|qa|qanda|questions|anyquestions|問與答|提問|提問時間|歡迎提問|有問題嗎|theend|end|完)$/
];

const quote = s => `「${s}」`;
const unique = arr => [...new Set(arr)];
const matchesOf = (text, re) => text.match(re) || [];
const snippets = (text, re) => unique(matchesOf(text, re).map(m => m.trim())).slice(0, 3).map(quote).join('、');

/**
 * 單頁的文字檢查
 * @param {string} text - 這頁所有文字，段落之間以換行分開
 * @param {boolean} traditional - 整份簡報是繁體中文時才檢查對岸用語與簡體字
 */
function lintSlideWording(text, traditional) {
    const warnings = [];

    const buzz = unique([
        ...BUZZWORDS_ZH.filter(w => text.includes(w)),
        ...matchesOf(text, BUZZWORDS_EN).map(w => w.toLowerCase())
    ]);
    if (buzz.length) {
        warnings.push(`流行語 ${buzz.map(quote).join('、')}：換成具體的動作、對象或結果，見 ${DOC}「三、文字」；引用或專有名詞可忽略`);
    }

    const fillers = unique(FILLERS.flatMap(re => matchesOf(text, re).map(m => m.trim())));
    if (fillers.length) {
        warnings.push(`AI 常用的填充句 ${fillers.slice(0, 3).map(quote).join('、')}：刪掉通常更有力，見 ${DOC}「三、文字」`);
    }

    if (traditional) {
        const terms = MAINLAND_TERMS.flatMap(({ re, to }) => matchesOf(text, re).map(m => `${quote(m)}→${quote(to)}`));
        if (terms.length) {
            warnings.push(`對岸用語 ${unique(terms).join('、')}：觀眾在台灣時改用台灣用語，見 ${DOC}「台灣用語」；觀眾在中國大陸時可忽略`);
        }
        const simplified = unique([...text].filter(c => SIMPLIFIED_ONLY.includes(c)));
        if (simplified.length) warnings.push(`繁體簡報混入簡體字：${simplified.slice(0, 8).join('、')}`);
    }

    const punct = snippets(text, HALF_WIDTH_PUNCT);
    if (punct) warnings.push(`中文旁邊用了半形標點 ${punct}：改成全形（，。：；？！）`);

    const emoji = unique(matchesOf(text, EMOJI));
    if (emoji.length) {
        warnings.push(`使用了 emoji ${emoji.join('')}：不要用 emoji 當列點或裝飾，需要圖示時用 SVG 畫，見 docs/ICON_GUIDE.md；使用者指定時可忽略`);
    }

    const dashes = matchesOf(text, EM_DASH).length;
    if (dashes > 1) warnings.push(`這頁用了 ${dashes} 個破折號：一頁最多一次，多數時候改用逗號或冒號`);

    return warnings;
}

/**
 * 檢查整份簡報的文字
 * @param {{texts: {text: string, fontSize: number}[]}[]} slides - 依頁碼排序；text 內以換行分開各行
 * @returns {string[][]} 每頁的警告，順序與 slides 相同
 */
function lintWording(slides) {
    const pageText = slides.map(s => s.texts.map(t => t.text).join('\n'));
    const all = pageText.join('\n');
    const traditional = countChars(all, TRADITIONAL_ONLY) >= countChars(all, SIMPLIFIED_ONLY);
    const results = pageText.map(text => lintSlideWording(text, traditional));

    // 對比句型：整份兩次以上，警告每一個出現的頁面
    const contrastPerPage = pageText.map(text => CONTRASTS.flatMap(re => matchesOf(text, re)));
    const contrastTotal = contrastPerPage.reduce((n, m) => n + m.length, 0);
    if (contrastTotal >= 2) {
        contrastPerPage.forEach((found, i) => {
            if (!found.length) return;
            results[i].push(`「不是 A，而是 B」「不僅 A，更 B」這類對比句整份出現 ${contrastTotal} 次（這頁：${found.slice(0, 2).map(quote).join('、')}）：直接說 B，見 ${DOC}「三、文字」`);
        });
    }

    // 中英文之間的空格：兩種寫法都出現兩次以上時，警告用了少數寫法的頁面
    const spaced = pageText.map(t => matchesOf(t, SPACED).length);
    const tight = pageText.map(t => matchesOf(t, TIGHT).length);
    const spacedTotal = spaced.reduce((a, b) => a + b, 0), tightTotal = tight.reduce((a, b) => a + b, 0);
    if (spacedTotal >= 2 && tightTotal >= 2) {
        const minority = spacedTotal < tightTotal ? 'spaced' : (tightTotal < spacedTotal ? 'tight' : 'both');
        pageText.forEach((text, i) => {
            const flag = (minority !== 'tight' && spaced[i]) || (minority !== 'spaced' && tight[i]);
            if (!flag) return;
            results[i].push(`中英文之間的空格不一致：整份有 ${spacedTotal} 處加空格、${tightTotal} 處沒加（這頁：${snippets(text, minority === 'tight' ? TIGHT_WORDS : SPACED_WORDS) || snippets(text, TIGHT_WORDS)}），統一成一種寫法`);
        });
    }

    // 結尾頁：最大字級的那段文字每一行都只有致謝或提問（同時寫了結論就不警告）
    const last = slides[slides.length - 1];
    if (slides.length >= 2 && last.texts.length) {
        const maxSize = Math.max(...last.texts.map(t => t.fontSize));
        const headline = last.texts.filter(t => t.fontSize === maxSize).map(t => t.text).join('\n');
        const lines = headline.split('\n').map(line => line.replace(/[\s!！。.?？~～、,，:：]/g, '').toLowerCase()).filter(Boolean);
        const closingOnly = lines.length > 0 && lines.every(line => CLOSING_ONLY.some(re => re.test(line)));
        if (closingOnly) {
            results[results.length - 1].push(`結尾頁的主標題是${quote(headline.split('\n')[0])}：改成一句要觀眾帶走的結論，加上下一步（做什麼決定、找誰、何時）與聯絡方式，見 ${DOC}「二、內容與論證」；使用者或範本指定時可忽略`);
        }
    }

    return results;
}

module.exports = { lintWording };
