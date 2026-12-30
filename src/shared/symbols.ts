export type SymbolCategory = "logos" | "infra" | "general" | "business" | "marketing" | "fun";

export interface SymbolMeta {
  key: string;
  label: string;
  category: SymbolCategory;
}

export const SYMBOL_CATEGORIES: Array<{ key: SymbolCategory; label: string }> = [
  { key: "logos", label: "Logos" },
  { key: "infra", label: "Infra" },
  { key: "general", label: "General" },
  { key: "business", label: "Business" },
  { key: "marketing", label: "Marketing" },
  { key: "fun", label: "Fun" },
];

export const SYMBOL_LIST: readonly SymbolMeta[] = [
  // Cloud, Infra, Data, Runtime & AI Brand Logos (38 color-coded SVG badges)
  { key: "logo-aws", label: "AWS", category: "logos" },
  { key: "logo-gcp", label: "Google Cloud", category: "logos" },
  { key: "logo-azure", label: "Azure", category: "logos" },
  { key: "logo-cloudflare", label: "Cloudflare", category: "logos" },
  { key: "logo-vercel", label: "Vercel", category: "logos" },
  { key: "logo-docker", label: "Docker", category: "logos" },
  { key: "logo-k8s", label: "Kubernetes", category: "logos" },
  { key: "logo-terraform", label: "Terraform", category: "logos" },
  { key: "logo-helm", label: "Helm", category: "logos" },
  { key: "logo-nginx", label: "Nginx", category: "logos" },
  { key: "logo-traefik", label: "Traefik", category: "logos" },
  { key: "logo-caddy", label: "Caddy", category: "logos" },
  { key: "logo-github", label: "GitHub", category: "logos" },
  { key: "logo-gitlab", label: "GitLab", category: "logos" },
  { key: "logo-linux", label: "Linux", category: "logos" },
  { key: "logo-tailscale", label: "Tailscale", category: "logos" },
  { key: "logo-postgres", label: "PostgreSQL", category: "logos" },
  { key: "logo-mysql", label: "MySQL", category: "logos" },
  { key: "logo-mongo", label: "MongoDB", category: "logos" },
  { key: "logo-redis", label: "Redis", category: "logos" },
  { key: "logo-sqlite", label: "SQLite", category: "logos" },
  { key: "logo-kafka", label: "Kafka", category: "logos" },
  { key: "logo-rabbitmq", label: "RabbitMQ", category: "logos" },
  { key: "logo-graphql", label: "GraphQL", category: "logos" },
  { key: "logo-grpc", label: "gRPC", category: "logos" },
  { key: "logo-prometheus", label: "Prometheus", category: "logos" },
  { key: "logo-grafana", label: "Grafana", category: "logos" },
  { key: "logo-elastic", label: "Elasticsearch", category: "logos" },
  { key: "logo-sentry", label: "Sentry", category: "logos" },
  { key: "logo-node", label: "Node.js", category: "logos" },
  { key: "logo-python", label: "Python", category: "logos" },
  { key: "logo-go", label: "Go", category: "logos" },
  { key: "logo-rust", label: "Rust", category: "logos" },
  { key: "logo-ts", label: "TypeScript", category: "logos" },
  { key: "logo-react", label: "React", category: "logos" },
  { key: "logo-openai", label: "OpenAI", category: "logos" },
  { key: "logo-anthropic", label: "Claude / Anthropic", category: "logos" },
  { key: "logo-ollama", label: "Ollama", category: "logos" },

  // Infrastructure & Cloud outline icons (22)
  { key: "none", label: "Default", category: "infra" },
  { key: "docker", label: "Docker Icon", category: "infra" },
  { key: "k8s", label: "K8s Icon", category: "infra" },
  { key: "nginx", label: "Proxy / Mesh", category: "infra" },
  { key: "gateway", label: "API Gateway", category: "infra" },
  { key: "cloud", label: "Cloud", category: "infra" },
  { key: "server", label: "Server", category: "infra" },
  { key: "worker", label: "Worker", category: "infra" },
  { key: "queue", label: "Queue", category: "infra" },
  { key: "postgres", label: "Database", category: "infra" },
  { key: "sqlite", label: "Storage / Disk", category: "infra" },
  { key: "redis", label: "Cache / Fast", category: "infra" },
  { key: "shield", label: "Auth / WAF", category: "infra" },
  { key: "cpu", label: "AI / Compute", category: "infra" },
  { key: "webhook", label: "Webhook", category: "infra" },
  { key: "globe", label: "Internet / DNS", category: "infra" },
  { key: "terminal", label: "CLI / Shell", category: "infra" },
  { key: "git-branch", label: "Git / Repo", category: "infra" },
  { key: "lock", label: "Secrets / TLS", category: "infra" },
  { key: "key", label: "API Key", category: "infra" },
  { key: "activity", label: "Metrics / APM", category: "infra" },
  { key: "wifi", label: "Network / IoT", category: "infra" },

  // General (14)
  { key: "star", label: "Star", category: "general" },
  { key: "flag", label: "Flag / Milestone", category: "general" },
  { key: "check-circle", label: "Approved", category: "general" },
  { key: "alert-triangle", label: "Warning", category: "general" },
  { key: "info", label: "Info", category: "general" },
  { key: "clock", label: "Timer / SLA", category: "general" },
  { key: "calendar", label: "Schedule", category: "general" },
  { key: "bookmark", label: "Bookmark", category: "general" },
  { key: "map-pin", label: "Location", category: "general" },
  { key: "link", label: "Link", category: "general" },
  { key: "settings", label: "Config", category: "general" },
  { key: "home", label: "Home", category: "general" },
  { key: "mail", label: "Email", category: "general" },
  { key: "bell", label: "Notification", category: "general" },

  // Business (12)
  { key: "briefcase", label: "Business", category: "business" },
  { key: "building", label: "Company", category: "business" },
  { key: "dollar", label: "Revenue", category: "business" },
  { key: "credit-card", label: "Payments", category: "business" },
  { key: "bar-chart", label: "KPI / Report", category: "business" },
  { key: "trending-up", label: "Growth", category: "business" },
  { key: "pie-chart", label: "Share", category: "business" },
  { key: "target", label: "Goal / OKR", category: "business" },
  { key: "award", label: "Certification", category: "business" },
  { key: "users", label: "Team / Org", category: "business" },
  { key: "scale", label: "Legal / Policy", category: "business" },
  { key: "truck", label: "Logistics", category: "business" },

  // Marketing (10)
  { key: "megaphone", label: "Campaign", category: "marketing" },
  { key: "rocket", label: "Launch", category: "marketing" },
  { key: "sparkles", label: "Highlight", category: "marketing" },
  { key: "heart", label: "Customer Love", category: "marketing" },
  { key: "thumbs-up", label: "Like / Vote", category: "marketing" },
  { key: "share", label: "Social Share", category: "marketing" },
  { key: "mouse-pointer", label: "CTR / Click", category: "marketing" },
  { key: "eye", label: "Impressions", category: "marketing" },
  { key: "gift", label: "Promo / Offer", category: "marketing" },
  { key: "tag", label: "Pricing / Tag", category: "marketing" },

  // Fun / Playful (10)
  { key: "smile", label: "Smile", category: "fun" },
  { key: "party-popper", label: "Celebrate", category: "fun" },
  { key: "coffee", label: "Coffee", category: "fun" },
  { key: "pizza", label: "Pizza", category: "fun" },
  { key: "flame", label: "Hot / Lit", category: "fun" },
  { key: "ghost", label: "Ghost / Spooky", category: "fun" },
  { key: "cat", label: "Cat", category: "fun" },
  { key: "dog", label: "Dog", category: "fun" },
  { key: "gamepad", label: "Gaming", category: "fun" },
  { key: "crown", label: "MVP / Crown", category: "fun" },
] as const;

export const SYMBOL_KEYS = SYMBOL_LIST.map((s) => s.key) as [string, ...string[]];
export type SymbolKey = (typeof SYMBOL_LIST)[number]["key"];
