const fs = require('fs');
const path = require('path');

/**
 * PPT-MASTER V2.1 State Lock (Immutable Snapshot Engine)
 * 職責：存儲與讀取已鎖定的物理座標，確保 1:1 編譯。
 */
class StateLock {
    constructor(projectPath) {
        this.projectPath = projectPath;
        this.lockDir = path.join(this.projectPath, 'outputs', 'locks');
        if (!fs.existsSync(this.lockDir)) fs.mkdirSync(this.lockDir, { recursive: true });
    }

    /**
     * 鎖定座標 (存入快照)
     */
    saveLock(slideName, items) {
        const lockPath = path.join(this.lockDir, `${slideName}.lock.json`);
        fs.writeFileSync(lockPath, JSON.stringify(items, null, 2));
        console.log(`🔒 [StateLock] Slide "${slideName}" 已物理鎖定。`);
        return lockPath;
    }

    /**
     * 讀取檢索
     */
    getLock(slideName) {
        const lockPath = path.join(this.lockDir, `${slideName}.lock.json`);
        if (fs.existsSync(lockPath)) {
            console.log(`🔓 [StateLock] 讀取物理鎖定數據: ${slideName}`);
            return JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        }
        return null;
    }

    /**
     * 清除所有鎖定
     */
    clearAll() {
        if (fs.existsSync(this.lockDir)) {
            fs.rmSync(this.lockDir, { recursive: true, force: true });
            fs.mkdirSync(this.lockDir, { recursive: true });
        }
    }
}

module.exports = StateLock;
