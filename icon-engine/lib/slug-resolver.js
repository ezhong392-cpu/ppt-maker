export class SlugResolver {
    constructor(sources) {
        this.sources = sources;
        this.cache = new Map(); // 快取 index JSON
    }

    /**
     * 解析最適合的主題 slug
     * @param {string} sourceKey 來源 Key
     * @param {string[]} candidates AI 推理的 slug 候選清單
     * @param {Function} log 日誌回傳函式
     */
    async resolve(sourceKey, candidates, log) {
        const source = this.sources[sourceKey];
        if (!source) {
            log(`未知來源：${sourceKey}，將使用原始輸入`, false);
            return candidates[0];
        }

        // Phase 2: 比對 Index (如果有的話)
        if (source.index) {
            log(`[Resolver] 正在從 ${source.label} 的索引中比對候選清單...`, true);
            const indexData = await this._fetchIndex(source.index, log);
            if (indexData) {
                const matched = candidates.find(c => this._isInIndex(indexData, c));
                if (matched) {
                    log(`[Resolver] 索引命中：${matched} ✅`, false);
                    return matched;
                }
                log(`[Resolver] 索引未命中，進入嘗試 Fetch 模式...`, true);
            }
        }

        // Phase 3: 逐一嘗試 Fetch
        log(`[Resolver] 正在嘗試從 ${source.label} Fetch 候選清單...`, true);
        return await this._tryFetch(source, candidates, log);
    }

    async _fetchIndex(url, log) {
        if (this.cache.has(url)) return this.cache.get(url);
        try {
            const res = await fetch(url);
            if (!res.ok) return null;
            const data = await res.json();
            this.cache.set(url, data);
            return data;
        } catch (e) {
            log(`[Resolver] 索引下載失敗：${url}`, false);
            return null;
        }
    }

    _isInIndex(indexData, candidate) {
        // 不同的來源 index 結構可能不同，這裡做簡單處理
        if (Array.isArray(indexData)) return indexData.includes(candidate);
        if (typeof indexData === 'object') return !!indexData[candidate];
        return false;
    }

    async _tryFetch(source, candidates, log) {
        for (const candidate of candidates) {
            const url = source.url(candidate);
            try {
                const res = await fetch(url, { method: 'HEAD' });
                if (res.ok) {
                    log(`[Resolver] Fetch 命中：${candidate} ✅`, false);
                    return candidate;
                }
            } catch (e) {
                // 忽略錯誤，繼續試下一個
            }
        }
        log(`[Resolver] 所有候選皆無效 ❌`, false);
        return null;
    }
}
