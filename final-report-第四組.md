# Smart Queue 專案說明

## 1. 專題簡介與問題定義
- 簡介：Smart Queue 是一個基於 AWS 無伺服器架構的智能排隊管理系統，用於解決現場排隊的信息不透明問題。
- 問題定義：
  1. 現場排隊資訊不透明

  2. 使用者無法掌握等待時間

  3. 管理端缺乏即時人流控管能力

  4. 適用場域：餐廳、醫院、政府機關

## 2. 系統架構與服務選型理由

### 最終系統架構圖
```
使用者 
  ↓ (HTTPS)
API Gateway (REST API) ──[X-Ray 追蹤]──
  ↓ (同步呼叫)
Lambda Functions:
  • BookQueueFunction (取號)    ──┐
  • AdvanceQueueFunction (叫號) ──┤──[X-Ray 追蹤]── DynamoDB (QueueTable)
  • GetStatusFunction (查詢)    ──┘                      ↑ 
  ↓ (非同步通知)                                         (維運考量)
SNS (QueueNotificationTopic) ── Email 通知
  │  
  │
  └── CloudWatch Alarms ──[告警]── SNS (AlarmTopic) ── Email
```

**圖例說明：**
-  **實作後調整**：原提案可能包含 SQS/EventBridge，實作後簡化為 SNS
-  **成本考量**：DynamoDB On-Demand、SNS 免費額度、Lambda 按需計費
-  **維運考量**：無需管理 EC2/伺服器、SQS 佇列，降低營運複雜度
-  **效能考量**：非同步通知設計、X-Ray 追蹤效能瓶頸

### 服務選型理由與流向標註

#### **API Gateway**
- 提供 REST 入口，內建 CORS 與 X-Ray
- **同步流向**：接收 HTTP 請求 → 同步呼叫 Lambda
- **設計考量**：
  - 🛠️ **維運**：Managed Service，無需管理伺服器
  - ⚡ **效能**：內建節流（Throttling）與快取，防止濫用

#### **Lambda** (3 個函數) 
- 無伺服器運算，彈性擴展，省運維
- **同步流向**：處理業務邏輯 → 讀寫 DynamoDB
- **非同步流向**：叫號成功後 → 發送 SNS 通知
- **設計考量**：
  - 💰 **成本**：按執行時間計費，閒置時無費用（vs. EC2 24/7 運作）
  - 🛠️ **維運**：自動擴展，無需管理容量規劃
  - ⚡ **效能**：冷啟動問題已知，但本專案請求頻率低，影響有限

#### **DynamoDB** 
- NoSQL，按需計費（On-Demand），低延遲
- 主鍵設計：`storeId` (Partition Key) + `ticketId` (Sort Key)
- **同步流向**：Lambda 同步讀寫操作
- **設計考量**：
  -  **成本**：On-Demand 模式，依實際讀寫計費（vs. Provisioned 需預估容量）
  -  **實作後調整**：原考慮 RDS，但 NoSQL 更適合 Key-Value 查詢模式
  -  **效能**：單位數毫秒延遲，適合高頻查詢

#### **SNS** (2 個 Topic) 

#### 為何沒有實作這些服務？(實作後調整決策)

1. **SQS** 🔄
   - **提案階段**：可能規劃用於訊息佇列
   - **實作調整**：改用 SNS 直接通知
   - **理由**： 成本（SNS 免費額度高） +  維運（無需管理佇列）
   - **何時需要**：高可靠性需求（訊息重試、Dead Letter Queue）

2. **EventBridge** 🔄
   - **提案階段**：事件驅動架構
   - **實作調整**：簡化為 SNS 通知
   - **理由**： 維運（降低系統複雜度） +  效能（直接通知更快）
   - **何時需要**：複雜事件路由（如「逾時未到」觸發清理）

3. **S3 / CloudFront**
   - **提案階段**：可能未明確要求
   - **實作決策**：本專案為純 API，無前端靜態資源
   - **何時需要**：Web 前端介面、靜態資產託管

4. **Cognito**
   - **提案階段**：可能未明確要求
   - **實作調整**：跳過使用者認證，專注核心功能驗證
   - **理由**： 維運（快速驗證 MVP） +  成本（減少開發時間）
   - **何時需要**：生產環境上線前（防止 API 濫用）
  -  **實作後調整**：原提案可能包含 SQS，但選擇 SNS 直接通知
  -  **成本**：前 100 萬次發布免費，Email 通知無額外費用
  -  **維運**：無需管理佇列生命週期，訂閱即用
  -  **效能**：Pub/Sub 模式，Lambda 不等待郵件送達

#### **CloudWatch + X-Ray** 
- CloudWatch：Logs/Metrics/Alarms 統一觀測
- X-Ray：端到端分散式追蹤（API Gateway → Lambda → DynamoDB）
- **設計考量**：
  -  **效能**：X-Ray 追蹤可視化瓶頸（如 DynamoDB 查詢慢）
  -  **維運**：Alarms 自動告警，減少人工監控

#### **CodePipeline + CodeBuild + GitHub Actions** 
- 自動化 CI/CD：GitHub 提交 → CodePipeline → CodeBuild → CloudFormation 部署
- **設計考量**：
  -  **維運**：自動化部署，減少人為錯誤
  -  **成本**：CodeBuild 按構建分鐘計費，每月 100 分鐘免費

### 未實作但可擴充的服務（課程外）
- **SQS**：可作為 SNS 訂閱者，確保通知可重試且不丟失
- **EventBridge**：可捕捉業務事件（如「逾時未到」），觸發清理任務
- **S3 / CloudFront**：本專案為純 API，無需靜態內容託管
- **Cognito**：未實作使用者認證，生產環境建議加入

## 3. 核心流程說明（兩條）

### 流程 A：使用者取號 → Lambda → DynamoDB
- API 呼叫範例
```bash
curl -X POST https://q9pucyj8ck.execute-api.us-east-1.amazonaws.com/dev/tickets \
  -H "Content-Type: application/json" \
  -d '{"storeId":"store_101","userId":"user123"}'
```
- DynamoDB 寫入結果（範例 Item）
```json
{
  "storeId": "store_101",
  "ticketId": "T-1729",
  "userId": "user123",
  "status": "waiting",
  "createdAt": "2025-12-19T10:30:00.000Z",
  "eta": 15
}
```
- CloudWatch Logs 範例（取號 Lambda）
```
INFO 收到請求: {"storeId":"store_101","userId":"user123"}
INFO waitingCount=3 eta=15 ticketId=T-1729
```

### 流程 B：叫號 → Lambda → SNS 通知 → 使用者
- API 呼叫範例
```bash
curl -X POST https://q9pucyj8ck.execute-api.us-east-1.amazonaws.com/dev/call \
  -H "Content-Type: application/json" \
  -d '{"storeId":"store_101","ticketId":"T-1729"}'
```
- DynamoDB 讀寫結果（更新狀態）
```json
{
  "storeId": "store_101",
  "ticketId": "T-1729",
  "status": "called"
}
```
- CloudWatch Logs 範例（叫號 Lambda）
```
INFO 叫號請求: {"storeId":"store_101","ticketId":"T-1729"}
INFO SNS published to arn:aws:sns:... MessageId=abc-123
```

## 4. 非同步設計說明（SQS/SNS/EventBridge）

### 實際實作的非同步設計
- **SNS (已實作)**：叫號時發送通知（郵件）
  - 流程：Lambda (AdvanceQueueFunction) → SNS.publish() → Email 訂閱者
  - 優點：Lambda 發送後立即返回，不等待郵件送達
  - 訂閱者：ivy930413@gmail.com（需確認訂閱）

### 因應實作後調整的設計決策
1. **為何先實作 SNS 而非 SQS？**
   - 成本考量：SNS 前 100 萬次請求免費，SQS 需計費請求數
   - 維運簡化：SNS 直接訂閱郵件，無需管理 SQS 佇列
   - 效能足夠：叫號頻率不高，SNS 可靠性已滿足需求

2. **未來可擴充的非同步方案**：
   - **SQS 作為 SNS 訂閱者**：確保通知可重試且不丟失（高可靠性需求時）
   - **EventBridge 事件驅動**：捕捉業務事件（如「叫號完成」「逾時未到」），觸發清理或報表 Lambda
   - **Step Functions**：複雜流程編排（如「取號 → 等待 → 提醒 → 逾時取消」）

## 5. Observability 設計（Logs/Metrics/Alarms）
- Logs：Lambda 送 CloudWatch Logs，已在程式中加關鍵資訊（storeId、ticketId、waitingCount）。
- Tracing：API Gateway + Lambda 啟用 X-Ray，追蹤端到端延遲與下游呼叫。
- Metrics：使用預設指標（Lambda Errors、Duration，API 4XX/Latency，DynamoDB Throttles）。
- Alarms（已在 CDK 中設定）：
  - Lambda 錯誤 > 5（1 個評估期）
  - API 4xx > 10（2 個評估期）
  - API Latency > 1s（2 個評估期）
  - DynamoDB Throttle > 10（1 個評估期）
  - 告警透過 SNS 通知 `Email`（需確認訂閱過的Email）。

## 6. 安全性與 IAM 設計原則

### A. 認證與授權（AuthN / AuthZ）

#### 教學版設計（當前）
- **無 AuthN**：API 是公開的，任何人都可呼叫（適合教學環境快速驗證）
- **無 AuthZ**：無細粒度存取控制
- **優點**：快速開發、專注核心功能
- **安全風險**：無法防止 API 濫用

#### 生產環境改進方案
- **Cognito User Pool** （前 50,000 MAU 免費）
- **Lambda Authorizer**：自訂驗證邏輯（成本 $0.20 / 百萬次）

### B. IAM 最小權限原則（現況實作）
```
BookQueueFunction:  dynamodb:GetItem, PutItem, Query → QueueTable
AdvanceQueueFunction: dynamodb:UpdateItem, Query + sns:Publish
GetStatusFunction: dynamodb:Query, Scan → QueueTable
```
-  無 `*` 萬能權限，限制資源 ARN
-  CDK 自動生成最小權限 IAM Policy

### C. 錯誤處理與容錯

**Retry 重試策略**
- Lambda：無配置重試；DynamoDB SDK 內建重試（3 次）
- SNS：無重試（失敗通知會遺失）

**冪等性設計**
- 取號：`storeId + userId` 避免重複
- 叫號：狀態機制（waiting → called）防止重複
- 查詢：GET 方法天然冪等

**DLQ (Dead Letter Queue)**
- 教學版：無 DLQ（SNS 直接通知失敗會遺失）
- 生產版改進：SNS → SQS (+ DLQ) → Lambda Consumer

### D. 其他安全考量
- **API Gateway CORS**：教學版全開，生產版限制信任網域
- **敏感資訊**：無硬編碼密鑰，X-Ray 不記錄 PII
- **TLS/HTTPS**：API Gateway 自動啟用

## 7. 成本與限制說明

### A. AWS 免費額度分析（教學版優勢）

**各服務月費用估算**（假設月 30,000 API 呼叫）

| 服務 | 免費額度 | 本專案使用 | 費用 |
|------|--------|---------|------|
| Lambda | 100 萬呼叫 + 400K GB-s | 30K 呼叫 + 50 GB-s | **$0** ✅ |
| DynamoDB | 25 GB 儲存 + 無讀寫免費 | 50 MB + 60K ops | **$0** ✅ |
| SNS | 100 萬發布 | 1K 發布 | **$0** ✅ |
| API Gateway | 100 萬呼叫 | 30K 呼叫 | **$0** ✅ |
| CloudWatch | 50 metrics + 5 GB logs | ~3 logs + 10 metrics | **$0** ✅ |
| CodeBuild | 100 分鐘 / 月 | 20 分鐘 | **$0** ✅ |
| X-Ray | 100K 記錄 | <50K 記錄 | **$0** ✅ |
| **月總成本** | - | - | **$0** |

### B. 教學版 vs 生產版設計差異（工程成熟度體現）

| 層面 | 教學版（當前）| 生產版（上線建議）| 月費增幅 |
|------|---|---|---|
| **認證 (AuthN)** | ❌ 公開 API | ✅ Cognito User Pool | +$0~$5 |
| **授權 (AuthZ)** | ❌ 無角色控制 | ✅ 細粒度 role-based | +$0 |
| **可靠性** | SNS 直通 | SNS + SQS + Lambda Consumer | +$0.50~$2 |
| **DLQ** | ❌ 無 | ✅ SQS Dead Letter Queue | +$0.40 |
| **API 限流** | ❌ 無保護 | ✅ Throttle + API Key | +$3.50 |
| **密鑰管理** | env var | AWS Secrets Manager | +$0.40 |
| **日誌保留** | 無限期 (成本高) | 90 天 (成本低) | -$5~$10 |
| **監控告警** | CloudWatch 告警只寄 Email | SNS + Slack/PagerDuty 整合 | +$5~$20 |
| **多區域容錯** | 單區域 | Multi-region + RTO/RPO SLA | +$100+ |
| **CDN** | 無 | CloudFront 邊緣快取 | +$1~$20 |
| **估計月成本** | **$0** | **$10~$50** | |

### C. 系統瓶頸與限制

#### Lambda 限制
- 冷啟動：~1 秒（本專案影響有限）
- 執行逾時：30 秒（DynamoDB + SNS < 100ms，安全）
- 並行限制：預設 1000（建議設定預留並行數 100）

#### DynamoDB 限制
- **熱鍵問題**：若所有流量打同一 storeId，會觸發限流
- **解法**：使用分散鍵 (partition key 加 timestamp)
- **儲存成本**：1M items × $0.25 / GB = 年 $500

#### API Gateway 限制
- 吞吐：預設 10,000 req/s（本專案遠低於）
- Payload：最大 10 MB（本專案 < 1 KB）

#### 成本
- CloudWatch Logs：高頻日誌可能月 $50+（已設定 1 年保留）
- X-Ray 超額：高並發可能月 $50+
- DynamoDB 儲存：累積 1M tickets 年 $500+

### D. 工程成熟度：未來改進方向

#### 短期（1-3 個月）- 達到生產就緒
- 加 **Cognito**（防止 API 濫用）
- 改 **SNS + SQS + Lambda Consumer**（訊息可靠性）
-  配置 **API Gateway throttle** + **API Key**
-  **CloudWatch Logs** 設定 90 天保留

#### 中期（3-6 個月）- 提升用戶體驗
-  前端 **Web UI**（S3 + CloudFront）
-  短信通知（AWS SNS SMS）
-  資料分析匯出（S3 + Athena）
-  **RDS 備份**（每日自動備份，7 日保留）

#### 長期（6-12 個月）- 企業級服務
-  多區域部署（US-EAST-1 + EU-WEST-1 + APAC）
-  機器學習預測（SageMaker 預測排隊時間）
-  實時儀表板（QuickSight BI）
-  行動 App（iOS/Android + API Gateway + Cognito）
-  SLA 保證：99.95% availability + 5 分鐘 RTO

## 8. 個人分工說明

### 8.1 Code 撰寫分工（依模組）

#### **呂依涵** - 核心 Lambda Functions 與業務邏輯
- **負責模組**
  - `BookQueueFunction`（取號服務）：核心取號邏輯、DynamoDB 寫入、ETA 計算
  - `AdvanceQueueFunction`（叫號服務）：狀態更新、SNS 發布通知
  - 錯誤處理與 CloudWatch Logs 日誌記錄
- **交付物**
  - [lambda/index.js](lambda/index.js) - 完整業務邏輯實現
  - CloudWatch Logs 整合（storeId、ticketId、status 追蹤）
  - 非同步流程驗證（取號 → 叫號 → 通知）

#### **余映陶** - DynamoDB 設計、查詢邏輯與資料建模
- **負責模組**
  - DynamoDB 表結構設計（Partition Key/Sort Key）
  - `GetStatusFunction`（查詢服務）：Query / Scan 邏輯最佳化
  - 資料一致性與索引設計
  - DynamoDB 成本最佳化（On-Demand 計費分析）
- **交付物**
  - [lib/smart-queue-stack.ts](lib/smart-queue-stack.ts) 中的 DynamoDB 表定義
  - Query 效能測試（驗證單位數毫秒延遲）
  - 文件：DynamoDB Item Schema 說明

#### **高宜嫻** - AWS CDK 基礎設施代碼與部署配置
- **負責模組**
  - AWS CDK Stack 整體結構([lib/smart-queue-stack.ts](lib/smart-queue-stack.ts))
  - API Gateway 定義與 REST 端點設定（/tickets、/call、/status）
  - Lambda Layers、環境變數、超時配置
  - IAM 角色與最小權限原則實現
- **交付物**
  - 完整 CDK TypeScript 代碼
  - CloudFormation 自動生成配置
  - 部署流程驗證（CDK deploy）

#### **林芷瑄** - SNS 通知系統、CloudWatch 監控與 X-Ray 追蹤
- **負責模組**
  - SNS Topic 與 Email 訂閱設定
  - CloudWatch Logs、Metrics、Alarms 配置
  - X-Ray 分散式追蹤集成（API Gateway → Lambda → DynamoDB）
  - Observability 儀表板設計
- **交付物**
  - SNS 通知流程測試與驗證
  - CloudWatch Alarms 告警規則（Lambda 錯誤、API 延遲、DynamoDB 限流）
  - X-Ray Service Map 視覺化文件

#### **陳玟羽** - 單元測試、整合測試與部署自動化
- **負責模組**
  - Jest 單元測試框架([test/smart-queue.test.ts](test/smart-queue.test.ts))
  - Lambda Functions 單元測試（業務邏輯驗證）
  - DynamoDB 模擬測試（DynamoDB Local）
  - CI/CD 流程（CodePipeline + CodeBuild）
  - GitHub Actions 自動部署配置
- **交付物**
  - [jest.config.js](jest.config.js) 配置
  - 測試覆蓋率報告（目標 > 80%）
  - [buildspec.yml](buildspec.yml) CI/CD 構建規則

### 8.2 簡報分工
- **p.2-p.6** - 林芷瑄
- **p.7-p.23** - 呂依涵
- **p.24-p.26** - 陳玟羽
- **p.27-p.32** - 余映陶
- **p.33-p.38** - 高宜嫻

---
