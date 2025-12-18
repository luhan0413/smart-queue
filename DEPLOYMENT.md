# Smart Queue - CI/CD 部署指南

## ✅ 已實現的功能

### 1. 🔍 X-Ray 追蹤
- **Lambda 函式追蹤**：所有三個 Lambda 函式都啟用了 X-Ray 追蹤
- **API Gateway 追蹤**：API Gateway 啟用了 X-Ray，可以追蹤整個請求鏈路
- **AWS SDK 追蹤**：使用 `aws-xray-sdk-core` 追蹤 DynamoDB 和 SNS 調用

### 2. 📊 CloudWatch 告警
已設置的告警項目：
- **Lambda 錯誤告警**：當錯誤數超過 5 次時發送通知
- **API 4xx 錯誤告警**：客戶端錯誤超過 10 次時發送通知
- **API 延遲告警**：當 API 回應時間超過 1 秒時發送通知
- **DynamoDB 限流告警**：當發生讀取限流時發送通知

所有告警都會通過 SNS 發送郵件到：ivy930413@gmail.com

### 3. 🚀 CI/CD Pipeline
Pipeline 包含三個階段：
1. **Source**：從 GitHub 獲取代碼
2. **Build**：運行測試、編譯 TypeScript、CDK 合成
3. **Deploy**：自動部署 CloudFormation stack

---

## 📋 部署前置作業

### 步驟 1：安裝依賴
```bash
cd /Users/luyihan/smart-queue
npm install
cd lambda
npm install
cd ..
```

### 步驟 2：配置 AWS Credentials
確保您已經配置好 AWS CLI：
```bash
aws configure
```

### 步驟 3：Bootstrap CDK（首次部署必須）
```bash
npm run cdk bootstrap
```

---

## 🛠️ 配置 CI/CD Pipeline

### 重要：修改 Stack 配置

在 `lib/smart-queue-stack.ts` 中，有兩個地方需要替換：

#### 1. GitHub 用戶名
找到這行：
```typescript
owner: 'YOUR_GITHUB_USERNAME', // ★ 請替換成您的 GitHub 用戶名
```

替換為您的 GitHub 用戶名，例如：
```typescript
owner: 'luyihan',
```

#### 2. CodeStar 連接 ARN

需要先在 AWS Console 創建 GitHub 連接：

1. 前往 AWS Console → Developer Tools → Settings → Connections
2. 點擊 "Create connection"
3. 選擇 "GitHub"
4. 命名為 "github-connection"
5. 點擊 "Connect to GitHub" 並授權
6. 複製生成的 ARN（格式：`arn:aws:codestar-connections:us-east-1:123456789012:connection/xxx`）

然後替換這行：
```typescript
connectionArn: 'YOUR_CODESTAR_CONNECTION_ARN',
```

例如：
```typescript
connectionArn: 'arn:aws:codestar-connections:us-east-1:123456789012:connection/abcd1234-5678-90ef-ghij-klmnopqrstuv',
```

### 簡化方案：暫時註釋 Pipeline

如果不立即需要 CI/CD，可以先註釋掉 Pipeline 相關代碼（第 8 節），等需要時再啟用。

---

## 🚀 部署命令

### 查看將要創建的資源
```bash
npm run cdk diff
```

### 部署到 AWS
```bash
npm run cdk deploy
```

部署後會輸出：
- API 的 URL
- Pipeline 的名稱（如果啟用）

---

## 📧 重要：確認 SNS 訂閱

部署後，AWS 會發送兩封確認郵件到 `ivy930413@gmail.com`：
1. **Queue Notification Topic** - 叫號通知
2. **Alarm Topic** - 告警通知

**必須點擊郵件中的確認連結**，否則無法收到通知！

---

## 📈 如何使用 X-Ray

### 查看追蹤數據
1. 前往 AWS Console → X-Ray → Traces
2. 可以看到所有 API 請求的完整調用鏈路
3. 點擊任一追蹤可以看到：
   - API Gateway 延遲
   - Lambda 執行時間
   - DynamoDB 查詢時間
   - SNS 發送時間

### 查看服務地圖
1. 前往 AWS Console → X-Ray → Service map
2. 可視化查看整個系統架構和服務間的調用關係

---

## 📊 如何查看告警

### CloudWatch Alarms
1. 前往 AWS Console → CloudWatch → Alarms
2. 可以看到所有配置的告警
3. 告警觸發時會自動發送郵件

### CloudWatch Logs
查看 Lambda 日誌：
1. 前往 AWS Console → CloudWatch → Log groups
2. 找到 `/aws/lambda/SmartQueueStack-BookQueueFunction-xxx`
3. 可以看到所有 console.log 輸出

---

## 🔄 CI/CD 工作流程

### 自動部署流程
1. 開發者推送代碼到 GitHub main 分支
2. CodePipeline 自動觸發
3. CodeBuild 執行：
   - 安裝依賴
   - 運行測試
   - 編譯 TypeScript
   - CDK 合成
4. CloudFormation 自動部署更新

### 手動觸發 Pipeline
前往 AWS Console → CodePipeline → SmartQueue-Pipeline → Release change

---

## 🧪 測試 API

部署後，使用輸出的 API URL 測試：

### 取號
```bash
curl -X POST https://xxxxx.execute-api.us-east-1.amazonaws.com/dev/tickets \
  -H "Content-Type: application/json" \
  -d '{"storeId": "store_101", "userId": "test_user"}'
```

### 叫號
```bash
curl -X POST https://xxxxx.execute-api.us-east-1.amazonaws.com/dev/call \
  -H "Content-Type: application/json" \
  -d '{"storeId": "store_101", "ticketId": "T-1234"}'
```

### 查詢狀態
```bash
curl https://xxxxx.execute-api.us-east-1.amazonaws.com/dev/status?storeId=store_101
```

---

## 📝 下一步

1. ✅ 修改 GitHub 用戶名和 CodeStar Connection ARN
2. ✅ 部署 Stack：`npm run cdk deploy`
3. ✅ 確認 SNS 郵件訂閱
4. ✅ 測試 API 功能
5. ✅ 查看 X-Ray 追蹤數據
6. ✅ 推送代碼到 GitHub，觀察 Pipeline 自動部署

---

## 🆘 常見問題

### Q: 部署失敗，提示 connection ARN 無效
A: 請確認已在 AWS Console 創建 GitHub 連接，並正確複製 ARN

### Q: 沒有收到告警郵件
A: 檢查是否已點擊 SNS 確認郵件中的連結

### Q: X-Ray 沒有數據
A: 確保已經調用過 API，X-Ray 需要至少一次請求才會顯示數據

### Q: Pipeline 構建失敗
A: 檢查 CodeBuild 日誌，通常是測試失敗或 CDK 合成錯誤

---

## 🔗 相關資源

- [AWS X-Ray 文檔](https://docs.aws.amazon.com/xray/)
- [CloudWatch Alarms 文檔](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html)
- [CodePipeline 文檔](https://docs.aws.amazon.com/codepipeline/)
- [AWS CDK 文檔](https://docs.aws.amazon.com/cdk/)
