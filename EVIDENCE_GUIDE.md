# Part 4 工程實務證據收集指南

## 1️⃣ 基礎設施與部署證據

### A. CDK 程式碼摘要（本地檔案）
**位置：** 
- `lib/smart-queue-stack.ts` - 主要基礎設施定義
- `lambda/index.js`, `lambda/advance.js`, `lambda/get-status.js` - Lambda 程式碼
- `cdk.json`, `package.json` - 專案配置

**截圖建議：**
```bash
# 在 VS Code 中開啟這些檔案截圖
lib/smart-queue-stack.ts (顯示 Lambda、DynamoDB、SNS 定義)
lambda/index.js (顯示 X-Ray 整合)
```

**重點程式碼片段：**
- Lambda + X-Ray 設定 (line ~50-70 in stack)
- DynamoDB 定義 (line ~35-45)
- SNS Topic 設定 (line ~45-50)
- CloudWatch Alarms (line ~180-230)

### B. CDK Deploy 成功畫面
**如何重現：**
```bash
cd /Users/luyihan/smart-queue
npm run cdk synth  # 先合成看看
npm run cdk deploy # 部署（會顯示成功畫面）
```

**截圖內容包含：**
- ✅ Stack ARN
- ✅ Outputs (API Gateway URL)
- ✅ 資源創建成功訊息

**或者查看歷史部署記錄（AWS Console）：**
1. 開啟 https://console.aws.amazon.com/cloudformation
2. 找到 `SmartQueueStack`
3. 點擊 "Events" tab → 截圖顯示 `CREATE_COMPLETE`
4. 點擊 "Outputs" tab → 截圖顯示 API Gateway URL

### C. CI/CD 成功畫面
**GitHub Actions：**
1. 開啟 https://github.com/luhan0413/smart-queue/actions
2. 找到最近的成功 workflow run
3. 截圖顯示綠色勾勾 ✅

**AWS CodePipeline：**
1. 開啟 https://console.aws.amazon.com/codesuite/codepipeline/pipelines
2. 找到 `SmartQueue-Pipeline`
3. 截圖顯示 Source → Build → Deploy 都成功

---

## 2️⃣ 可觀測性證據（重點）

### A. CloudWatch Logs（必須）

#### 取號 Lambda Logs
1. 開啟 https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#logsV2:log-groups
2. 搜尋 `/aws/lambda/SmartQueueStack-BookQueueFunction`
3. 點擊最新的 Log Stream
4. 截圖包含：
   ```
   INFO 收到請求: {"storeId":"store_101","userId":"user123"}
   INFO waitingCount=3 eta=15 ticketId=T-xxxx
   ```

#### 叫號 Lambda Logs
1. 搜尋 `/aws/lambda/SmartQueueStack-AdvanceQueueFunction`
2. 點擊最新的 Log Stream
3. 截圖包含：
   ```
   INFO 叫號請求: {"storeId":"store_101","ticketId":"T-xxxx"}
   INFO SNS published to arn:aws:sns:... MessageId=xxx
   ```

**如果 Log 不夠多，先執行 API：**
```bash
# 取號
curl -X POST https://q9pucyj8ck.execute-api.us-east-1.amazonaws.com/dev/tickets \
  -H "Content-Type: application/json" \
  -d '{"storeId":"store_101","userId":"user123"}'

# 叫號（用上面返回的 ticketId）
curl -X POST https://q9pucyj8ck.execute-api.us-east-1.amazonaws.com/dev/call \
  -H "Content-Type: application/json" \
  -d '{"storeId":"store_101","ticketId":"T-xxxx"}'
```

### B. CloudWatch Metrics（至少 2 個，必須）

#### Lambda Invocations（調用次數）
1. 開啟 https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#metricsV2:
2. 點擊 "Lambda" → "By Function Name"
3. 勾選 `BookQueueFunction` 的 `Invocations`
4. 勾選 `AdvanceQueueFunction` 的 `Invocations`
5. 時間範圍選 "Last 1 hour"
6. 截圖顯示曲線圖

#### Lambda Errors（錯誤次數）
1. 同上位置，勾選 `Errors` metric
2. 截圖（理想狀態應該是 0）

#### Lambda Duration（執行時間）
1. 同上位置，勾選 `Duration` metric
2. 截圖顯示平均執行時間（應該在幾十到幾百毫秒）

#### API Gateway Metrics（加分項）
1. 點擊 "API Gateway" → "By API Name"
2. 勾選你的 API 的：
   - `Count` (請求總數)
   - `4XXError` (客戶端錯誤)
   - `5XXError` (伺服器錯誤)
   - `Latency` (延遲)
3. 截圖

#### DynamoDB Metrics（加分項）
1. 點擊 "DynamoDB" → "Table Metrics"
2. 勾選 `SmartQueueStack-QueueTable` 的：
   - `UserErrors` (使用者錯誤)
   - `SystemErrors` (系統錯誤)
   - `ConsumedReadCapacityUnits`
   - `ConsumedWriteCapacityUnits`
3. 截圖

### C. CloudWatch Alarms（有更佳）

1. 開啟 https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#alarmsV2:
2. 應該看到 4 個 Alarm：
   - `SmartQueue-HighLambdaErrors`
   - `SmartQueue-HighApiErrors`
   - `SmartQueue-HighApiLatency`
   - `SmartQueue-DynamoDBThrottles`
3. 截圖顯示 Alarm 狀態（應該都是 OK 或 INSUFFICIENT_DATA）
4. 點擊任一 Alarm → 截圖 "Configuration" 顯示閾值設定

---

## 3️⃣ 非同步處理驗證

### A. SNS 發布成功證據

#### CloudWatch Logs 中的 SNS 發布記錄
1. 查看 AdvanceQueueFunction 的 Logs（上面已說明）
2. 找到這行：`INFO SNS published to arn:aws:sns:... MessageId=xxx`
3. 截圖

#### SNS Metrics（推薦）
1. 開啟 CloudWatch Metrics
2. 點擊 "SNS" → "Topic Metrics"
3. 勾選 `QueueNotificationTopic` 的：
   - `NumberOfMessagesPublished` (發布次數)
   - `NumberOfNotificationsFailed` (失敗次數，應該是 0)
4. 截圖

### B. Email 通知收到證據
1. 檢查 `ivy930413@gmail.com` 信箱
2. 找到來自 SNS 的叫號通知郵件
3. 截圖郵件內容（包含 ticketId、storeId）

### C. X-Ray Traces（非同步流程追蹤，加分項）

1. 開啟 https://console.aws.amazon.com/xray/home?region=us-east-1#/traces
2. 搜尋條件：
   - Service: `SmartQueueStack-AdvanceQueueFunction`
   - Time range: Last 1 hour
3. 點擊任一 Trace
4. 截圖顯示：
   - API Gateway → Lambda → DynamoDB 的呼叫鏈
   - SNS Publish 的節點（非同步呼叫）
5. 截圖 Service Map 顯示整體架構

### D. DynamoDB 狀態變更證據
1. 開啟 https://console.aws.amazon.com/dynamodbv2/home?region=us-east-1#tables
2. 點擊 `SmartQueueStack-QueueTable`
3. 點擊 "Explore table items"
4. 截圖顯示：
   - `status: "waiting"` 的 ticket（取號後）
   - `status: "called"` 的 ticket（叫號後）
5. 顯示 `createdAt` 和 `calledAt` 的時間差

---

## 🎯 推薦的證據收集順序

### 第一步：執行完整流程（產生數據）
```bash
# 1. 取號
curl -X POST https://q9pucyj8ck.execute-api.us-east-1.amazonaws.com/dev/tickets \
  -H "Content-Type: application/json" \
  -d '{"storeId":"store_101","userId":"user_$(date +%s)"}' | jq

# 記下返回的 ticketId，例如 T-3703

# 2. 查詢狀態
curl https://q9pucyj8ck.execute-api.us-east-1.amazonaws.com/dev/status/store_101 | jq

# 3. 叫號
curl -X POST https://q9pucyj8ck.execute-api.us-east-1.amazonaws.com/dev/call \
  -H "Content-Type: application/json" \
  -d '{"storeId":"store_101","ticketId":"T-3703"}' | jq

# 4. 再次查詢狀態
curl https://q9pucyj8ck.execute-api.us-east-1.amazonaws.com/dev/status/store_101 | jq
```

### 第二步：等待 2-3 分鐘（讓 Metrics 刷新）

### 第三步：截圖收集
1. **CloudWatch Logs**（3 張）
   - BookQueueFunction logs
   - AdvanceQueueFunction logs（含 SNS MessageId）
   - GetStatusFunction logs

2. **CloudWatch Metrics**（2-3 張）
   - Lambda Invocations（必須）
   - Lambda Errors（必須）
   - Lambda Duration（推薦）
   - API Gateway Count & Latency（加分）

3. **CloudWatch Alarms**（1 張）
   - 4 個 Alarm 的狀態總覽

4. **X-Ray**（2 張）
   - Service Map（架構圖）
   - Trace Detail（單次請求追蹤）

5. **DynamoDB**（1 張）
   - Table items 顯示 status 變更

6. **Email**（1 張）
   - SNS 通知郵件

7. **CDK Deploy**（1 張）
   - CloudFormation Stack 成功畫面或 Terminal 輸出

8. **CI/CD**（1 張）
   - GitHub Actions 或 CodePipeline 成功畫面

---

## 📊 簡報建議結構

### Part 4: 工程實務證據（5-6 分鐘）

**1. 基礎設施與部署（1.5 分鐘）**
- 展示 CDK 程式碼摘要（30 秒）
- 展示 CloudFormation Stack 成功畫面（30 秒）
- 展示 CI/CD Pipeline 成功畫面（30 秒）

**2. 可觀測性（2.5 分鐘）**
- CloudWatch Logs：取號 + 叫號的完整流程（1 分鐘）
- Metrics：Lambda Invocations, Errors, Duration（1 分鐘）
- Alarms：4 個告警的設定與狀態（30 秒）

**3. 非同步處理驗證（1.5 分鐘）**
- CloudWatch Logs 中的 SNS 發布記錄（30 秒）
- Email 通知收到證據（30 秒）
- X-Ray Trace 顯示非同步呼叫（30 秒）

**4. 總結（30 秒）**
- 從 Logs 到 Metrics 到 Alarms 的完整 Observability
- X-Ray 追蹤驗證非同步流程
- 證明系統正常運作

---

## ⚠️ 常見問題

### Q1: CloudWatch Logs 找不到 Log Stream？
**A:** 先執行一次 API 請求（上面的 curl 指令），等待 10-30 秒後重新整理。

### Q2: Metrics 顯示 "No data available"？
**A:** Metrics 有延遲（1-5 分鐘），執行 API 後等待，並確保時間範圍選擇正確（Last 1 hour）。

### Q3: X-Ray 沒有 Traces？
**A:** 確認 Lambda 和 API Gateway 的 Tracing 已啟用（檢查 CDK 程式碼），執行 API 後等待 1-2 分鐘。

### Q4: 沒有收到 SNS Email？
**A:** 檢查：
1. 是否已確認 SNS 訂閱（檢查 ivy930413@gmail.com 信箱的確認郵件）
2. 檢查垃圾郵件資料夾
3. CloudWatch Logs 中是否有 SNS MessageId（證明已發送）

### Q5: Alarms 顯示 INSUFFICIENT_DATA？
**A:** 正常，表示還沒有足夠數據觸發評估。繼續執行 API 請求即可。

---

## 📁 證據檔案命名建議

儲存截圖時建議命名：
- `01_cdk_deploy_success.png`
- `02_cicd_pipeline_success.png`
- `03_cloudwatch_logs_book_queue.png`
- `04_cloudwatch_logs_advance_queue.png`
- `05_metrics_lambda_invocations.png`
- `06_metrics_lambda_errors.png`
- `07_metrics_lambda_duration.png`
- `08_alarms_overview.png`
- `09_xray_service_map.png`
- `10_xray_trace_detail.png`
- `11_dynamodb_status_change.png`
- `12_sns_email_notification.png`

這樣在做簡報時可以快速找到對應的截圖！
