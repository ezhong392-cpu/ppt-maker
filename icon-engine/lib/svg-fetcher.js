import { SOURCES } from './source-registry.js';

/**
 * SVG Fetcher & Parser (通用版)
 * 負責從指定來源抓取原始 SVG 內容
 */
export class SvgFetcher {
    constructor() {
        this.cache = new Map();
    }

    /**
     * 將 Emoji 字元轉為 Twemoji 檔名格式 (如: 🚐 -> 1f690)
     */
    getTwemojiFileName(emoji) {
        return [...emoji]
            .map(c => c.codePointAt(0).toString(16))
            .filter(c => c !== 'fe0f')
            .join('-');
    }

    /**
     * 抓取單個 SVG 原始碼
     */
    async fetchSvg(id, sourceKey = 'twemoji') {
        const source = SOURCES[sourceKey];
        if (!source) return null;

        const resolvedId = sourceKey === 'twemoji' ? this.getTwemojiFileName(id) : id;
        const cacheKey = `${sourceKey}:${resolvedId}`;

        if (this.cache.has(cacheKey)) return this.cache.get(cacheKey);

        try {
            const url = source.url(resolvedId);
            const response = await fetch(url);
            if (!response.ok) throw new Error(`Failed to fetch ${id} from ${sourceKey}`);
            const svgText = await response.text();
            this.cache.set(cacheKey, svgText);
            return svgText;
        } catch (error) {
            console.error('SvgFetcher Error:', error);
            return null;
        }
    }

    /**
     * 批次抓取並解析為 DOM 元件
     */
    async fetchAndParse(ids, sourceKey = 'twemoji') {
        const parser = new DOMParser();
        const results = {};
        
        await Promise.all(ids.map(async (id) => {
            const svgText = await this.fetchSvg(id, sourceKey);
            if (svgText) {
                const doc = parser.parseFromString(svgText, 'image/svg+xml');
                results[id] = doc.querySelector('svg');
            }
        }));
        
        return results;
    }
}
