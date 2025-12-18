# 🎫 Smart Queue System

智能排隊系統，使用 AWS CDK 構建的無服務器應用程式。

## ✨ 功能特色

### 核心功能
- 📱 **線上取號**：使用者可以透過 API 取得排隊號碼
- 🔔 **自動通知**：叫號時透過 SNS 自動發送郵件通知
- 📊 **即時查詢**：查詢目前排隊狀態和等待人數
- ⏱️ **預估等待時間**：自動計算並顯示預估等待時間

### 進階功能
- 🔍 **X-Ray 追蹤**：完整的請求鏈路追蹤和效能分析
- 📈 **CloudWatch 告警**：自動監控系統健康狀態
  - Lambda 錯誤率監控
  - API Gateway 延遲監控
  - DynamoDB 限流監控
- 🚀 **CI/CD Pipeline**：自動化部署流程（GitHub → CodePipeline → AWS）

## 🏗️ 系統架構

```
用戶 → API Gateway (+ X-Ray) → Lambda Functions (+ X-Ray)
                                      ↓
                           ┌──────────┴──────────┐
                           ↓                     ↓
                      DynamoDB               SNS Topic
                           ↓                     ↓
                    CloudWatch Alarms      Email 通知
```

### AWS 服務
- **API Gateway**：RESTful API 端點
- **Lambda**：無服務器函式（取號、叫號、查詢狀態）
- **DynamoDB**：NoSQL 資料庫存儲排隊資料
- **SNS**：簡訊/郵件通知服務
- **X-Ray**：分散式追蹤服務
- **CloudWatch**：日誌和監控告警
- **CodePipeline + CodeBuild**：CI/CD 自動化部署

## 🚀 快速開始

### 前置需求
- Node.js 18+
- AWS CLI 已配置
- AWS CDK CLI：`npm install -g aws-cdk`

### 安裝依賴
```bash
npm install
cd lambda && npm install && cd ..
```

### 首次部署（Bootstrap）
```bash
cdk bootstrap
```

### 部署到 AWS
```bash
npm run build
cdk deploy
```

### 📖 詳細部署指南
請查看 [DEPLOYMENT.md](./DEPLOYMENT.md) 獲取完整的部署說明，包括：
- CI/CD Pipeline 配置
- CloudWatch 告警設置
- X-Ray 追蹤使用
- 常見問題排解

## 📡 API 端點

部署後會獲得 API Gateway URL，例如：
```
https://xxxxx.execute-api.us-east-1.amazonaws.com/dev/
```

### 1. 取號（POST /tickets）
```bash
curl -X POST {API_URL}/tickets \
  -H "Content-Type: application/json" \
  -d '{
    "storeId": "store_101",
    "userId": "user123"
  }'
```

**回應範例：**
```json
{
  "message": "取號成功",
  "ticketId": "T-1234",
  "waitingAhead": 3,
  "estimatedWaitTime": "15 分鐘"
}
```

### 2. 叫號（POST /call）
```bash
curl -X POST {API_URL}/call \
  -H "Content-Type: application/json" \
  -d '{
    "storeId": "store_101",
    "ticketId": "T-1234"
  }'
```

**回應範例：**
```json
{
  "message": "叫號成功，已發送通知！",
  "data": {
    "storeId": "store_101",
    "ticketId": "T-1234",
    "status": "called"
  }
}
```

### 3. 查詢狀態（GET /status）
```bash
curl {API_URL}/status?storeId=store_101
```

**回應範例：**
```json
{
  "storeId": "store_101",
  "waitingCount": 5,
  "calledCount": 2,
  "waitingList": [...],
  "lastUpdated": "2025-12-19T10:30:00.000Z"
}
```

## 📊 監控與追蹤

### X-Ray 追蹤
前往 AWS Console → X-Ray：
- **Traces**：查看每個請求的完整調用鏈路
- **Service Map**：視覺化系統架構和服務依賴

### CloudWatch 告警
系統會在以下情況自動發送告警：
- Lambda 函式錯誤超過 5 次
- API 4xx 錯誤超過 10 次
- API 回應時間超過 1 秒
- DynamoDB 發生讀取限流

## 🛠️ 開發命令

```bash
# 編譯 TypeScript
npm run build

# 監聽變更並自動編譯
npm run watch

# 運行測試
npm test

# 查看將要部署的變更
npm run cdk diff

# 合成 CloudFormation 模板
npm run cdk synth

# 部署到 AWS
npm run cdk deploy

# 刪除 Stack（清理資源）
npm run cdk destroy
```

## 📁 專案結構

```
smart-queue/
├── bin/
│   └── smart-queue.ts          # CDK App 入口
├── lib/
│   └── smart-queue-stack.ts    # CDK Stack 定義
├── lambda/
│   ├── index.js                # 取號 Lambda
│   ├── advance.js              # 叫號 Lambda
│   ├── get-status.js           # 查詢狀態 Lambda
│   └── package.json            # Lambda 依賴（含 X-Ray SDK）
├── test/
│   └── smart-queue.test.ts     # 單元測試
├── buildspec.yml               # CodeBuild 配置
├── index.html                  # 前端儀表板
├── DEPLOYMENT.md               # 詳細部署指南
└── README.md                   # 本文件
```

## 🔒 安全注意事項

1. **API Gateway**：目前允許所有來源的 CORS 請求，生產環境應限制特定域名
2. **Email 地址**：記得修改 `lib/smart-queue-stack.ts` 中的郵件地址
3. **IAM 權限**：Lambda 使用最小權限原則，僅授予必要的 DynamoDB 和 SNS 權限

## 📝 待辦事項

- [ ] 修改 `lib/smart-queue-stack.ts` 中的 GitHub 用戶名
- [ ] 在 AWS Console 創建 CodeStar Connection
- [ ] 更新 CodeStar Connection ARN
- [ ] 確認 SNS 郵件訂閱
- [ ] 測試所有 API 端點
- [ ] 查看 X-Ray 追蹤數據

## 📄 授權

MIT License

## 🤝 貢獻

歡迎提交 Pull Request 或開 Issue！
