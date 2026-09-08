# Flip Blocks / 翻轉方塊

雙人方塊對戰遊戲。網頁版支援同機、免安裝的房號對戰，以及進階 IP 主機連線；另保留移植自 Codea/Lua 原型的 Unity 版。

## 網頁版（GitHub Pages）

用瀏覽器開啟 **`docs/index.html`** 即可遊玩，不需安裝 Unity 或其他套件。支援鍵盤、觸控按鈕、選色、下個方塊預覽、落點提示、暫停與再戰；切換分頁或視窗會自動暫停。

發佈方式：將變更推送到 GitHub，然後到儲存庫 **Settings → Pages**，選 **Deploy from a branch → main → /docs → Save**。

完成 Pages 設定後的遊戲網址：[yuxzs.github.io/Flip-Blocks](https://yuxzs.github.io/Flip-Blocks/)。

完整步驟與網頁版規則請見 [GitHub Pages 發佈說明](docs/github-pages.md)。

![本機雙人遊戲畫面](docs/screenshots/flip-blocks-local-2p.png)

## 直接在 GitHub Pages 連線（免安裝）

1. 雙方開啟 [網頁遊戲](https://yuxzs.github.io/Flip-Blocks/)，展開「連線對戰」，使用預設「網頁房號（免安裝）」。
2. 房主按「建立網頁房間」，將顯示的 **8 碼房號** 或「複製邀請連結」交給朋友。
3. 朋友輸入房號按「加入房間」；邀請連結會先填好房號，再由朋友按加入。
4. 雙方按「我準備好了」，房主按棋盤上的「房主開始對戰」。

這個模式不用下載程式或執行 `npm start`。房主的瀏覽器統一計算棋盤、方塊及勝負，再透過 WebRTC 同步給朋友。建議同一 Wi-Fi，並保持房主頁面開啟；切換視窗會同步暫停。對局開始時連線面板會收合，可隨時展開。

房號配對使用 PeerJS 公開配對服務，建立連線需要網際網路；跨網路能否連上取決於 NAT、防火牆與中繼服務，無法保證所有網路可用。連不上時會提示房號不存在、滿房或連線失敗。使用的瀏覽器函式庫已隨網站附上，不需玩家自行安裝。

## 進階：區域網路 / IP 主機模式

房主電腦安裝 Node.js 22 以上，在儲存庫根目錄執行：

```sh
npm install
npm start
```

1. 房主開啟 [本機連線主機](http://localhost:8787)，展開「連線對戰」，將連線方式切換為「IP 主機（進階）」，按「建立 IP 房間」。
2. 另一位玩家連上同一 Wi-Fi / 區域網路，開啟終端機列出的 `http://主機IP:8787`，按「加入此主機」；也可在遊戲的 IP 欄輸入該位址加入。
3. 雙方按「我準備好了」，房主再按「房主開始對戰」。房主可選黑／白；換色後雙方需重新準備。

連線時方向鍵或 WASD 都控制自己，Enter / Space 落定，也支援觸控。棋盤、方塊、勝負與暫停由主機同步。任一玩家離開或失聯會停止該局；重新加入後需重新準備並開始新局。原本同機模式仍可直接開啟 `docs/index.html`，不用安裝套件。

**只有 IP 主機模式需要另開 Node.js 主機；上方房號模式可直接在 GitHub Pages 遊玩。** IP 加入會前往主機的遊戲頁面。每台 IP 主機提供一間雙人房，沒有 LAN 自動掃描。更多連接埠及排錯方式請見 [連線對戰說明](docs/lan-play.md)。

## 專案結構

```text
.
├── .gitignore
├── .gitattributes
├── README.md
├── FlipBlocksUnity/
│   ├── Assets/             # 腳本、場景、Shader 及對應 .meta
│   ├── Packages/           # 套件清單與版本鎖定檔
│   ├── ProjectSettings/    # Unity 專案設定
│   └── README.md
├── docs/
│   ├── index.html         # 網頁遊戲入口 / GitHub Pages
│   ├── style.css          # 響應式遊戲介面
│   ├── game-core.js       # 獨立遊戲規則
│   ├── game.js            # 畫面、鍵盤與觸控
│   ├── network.js         # IP 主機連線
│   ├── peer-network.js    # 房號 / WebRTC 連線
│   ├── match.js           # 瀏覽器與 Node 共用對戰狀態
│   ├── vendor/            # PeerJS 1.5.5 及授權
│   ├── lan-play.md        # 連線對戰說明
│   ├── github-pages.md    # 網頁版發佈說明
│   └── screenshots/      # 現行版本與開發過程截圖
├── server/index.cjs       # HTTP / WebSocket 連線主機
├── package.json           # npm start / npm test
├── pnpm-lock.yaml         # 套件版本及完整性鎖定
└── tests/
    ├── game-core.test.cjs # 遊戲規則測試
    ├── network.test.cjs   # 雙客戶端 IP 連線整合測試
    ├── match.test.cjs     # 對戰狀態與封包驗證
    └── browser-peer.cjs   # 真實 WebRTC 瀏覽器驗證
```

## Unity 版：開啟與遊玩

1. 使用 Unity Hub 安裝 Unity **6000.4.10f1**，版本以 `FlipBlocksUnity/ProjectSettings/ProjectVersion.txt` 為準。
2. 在 Unity Hub 加入本儲存庫內的 **`FlipBlocksUnity` 子資料夾**。
3. 等待套件還原與資源匯入，開啟 `Assets/Scenes/Main.unity`。
4. 按 Play，選擇顏色後開始本機雙人對戰。

專案使用 Unity UGUI，套件設定已包含在 `Packages`。目前支援同一台電腦的雙人操作；LAN 連線尚未實作。

| 動作 | P1 | P2 |
| --- | --- | --- |
| 左右移動 | ← / → | A / D |
| 旋轉 | ↑ | W |
| 軟降 | ↓ | S |
| 硬降 | Enter | Space |

棋盤大小為 10 × 20，包含 I/O/T/S/Z/J/L 方塊。方塊落定及包圍區域會造成翻色，任一顏色達到 70% 佔領時結算勝負。

## 建置 macOS 版本

建置入口為 `FlipBlocksUnity/Assets/Editor/BuildFlipBlocks.cs` 中的 `BuildFlipBlocks.BuildMac`。輸出位置是儲存庫根目錄下的 `FlipBlocksUnityBuild/FlipBlocks.app`；建置成品已由 `.gitignore` 排除。

## 版本管理

請將**包含本 README 的資料夾**作為 Git 儲存庫根目錄。`Assets` 與其 `.meta`、`Packages`、`ProjectSettings` 都需要上傳，Unity 快取及個人編輯器設定則由 `.gitignore` 排除。

原工作資料夾中的下列內容僅保留於本機，不會納入 Git：

- `FlipBlocksUnity 2/`：較早的假人測試版本；正式版本為 `FlipBlocksUnity/`。
- `FlipBlocksUnity.zip`：現有的專案壓縮檔。
- `FlipBlocksUnityBuild/`：macOS 建置成品。
- `FlipBlocksUnity/My project/`、`FlipBlocksUnity/My project (1)/`、`FlipBlocksUnity/Setup Guide In-Editor Tutorial/`：獨立的 Unity 範例或教學專案。
- `Library/`、`Temp/`、`Logs/`、`UserSettings/` 等自動產生的內容。

所有原始截圖集中於 `docs/screenshots/`。其中 `flip-blocks-local-2p.png` 為本機雙人版本截圖，其餘保留作為開發過程紀錄。
