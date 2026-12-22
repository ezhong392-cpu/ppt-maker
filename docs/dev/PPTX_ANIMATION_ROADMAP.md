# PowerPoint 全量動畫接入規劃

狀態：198 個一般物件預設與 10 個專用原生物件效果（3D、墨跡、媒體控制）皆已接入 `--compile`；專用頁第 65–68 頁已完成編譯與 XML／關聯檢查，待本機 PowerPoint 實機放映驗收。

## 目標

讓 `ppt-maker` 在 `show.json` 中可指定 Windows 桌面版 Microsoft 365 PowerPoint 的進入、強調、結束及具名移動路徑。工作範圍包括普通物件的動畫庫，以及依物件才出現的文字、筆跡、3D 模型和媒體效果。投影片轉場屬於另一套功能。可直接套用預設的目標是提供原生效果和預設行為，方向等選項仍以實際支援及驗收結果標示。

## 1. 建立目錄和 PowerPoint 樣本

- 逐項核對 Windows PowerPoint 四類「其他效果」清單與依物件出現的效果。以動畫類別和 PowerPoint 儲存的 OOXML `presetID` 識別預設，記錄名稱、目標物件條件、預設時間、可驗證的選項與對應樣本。同一名稱在進入、結束兩類各算一項。方向等選項沿用同一預設。
- 本機 PowerPoint 核對的 198 個一般物件預設包含 52 個進入、30 個強調、52 個結束及 64 條具名路徑。配合自訂直線、折線及三次貝茲曲線皆可編譯。從實際動畫庫另行取得的 Pulse 樣本確認是既有目錄的 `emph.26`。
- 另一次本機探測已取得 203 個原生預設樣本，其中 5 個具備 3D 專用行為。重建目錄時，將驗收專案 `Diagnostics/animation-presets-reference/` 下的原生 PPTX 與同名 JSON 傳給 `node utils/pptx/extract_animation_presets.js --pptx <樣本> --json <清單>`。JSON 記錄 VBA ID、目標及時間，名稱以實際動畫庫核對。

## 2. 接入編譯器

- 接入所有已核對的一般物件效果，包含擦去、浮入／浮出、Zoom、Pulse 和可按名稱套用的路徑。共用一套預設查找和時間樹寫入流程，保留效果特有的 DrawingML 行為及終止狀態。原生效果可在 PowerPoint 動畫窗格辨識。
- 保持現有 `show.json` 的效果與欄位相容，包含 `points`、`segments`、逐段、開始順序及物件觸發。Zoom 與強調類的 `growShrink` 分別保留。新增預設識別碼或具名入口，明確拒絕無效效果、互斥參數及不相容的目標。
- 依物件處理文字範圍、筆跡重播／倒帶、3D 模型入場／離場與強調、媒體播放控制。若目前 SVG／PPTX 編譯器缺少對應的原生目標，將目標支援列為相依實作，待原生效果可以播放後才標記完成。文件同時記錄適用的版本與物件限制。
- 說明與 SVG／JSON 範例放在 `docs/MOTION_SYNTAX.md`（3D、墨跡與媒體物件在 `docs/PPTX_ADVANCED_FEATURES.md`），由 `SKILL.md` 導引。原生樣本的對應、相容性與驗收觀察放在 `docs/dev/ooxml_db`。

## 3. 驗收與交付

- 各預設至少覆蓋正式 `--compile` 路徑與產出 XML 核對，確認目標 ID、動畫類別、預設、時間節點互相一致。實際用 Windows PowerPoint 開啟並放映各頁，核對代表性動作的方向、可見性、比例、時序和路徑終點。效果逐項記錄驗證層級。
- 延用 `C:\project\測試\簡報\ppt-maker-feature-demo` 的現有驗收專案，從第 35 頁起附加有頁碼及操作提示的驗收頁，保留前 34 頁。交付同一份 `outputs/ppt-maker-feature-demo.pptx` 與各類別的頁碼。
- 第 29 頁已驗證用 Tab 選取、按 Enter 後答案出現且停留原頁，滑鼠直接點按尚未獨立驗證。第 30–31 頁已核對 Morph 類型、`!!sample` 配對與放映前後位置。
- 完成後回報各類的接入數、原生播放驗證數、尚待處理項目與具體原因。將暫存樣本移出專案工作樹，保留重建與重跑驗收所需的步驟。

## 驗收結果

- 第 1–64 頁：第 35–38 頁已在 Windows PowerPoint 放映驗收代表效果，第 39–64 頁已逐項核對 198 個一般預設的 XML、PowerPoint 時間軸辨識與點擊步數。
- 第 65–68 頁（候選檔）：已接入原生 `model3d`（`entr.60`、`emph.37`–`39`、`exit.60`）、`ink`（`inkReplay`/`inkRewind` = `entr.63`/`exit.63`）、`audio` 與 `video`（`mediaPlay`/`mediaPause`/`mediaStop` = `mediacall.1`–`3` 與 `<p:audio>`/`<p:video>` 媒體節點），支援直接素材建立與單物件 PPTX 匯入（`fromPptx`），並已完成 `--compile`、XML／關聯／目標型別／回歸檢查；尚待由本機 Windows PowerPoint 執行實機視覺與有聲放映驗收後再替換正式 `outputs/ppt-maker-feature-demo.pptx`。
