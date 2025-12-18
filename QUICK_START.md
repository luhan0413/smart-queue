# 🚀 快速部署指南

如果您想先部署基本功能（X-Ray + CloudWatch），暫時不設置 CI/CD Pipeline，請按照以下步驟：

## 選項 1：不部署 CI/CD Pipeline（推薦先這樣做）

### 1. 註釋掉 Pipeline 代碼

在 [lib/smart-queue-stack.ts](lib/smart-queue-stack.ts) 中，找到第 8 節「CI/CD Pipeline」的代碼（大約從第 100 行開始），將整段代碼註釋掉：

```typescript
// 8. CI/CD Pipeline (GitHub to AWS)
/*
const buildProject = new codebuild.PipelineProject(this, 'BuildProject', {
  ... 所有 Pipeline 相關代碼 ...
});
*/
```

或者刪除這些 import：
```typescript
// import * as codebuild from 'aws-cdk-lib/aws-codebuild';
// import * as codepipeline from 'aws-cdk-lib/aws-codepipeline';
// import * as codepipeline_actions from 'aws-cdk-lib/aws-codepipeline-actions';
```

### 2. 部署
```bash
npm run build
npm run cdk deploy
```

這樣您就可以立即獲得：
- ✅ X-Ray 追蹤功能
- ✅ CloudWatch 告警
- ✅ 完整的 API 功能
- ✅ SNS 通知

## 選項 2：完整部署（包含 CI/CD）

如果要部署完整版本，請參考 [DEPLOYMENT.md](DEPLOYMENT.md) 的詳細說明。

主要步驟：
1. 創建 GitHub Connection（在 AWS Console）
2. 修改 `YOUR_GITHUB_USERNAME`
3. 修改 `YOUR_CODESTAR_CONNECTION_ARN`
4. 部署

## 🎯 建議順序

1. **第一階段**：部署不含 Pipeline 的版本，測試基本功能
2. **第二階段**：確認一切正常後，再添加 CI/CD Pipeline

這樣可以避免一開始就處理太多配置問題。
