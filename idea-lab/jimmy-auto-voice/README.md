# Jimmy Auto Voice v0.2 — 裝置驗收候選版

**狀態：程式邏輯測試通過；iPhone Safari 實機驗收待完成。不是正式發布。**

## 功能
在 Safari 的 chatgpt.com 現有文字聊天室偵測新完成的 AI 回覆，使用裝置提供的本機語音朗讀。只在使用者手動啟動的當前對話工作；不重新送出訊息、不改換模型、不回讀既有歷史、不上傳內容、不呼叫獨立 API。沒有可用本機語音或播放錯誤即停止。程式不讀取其他網站。

## 一次性安裝（只在停車且安全時操作）
1. 安裝免費 Userscripts：[App Store](https://apps.apple.com/tw/app/userscripts/id1463298887)；開啟 App 確認腳本存放目錄。
2. 在 iPhone 設定 → App → Safari → 延伸功能，開啟 Userscripts；較早的 iOS 可在設定 → Safari 找到。只允許所需網站，勿開放所有網站。若安裝頁需要權限，可暫時允許 raw.githubusercontent.com，完成後撤銷。
3. Safari 開啟[固定版本腳本](https://raw.githubusercontent.com/jimmy141319/opc-kit/d8491eb27748d23274687152aaf0a2fa17225056/idea-lab/jimmy-auto-voice/Jimmy_Auto_Voice.user.js)，打開 Userscripts 延伸功能選單，依安裝提示操作。也可把 .user.js 存進設定好的 Userscripts 資料夾。
4. Safari 登入原本的 ChatGPT 帳號與既有聊天室，重新整理頁面。出現 Jimmy Auto Voice 控制面板，點一次「啟動＋測音」。
5. 保持 Safari 前景及螢幕開啟。停車時用平常的語音輸入方式送出三則不同的文字訊息，等待完成，不觸碰朗讀按鈕。應依序各讀一次。
6. 如未朗讀、重複、過早朗讀或系統拒絕播放，按「停止」並關閉擴充功能；請勿在駕駛時操作或使用未通過驗收版本。

安裝依據：[Userscripts iOS 官方專案說明](https://github.com/quoid/userscripts#ios-ipados)。

## 測試與驗收
- node --check Jimmy_Auto_Voice.user.js：通過。
- node test-logic.cjs：11/11 模擬案例通過（既有歷史不朗讀、啟動、等待完成、重複渲染、停止、換對話、僅本機語音、播放失敗、逾時、離開前景、長文分段）。
- 真實瀏覽器測試：尚未完成；先前 Playwright 執行環境缺少可用 Chromium。
- 真實 iPhone 自動播放、Userscripts 安裝、ChatGPT DOM 相容性：尚待驗證。iOS 可能拒絕無手勢音訊，ChatGPT 介面也可能變更。
- 驗收條件：連續三則回覆完成後自動朗讀一次、無手動按朗讀、不切換模型、停止有效、無異常；如有失敗則回到開發，不視為發布。

## OPC 工作機制
創意登錄 → 評估 → 獨立分支 → 開發 → 測試及證據 → 裝置／使用者驗收 → 核准後正式發布。由 AI 管理分支、提交及修正，使用者只負責驗收。這個公開開發分支不含私人內容；未指定開源授權，未合併 main、未建立 Release、未啟用付費 CI。

## 限制
僅 Safari 網頁；不支援原生 ChatGPT App。啟動需一次操作，切換對話或離開頁面時暫停。只朗讀一般文字，省略程式碼區塊及 URL。瀏覽器語音 API 和介面更新可能影響運作。不要將這個候選版用於正在駕駛的情境。
