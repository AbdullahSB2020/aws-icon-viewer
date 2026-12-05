// Extra search keywords, so a query like "server" also finds icons that never say
// the word (EC2, Lightsail, Outposts, instances, nodes…). Appended to each record's
// `terms` haystack by build-manifest.mjs; nothing here is shown in the UI.

/** Keywords for every icon in a category, keyed by the display label (also matches the Category-family icon of the same name). */
const CATEGORY_KEYWORDS = {
  Compute: 'server servers virtual machine vm instance host compute cpu',
  Containers: 'container docker kubernetes k8s orchestration server compute',
  Serverless: 'serverless function faas compute server',
  Databases: 'database databases db data store sql nosql',
  Storage: 'storage disk drive file object block backup archive',
  'Networking Content Delivery': 'network networking vpc cdn dns routing load balancer connectivity traffic',
  'Security Identity': 'security identity iam auth authentication authorization encryption protect access',
  Analytics: 'analytics data warehouse etl big data stream query bi insights',
  'Application Integration': 'integration messaging queue event pubsub workflow api',
  'Artificial Intelligence': 'ai ml machine learning artificial intelligence model genai llm',
  'Management Tools': 'management monitoring observability ops governance logging config',
  'Management Governance': 'management monitoring observability ops governance logging config',
  'Developer Tools': 'developer devops ci cd code build deploy pipeline sdk cli',
  'Internet of Things': 'iot device sensor edge embedded hardware',
  IoT: 'iot device sensor edge embedded hardware',
  'Media Services': 'media video streaming encoding broadcast',
  'Migration Modernization': 'migration migrate move lift and shift mainframe transfer',
  'End User Computing': 'desktop vdi virtual desktop workspace remote',
  'Front End Web Mobile': 'frontend web mobile app',
  'Business Applications': 'business productivity email chat meeting contact center',
  'Cloud Financial Management': 'cost billing finops budget pricing money',
  Games: 'game gaming',
  Blockchain: 'blockchain ledger crypto',
  'Quantum Technologies': 'quantum',
  Satellite: 'satellite space ground',
  'Customer Enablement': 'support training help',
  'Customer Experience': 'customer experience cx',
  'Multicloud and Hybrid': 'multicloud hybrid on-premises',
}

/** [pattern against the icon's display name, keywords]. Every matching rule contributes. */
const NAME_RULES = [
  // ---- servers & compute
  [/^servers?( contents)?$/i, 'server servers host machine computer vm compute rack'],
  [/\bEC2\b/i, 'ec2 elastic compute cloud virtual machine vm server instance host'],
  [/\bInstances?\b/i, 'server instance host machine'],
  [/\bAMI\b/i, 'ami machine image server template'],
  [/\bSpot\b/i, 'spot fleet cheap instance server'],
  [/\bNodes?\b/i, 'node server host'],
  [/\bClusters?\b/i, 'cluster nodes servers'],
  [/\bAuto Scaling\b/i, 'autoscaling autoscale scaling scale asg elasticity'],
  [/Lightsail/i, 'vps virtual private server hosting'],
  [/Outposts/i, 'on-premises hybrid rack server datacenter'],
  [/Elastic Beanstalk/i, 'paas platform deploy web app hosting server'],
  [/App Runner/i, 'web app hosting container server'],
  [/Lambda/i, 'serverless function faas compute'],
  [/Fargate/i, 'serverless container compute server'],
  [/Elastic Container Service|\bECS\b/i, 'ecs container docker orchestration server'],
  [/Kubernetes|\bEKS\b/i, 'k8s kubernetes container orchestration cluster server'],
  [/Elastic Container Registry/i, 'ecr docker image registry container'],
  [/Elastic VMware|VMware|Virtual Machine/i, 'vmware vm virtual machine hypervisor server'],
  [/WorkSpaces|\bDCV\b/i, 'vdi virtual desktop workstation remote computer'],
  [/Parallel|Elastic Fabric Adapter/i, 'hpc high performance computing cluster server'],
  [/^AWS Batch$/i, 'batch jobs compute server'],
  [/Nitro/i, 'hypervisor enclave secure server'],
  [/Thinkbox|Deadline/i, 'render farm rendering'],
  [/Data Center|Datacenter/i, 'datacenter on-premises servers premises'],
  [/Mainframe/i, 'legacy server migration'],
  [/GameLift/i, 'game hosting servers multiplayer'],
  [/Elemental Server/i, 'media server encoding'],

  // ---- storage
  [/Simple Storage Service|\bS3\b/i, 's3 bucket object storage'],
  [/Elastic Block Store|\bEBS\b/i, 'ebs disk volume block storage drive'],
  [/^Disk$/i, 'disk drive hard disk storage volume'],
  [/Elastic File System|\bEFS\b|FSx|File Cache/i, 'nfs file system share nas'],
  [/Glacier|Cold Storage|Tape/i, 'archive cold storage backup'],
  [/Storage Gateway/i, 'hybrid on-premises appliance file gateway'],
  [/Snowball|Snowcone/i, 'edge data transfer appliance device'],
  [/Backup|Disaster Recovery/i, 'backup restore dr recovery'],

  // ---- databases
  [/Aurora|\bRDS\b|DocumentDB|Neptune|Timestream|MemoryDB|Keyspaces|^Database$/i, 'database db managed database'],
  [/\bRDS\b|Aurora|SQL Server|MySQL|PostgreSQL|MariaDB|Oracle/i, 'sql relational rdbms'],
  [/MySQL/i, 'mysql'],
  [/PostgreSQL/i, 'postgres postgresql'],
  [/DynamoDB/i, 'nosql key value document database'],
  [/DocumentDB/i, 'mongodb nosql document'],
  [/ElastiCache|MemoryDB/i, 'cache redis memcached valkey in-memory'],
  [/Redshift/i, 'data warehouse dwh sql'],
  [/Database Migration/i, 'dms migration replication'],

  // ---- networking
  [/Elastic Load Balancing/i, 'elb alb nlb load balancer balancing traffic'],
  [/Route 53/i, 'dns domain name'],
  [/CloudFront/i, 'cdn content delivery edge cache'],
  [/Virtual Private Cloud|\bVPC\b|Subnet/i, 'vpc network subnet private cloud'],
  [/Direct Connect|VPN|Site to Site/i, 'vpn connectivity hybrid link private connection'],
  [/Firewall|\bWAF\b|Shield/i, 'firewall waf security protection ddos'],
  [/API Gateway/i, 'api rest http endpoint gateway'],
  [/Internet|Globe/i, 'web internet online'],

  // ---- integration & data streams
  [/Simple Queue Service/i, 'sqs queue message'],
  [/Simple Notification Service/i, 'sns notification pubsub topic push'],
  [/EventBridge/i, 'event bus events cron schedule'],
  [/Step Functions/i, 'workflow state machine orchestration'],
  [/Kinesis|Kafka|\bMSK\b|Firehose|Data Stream/i, 'streaming stream realtime'],
  [/Athena/i, 'query sql serverless'],
  [/OpenSearch|CloudSearch/i, 'search elasticsearch elastic index'],
  [/\bEMR\b|Glue/i, 'etl big data hadoop spark'],

  // ---- ops & tooling
  [/CloudWatch/i, 'monitoring metrics logs alarm observability'],
  [/CloudFormation|Infrastructure Composer|Cloud Development Kit/i, 'iac infrastructure as code template stack'],
  [/Systems Manager/i, 'ssm ops patch'],
  [/CodeBuild|CodePipeline|CodeDeploy|CodeCommit|CodeArtifact/i, 'cicd ci cd pipeline git'],
  [/CloudShell|Command Line/i, 'cli terminal shell command'],
  [/CloudTrail/i, 'audit logs trail'],

  // ---- security
  [/Identity (and )?Access Management|\bIAM\b/i, 'iam permissions role policy access'],
  [/Key Management Service|CloudHSM/i, 'kms encryption keys crypto'],
  [/Cognito/i, 'auth login sso users signin'],
  [/Secrets Manager/i, 'secrets passwords credentials'],
  [/Certificate/i, 'ssl tls cert'],

  // ---- AI
  [/SageMaker/i, 'ml machine learning training notebook'],
  [/Bedrock|Nova|\bQ\b/i, 'genai llm foundation model generative ai'],
]

/** Extra search words for one manifest record (already-present words are dropped by the caller). */
export function keywordsFor(rec) {
  const out = []
  const cat = CATEGORY_KEYWORDS[rec.category]
  if (cat) out.push(cat)
  // The Category-family icons are named after the category itself ("Compute").
  if (rec.family === 'category' && CATEGORY_KEYWORDS[rec.name]) out.push(CATEGORY_KEYWORDS[rec.name])
  for (const [re, kw] of NAME_RULES) if (re.test(rec.name)) out.push(kw)
  return out.join(' ')
}
