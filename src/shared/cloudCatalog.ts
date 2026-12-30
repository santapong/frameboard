export type CloudProviderId =
  | "gcp"
  | "aws"
  | "azure"
  | "cloudflare"
  | "k8s"
  | "ai";

export type ServiceCategory =
  | "Compute"
  | "Database"
  | "Storage"
  | "Messaging"
  | "Network"
  | "Security"
  | "AI / ML"
  | "DevOps"
  | "Observability"
  | "Data";

export interface CloudProviderMeta {
  id: CloudProviderId;
  name: string;
  shortName: string;
  color: string;
  logoKey: string;
}

export interface CloudServiceEntry {
  key: string;
  provider: CloudProviderId;
  name: string;
  category: ServiceCategory;
  role: string;
  suggestedKind: "uml.service" | "uml.database";
}

export const CLOUD_PROVIDERS: readonly CloudProviderMeta[] = [
  { id: "gcp", name: "Google Cloud", shortName: "GCP", color: "#4285F4", logoKey: "logo-gcp" },
  { id: "aws", name: "AWS", shortName: "AWS", color: "#D97706", logoKey: "logo-aws" },
  { id: "azure", name: "Azure", shortName: "Azure", color: "#0078D4", logoKey: "logo-azure" },
  { id: "cloudflare", name: "Cloudflare", shortName: "CF", color: "#EA580C", logoKey: "logo-cloudflare" },
  { id: "k8s", name: "K8s / Self-Hosted", shortName: "K8s", color: "#326CE5", logoKey: "logo-k8s" },
  { id: "ai", name: "AI & Data Stack", shortName: "AI/Data", color: "#0F766E", logoKey: "logo-openai" },
] as const;

export const CLOUD_PROVIDER_BY_ID: Record<CloudProviderId, CloudProviderMeta> =
  Object.fromEntries(CLOUD_PROVIDERS.map((p) => [p.id, p])) as Record<
    CloudProviderId,
    CloudProviderMeta
  >;

const svc = (
  provider: CloudProviderId,
  slug: string,
  name: string,
  category: ServiceCategory,
  role: string,
  suggestedKind: "uml.service" | "uml.database" = category === "Database" || category === "Storage"
    ? "uml.database"
    : "uml.service",
): CloudServiceEntry => ({
  key: `${provider}:${slug}`,
  provider,
  name,
  category,
  role,
  suggestedKind,
});

export const CLOUD_SERVICES: readonly CloudServiceEntry[] = [
  // Google Cloud Platform (20)
  svc("gcp", "cloud-run", "Cloud Run", "Compute", "Serverless containers"),
  svc("gcp", "gke", "GKE", "Compute", "Managed Kubernetes"),
  svc("gcp", "compute-engine", "Compute Engine", "Compute", "Linux / GPU VMs"),
  svc("gcp", "cloud-functions", "Cloud Functions", "Compute", "Event-driven FaaS"),
  svc("gcp", "app-engine", "App Engine", "Compute", "Managed PaaS"),
  svc("gcp", "cloud-sql", "Cloud SQL", "Database", "Managed Postgres/MySQL"),
  svc("gcp", "firestore", "Firestore", "Database", "Serverless NoSQL DB"),
  svc("gcp", "spanner", "Cloud Spanner", "Database", "Global relational DB"),
  svc("gcp", "bigquery", "BigQuery", "Data", "Serverless data warehouse", "uml.database"),
  svc("gcp", "memorystore", "Memorystore", "Database", "Managed Redis/Memcached"),
  svc("gcp", "cloud-storage", "Cloud Storage", "Storage", "Object buckets (GCS)"),
  svc("gcp", "pubsub", "Pub/Sub", "Messaging", "Async event bus"),
  svc("gcp", "cloud-tasks", "Cloud Tasks", "Messaging", "HTTP task queue"),
  svc("gcp", "api-gateway", "API Gateway", "Network", "Managed REST gateway"),
  svc("gcp", "load-balancer", "Cloud Load Balancing", "Network", "Global HTTP(S) LB"),
  svc("gcp", "cloud-armor", "Cloud Armor", "Security", "DDoS & WAF protection"),
  svc("gcp", "iam", "Cloud IAM", "Security", "Roles & service accounts"),
  svc("gcp", "secret-manager", "Secret Manager", "Security", "Versioned secrets store"),
  svc("gcp", "vertex-ai", "Vertex AI", "AI / ML", "Gemini & ML platform"),
  svc("gcp", "cloud-build", "Cloud Build", "DevOps", "CI/CD pipelines"),

  // AWS (22)
  svc("aws", "ec2", "EC2", "Compute", "Elastic virtual machines"),
  svc("aws", "lambda", "Lambda", "Compute", "Serverless functions"),
  svc("aws", "ecs-fargate", "ECS / Fargate", "Compute", "Container orchestration"),
  svc("aws", "eks", "EKS", "Compute", "Managed Kubernetes"),
  svc("aws", "s3", "S3", "Storage", "Object storage buckets"),
  svc("aws", "rds", "RDS", "Database", "Managed SQL database"),
  svc("aws", "aurora", "Aurora", "Database", "Cloud-native SQL cluster"),
  svc("aws", "dynamodb", "DynamoDB", "Database", "Serverless key-value DB"),
  svc("aws", "elasticache", "ElastiCache", "Database", "Managed Redis / Valkey"),
  svc("aws", "sqs", "SQS", "Messaging", "Managed message queue"),
  svc("aws", "sns", "SNS", "Messaging", "Pub/sub fan-out topics"),
  svc("aws", "eventbridge", "EventBridge", "Messaging", "Serverless event router"),
  svc("aws", "kinesis", "Kinesis", "Data", "Real-time stream ingest", "uml.service"),
  svc("aws", "api-gateway", "API Gateway", "Network", "HTTP / WebSocket APIs"),
  svc("aws", "cloudfront", "CloudFront", "Network", "Global edge CDN"),
  svc("aws", "alb-nlb", "ALB / NLB", "Network", "Application / TCP LB"),
  svc("aws", "route53", "Route 53", "Network", "Authoritative DNS"),
  svc("aws", "vpc", "VPC", "Network", "Isolated cloud network"),
  svc("aws", "iam", "IAM", "Security", "Policies & least privilege"),
  svc("aws", "secrets-manager", "Secrets Manager", "Security", "Rotating secrets"),
  svc("aws", "waf", "AWS WAF", "Security", "Edge web firewall"),
  svc("aws", "bedrock", "Bedrock", "AI / ML", "Managed foundation models"),

  // Azure (16)
  svc("azure", "app-service", "App Service", "Compute", "Managed web hosting"),
  svc("azure", "functions", "Azure Functions", "Compute", "Serverless compute"),
  svc("azure", "aks", "AKS", "Compute", "Managed Kubernetes"),
  svc("azure", "container-apps", "Container Apps", "Compute", "Serverless containers"),
  svc("azure", "vm", "Virtual Machines", "Compute", "Linux / Windows VMs"),
  svc("azure", "sql-db", "SQL Database", "Database", "Managed SQL Server"),
  svc("azure", "cosmos-db", "Cosmos DB", "Database", "Global multi-model DB"),
  svc("azure", "blob-storage", "Blob Storage", "Storage", "Object / data lake store"),
  svc("azure", "redis", "Azure Redis", "Database", "Managed in-memory cache"),
  svc("azure", "service-bus", "Service Bus", "Messaging", "Enterprise message broker"),
  svc("azure", "event-hub", "Event Hubs", "Messaging", "Streaming telemetry hub"),
  svc("azure", "api-mgmt", "API Management", "Network", "API gateway & portal"),
  svc("azure", "front-door", "Front Door", "Network", "Global CDN & WAF"),
  svc("azure", "key-vault", "Key Vault", "Security", "Keys, certs & secrets"),
  svc("azure", "entra-id", "Entra ID", "Security", "Identity & SSO"),
  svc("azure", "openai", "Azure OpenAI", "AI / ML", "Private GPT endpoints"),

  // Cloudflare (14)
  svc("cloudflare", "workers", "Workers", "Compute", "Edge JS/Wasm runtime"),
  svc("cloudflare", "pages", "Pages", "Compute", "Static & SSR hosting"),
  svc("cloudflare", "durable-objects", "Durable Objects", "Compute", "Stateful edge actors"),
  svc("cloudflare", "d1", "D1", "Database", "Serverless SQLite at edge"),
  svc("cloudflare", "kv", "Workers KV", "Database", "Global key-value store"),
  svc("cloudflare", "r2", "R2", "Storage", "Zero-egress object store"),
  svc("cloudflare", "hyperdrive", "Hyperdrive", "Network", "Pooled Postgres accel."),
  svc("cloudflare", "queues", "Queues", "Messaging", "Async edge queues"),
  svc("cloudflare", "dns-proxy", "DNS / Proxy", "Network", "Anycast DNS & orange cloud"),
  svc("cloudflare", "tunnel", "Cloudflare Tunnel", "Network", "Private origin connector"),
  svc("cloudflare", "waf", "WAF", "Security", "Managed rules & rate limit"),
  svc("cloudflare", "access", "Access (Zero Trust)", "Security", "Identity-aware proxy"),
  svc("cloudflare", "turnstile", "Turnstile", "Security", "Bot verification gate"),
  svc("cloudflare", "workers-ai", "Workers AI", "AI / ML", "Edge GPU inference"),

  // Kubernetes & Self-Hosted / DevOps (20)
  svc("k8s", "pod", "Pod", "Compute", "Smallest deployable unit"),
  svc("k8s", "deployment", "Deployment", "Compute", "Replicated stateless pods"),
  svc("k8s", "statefulset", "StatefulSet", "Database", "Ordered stateful workloads"),
  svc("k8s", "cronjob", "CronJob", "Compute", "Scheduled batch tasks"),
  svc("k8s", "hpa", "HPA", "Compute", "Horizontal autoscaler"),
  svc("k8s", "service", "Service", "Network", "Stable internal DNS/VIP"),
  svc("k8s", "ingress", "Ingress", "Network", "HTTP(S) cluster routing"),
  svc("k8s", "configmap", "ConfigMap", "DevOps", "Non-secret config data"),
  svc("k8s", "secret", "Secret", "Security", "Encoded sensitive config"),
  svc("k8s", "helm", "Helm Chart", "DevOps", "Packaged K8s release"),
  svc("k8s", "docker-compose", "Docker Compose", "DevOps", "Local/single-host stack"),
  svc("k8s", "nginx", "Nginx", "Network", "Reverse proxy / static"),
  svc("k8s", "traefik", "Traefik", "Network", "Dynamic edge proxy"),
  svc("k8s", "caddy", "Caddy", "Network", "Auto-TLS web server"),
  svc("k8s", "tailscale", "Tailscale", "Security", "WireGuard mesh VPN"),
  svc("k8s", "terraform", "Terraform", "DevOps", "Infrastructure as code"),
  svc("k8s", "github-actions", "GitHub Actions", "DevOps", "CI/CD workflows"),
  svc("k8s", "prometheus", "Prometheus", "Observability", "Metrics scraping & TSDB"),
  svc("k8s", "grafana", "Grafana", "Observability", "Dashboards & alerts"),
  svc("k8s", "loki", "Loki", "Observability", "Log aggregation"),

  // AI & Data Stack (14)
  svc("ai", "openai", "OpenAI API", "AI / ML", "GPT / reasoning / embeddings"),
  svc("ai", "claude", "Claude API", "AI / ML", "Anthropic models & agents"),
  svc("ai", "gemini", "Gemini API", "AI / ML", "Multimodal Google models"),
  svc("ai", "ollama", "Ollama", "AI / ML", "Local LLM runner"),
  svc("ai", "vllm", "vLLM", "AI / ML", "High-throughput serving"),
  svc("ai", "pgvector", "pgvector", "Database", "Vector search in Postgres"),
  svc("ai", "qdrant", "Qdrant", "Database", "Dedicated vector database"),
  svc("ai", "kafka", "Apache Kafka", "Messaging", "Distributed event log"),
  svc("ai", "airflow", "Airflow", "Data", "DAG orchestration", "uml.service"),
  svc("ai", "dbt", "dbt", "Data", "SQL transform pipelines", "uml.service"),
  svc("ai", "duckdb", "DuckDB", "Data", "Embedded OLAP analytics", "uml.database"),
  svc("ai", "clickhouse", "ClickHouse", "Data", "Columnar analytics DB", "uml.database"),
  svc("ai", "postgres", "PostgreSQL", "Database", "Primary relational store"),
  svc("ai", "redis", "Redis", "Database", "Cache / streams / locks"),
] as const;

export function getCloudServiceByKey(key: string | undefined): CloudServiceEntry | undefined {
  if (!key) return undefined;
  return CLOUD_SERVICES.find((s) => s.key === key);
}
