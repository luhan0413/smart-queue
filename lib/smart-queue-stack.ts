import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cloudwatch_actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as codebuild from 'aws-cdk-lib/aws-codebuild';
import * as codepipeline from 'aws-cdk-lib/aws-codepipeline';
import * as codepipeline_actions from 'aws-cdk-lib/aws-codepipeline-actions';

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
      tracing: lambda.Tracing.ACTIVE, // 啟用 X-Ray 追蹤
    });

    // 4. Lambda B: 叫號
    const advanceQueueFunction = new lambda.Function(this, 'AdvanceQueueFunction', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'advance.handler',
      code: lambda.Code.fromAsset('lambda'),
      environment: { TABLE_NAME: table.tableName, TOPIC_ARN: topic.topicArn },
      tracing: lambda.Tracing.ACTIVE, // 啟用 X-Ray 追蹤
    });

    // 5. Lambda C: 查詢狀態 (新增，給儀表板用)
    const getStatusFunction = new lambda.Function(this, 'GetStatusFunction', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'get-status.handler',
      code: lambda.Code.fromAsset('lambda'),
      environment: { TABLE_NAME: table.tableName },
      tracing: lambda.Tracing.ACTIVE, // 啟用 X-Ray 追蹤
    });

    // 權限設定 (重要：給 Lambda 讀寫資料庫的權限)
    table.grantReadWriteData(bookQueueFunction);
    table.grantReadWriteData(advanceQueueFunction);
    table.grantReadData(getStatusFunction); // 讓 getStatus 也能讀取

    // 權限設定 (讓 Lambda 可以發 SNS)
    topic.grantPublish(advanceQueueFunction);

    // 6. API Gateway (啟用 X-Ray 追蹤)
    const api = new apigateway.RestApi(this, 'SmartQueueApi', {
      restApiName: 'Smart Queue Service',
      deployOptions: { 
        stageName: 'dev',
        tracingEnabled: true, // 啟用 X-Ray 追蹤
      },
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

    // 7. CloudWatch Alarms (監控告警)
    
    // SNS Topic for Alarms
    const alarmTopic = new sns.Topic(this, 'AlarmTopic', {
      displayName: 'Smart Queue Alarms',
    });
    alarmTopic.addSubscription(new subs.EmailSubscription('ivy930413@gmail.com'));

    // Lambda 錯誤率告警
    const lambdaErrorAlarm = new cloudwatch.Alarm(this, 'LambdaErrorAlarm', {
      metric: bookQueueFunction.metricErrors(),
      threshold: 5,
      evaluationPeriods: 1,
      alarmDescription: 'Lambda 函式錯誤超過閾值',
      alarmName: 'SmartQueue-Lambda-Errors',
    });
    lambdaErrorAlarm.addAlarmAction(new cloudwatch_actions.SnsAction(alarmTopic));

    // API Gateway 4xx 錯誤告警
    const api4xxAlarm = new cloudwatch.Alarm(this, 'Api4xxAlarm', {
      metric: api.metricClientError(),
      threshold: 10,
      evaluationPeriods: 2,
      alarmDescription: 'API 客戶端錯誤過多',
      alarmName: 'SmartQueue-API-4xx-Errors',
    });
    api4xxAlarm.addAlarmAction(new cloudwatch_actions.SnsAction(alarmTopic));

    // API Gateway 延遲告警
    const apiLatencyAlarm = new cloudwatch.Alarm(this, 'ApiLatencyAlarm', {
      metric: api.metricLatency(),
      threshold: 1000, // 1秒
      evaluationPeriods: 2,
      alarmDescription: 'API 回應時間過長',
      alarmName: 'SmartQueue-API-Latency',
    });
    apiLatencyAlarm.addAlarmAction(new cloudwatch_actions.SnsAction(alarmTopic));

    // DynamoDB 讀取限流告警
    const dynamoReadThrottleAlarm = new cloudwatch.Alarm(this, 'DynamoReadThrottleAlarm', {
      metric: table.metricUserErrors(),
      threshold: 10,
      evaluationPeriods: 1,
      alarmDescription: 'DynamoDB 讀取請求被限流',
      alarmName: 'SmartQueue-DynamoDB-Throttle',
    });
    dynamoReadThrottleAlarm.addAlarmAction(new cloudwatch_actions.SnsAction(alarmTopic));

    // 8. CI/CD Pipeline (GitHub to AWS)
    
    // CodeBuild Project
    const buildProject = new codebuild.PipelineProject(this, 'BuildProject', {
      projectName: 'SmartQueue-Build',
      environment: {
        buildImage: codebuild.LinuxBuildImage.STANDARD_7_0,
        privileged: true, // 需要運行 CDK
      },
      buildSpec: codebuild.BuildSpec.fromObject({
        version: '0.2',
        phases: {
          install: {
            'runtime-versions': {
              nodejs: '18',
            },
            commands: [
              'npm install -g aws-cdk',
              'npm ci',
            ],
          },
          build: {
            commands: [
              'npm run build',
              'npm test',
              'cdk synth',
            ],
          },
        },
        artifacts: {
          'base-directory': 'cdk.out',
          files: ['**/*'],
        },
      }),
    });

    // CodePipeline
    const sourceOutput = new codepipeline.Artifact();
    const buildOutput = new codepipeline.Artifact();

    const pipeline = new codepipeline.Pipeline(this, 'Pipeline', {
      pipelineName: 'SmartQueue-Pipeline',
      stages: [
        {
          stageName: 'Source',
          actions: [
            new codepipeline_actions.CodeStarConnectionsSourceAction({
              actionName: 'GitHub_Source',
              owner: 'luhan0413',
              repo: 'smart-queue',
              branch: 'main',
              output: sourceOutput,
              connectionArn: 'arn:aws:codeconnections:us-east-1:843581820285:connection/435dd48b-9323-4cd5-828c-983b3baf747b',
            }),
          ],
        },
        {
          stageName: 'Build',
          actions: [
            new codepipeline_actions.CodeBuildAction({
              actionName: 'CDK_Build',
              project: buildProject,
              input: sourceOutput,
              outputs: [buildOutput],
            }),
          ],
        },
        {
          stageName: 'Deploy',
          actions: [
            new codepipeline_actions.CloudFormationCreateUpdateStackAction({
              actionName: 'CDK_Deploy',
              stackName: 'SmartQueueStack',
              templatePath: buildOutput.atPath('SmartQueueStack.template.json'),
              adminPermissions: true,
            }),
          ],
        },
      ],
    });

    // Outputs
    new cdk.CfnOutput(this, 'ApiUrl', { value: api.url });
    new cdk.CfnOutput(this, 'PipelineName', { value: pipeline.pipelineName });
  }
}