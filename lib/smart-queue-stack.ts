import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';

export class SmartQueueStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // 1. 資料庫 (DynamoDB)
    const table = new dynamodb.Table(this, 'QueueTable', {
      partitionKey: { name: 'storeId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'ticketId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // 2. 通知系統 (SNS Topic) - 加分項核心！
    const topic = new sns.Topic(this, 'QueueNotificationTopic', { displayName: 'SmartQueue Notification' });
    topic.addSubscription(new subs.EmailSubscription('ivy930413@gmail.com')); // ★ 請確認你的 Email ★

    // 3. Lambda A: 取號 (原本的，加上 ETA 計算)
    const bookQueueFunction = new lambda.Function(this, 'BookQueueFunction', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('lambda'),
      environment: { TABLE_NAME: table.tableName },
    });

    // 4. Lambda B: 叫號
    const advanceQueueFunction = new lambda.Function(this, 'AdvanceQueueFunction', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'advance.handler',
      code: lambda.Code.fromAsset('lambda'),
      environment: { TABLE_NAME: table.tableName, TOPIC_ARN: topic.topicArn },
    });

    // 5. Lambda C: 查詢狀態 (新增，給儀表板用)
    const getStatusFunction = new lambda.Function(this, 'GetStatusFunction', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'get-status.handler',
      code: lambda.Code.fromAsset('lambda'),
      environment: { TABLE_NAME: table.tableName },
    });

    // 權限設定 (重要：給 Lambda 讀寫資料庫的權限)
    table.grantReadWriteData(bookQueueFunction);
    table.grantReadWriteData(advanceQueueFunction);
    table.grantReadData(getStatusFunction); // 讓 getStatus 也能讀取

    // 權限設定 (讓 Lambda 可以發 SNS)
    topic.grantPublish(advanceQueueFunction);

    // 6. API Gateway
    const api = new apigateway.RestApi(this, 'SmartQueueApi', {
      restApiName: 'Smart Queue Service',
      deployOptions: { stageName: 'dev' },
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: apigateway.Cors.ALL_METHODS,
      },
    });

    // 建立 API 路徑
    const tickets = api.root.addResource('tickets');
    tickets.addMethod('POST', new apigateway.LambdaIntegration(bookQueueFunction));

    const call = api.root.addResource('call');
    call.addMethod('POST', new apigateway.LambdaIntegration(advanceQueueFunction));

    // ★ 新增 GET /status 路徑 (給儀表板用)
    const status = api.root.addResource('status');
    status.addMethod('GET', new apigateway.LambdaIntegration(getStatusFunction));

    new cdk.CfnOutput(this, 'ApiUrl', { value: api.url });
  }
}