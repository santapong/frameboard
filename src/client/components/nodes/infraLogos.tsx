import type { ReactNode } from "react";

/**
 * Self-hosted, zero-dependency geometric SVG brand icons for architecture diagrams
 * (cloud, containers, proxies, databases, messaging, observability, runtimes, AI).
 * Clean original vector marks inspired by platform colors/concepts.
 * All product names remain trademarks of their respective owners.
 */
export interface BrandLogoSpec {
  bg: string;
  fg: string;
  mark: string;
}

export const BRAND_LOGO_SPECS: Record<string, BrandLogoSpec> = {
  "logo-aws": { bg: "#232F3E", fg: "#FF9900", mark: "AWS" },
  "logo-gcp": { bg: "#1A73E8", fg: "#FFFFFF", mark: "GCP" },
  "logo-azure": { bg: "#0078D4", fg: "#FFFFFF", mark: "AZ" },
  "logo-cloudflare": { bg: "#F38020", fg: "#FFFFFF", mark: "CF" },
  "logo-vercel": { bg: "#111827", fg: "#FFFFFF", mark: "▲" },
  "logo-docker": { bg: "#2496ED", fg: "#FFFFFF", mark: "DK" },
  "logo-k8s": { bg: "#326CE5", fg: "#FFFFFF", mark: "K8" },
  "logo-terraform": { bg: "#7B42BC", fg: "#FFFFFF", mark: "TF" },
  "logo-helm": { bg: "#0F1689", fg: "#FFFFFF", mark: "HM" },
  "logo-nginx": { bg: "#009639", fg: "#FFFFFF", mark: "NX" },
  "logo-traefik": { bg: "#24A1C1", fg: "#FFFFFF", mark: "TR" },
  "logo-caddy": { bg: "#1F88C0", fg: "#FFFFFF", mark: "CD" },
  "logo-github": { bg: "#181717", fg: "#FFFFFF", mark: "GH" },
  "logo-gitlab": { bg: "#FC6D26", fg: "#FFFFFF", mark: "GL" },
  "logo-linux": { bg: "#1E293B", fg: "#FCC624", mark: "LX" },
  "logo-tailscale": { bg: "#242424", fg: "#FFFFFF", mark: "TS" },
  "logo-postgres": { bg: "#336791", fg: "#FFFFFF", mark: "PG" },
  "logo-mysql": { bg: "#00758F", fg: "#FFFFFF", mark: "MY" },
  "logo-mongo": { bg: "#13AA52", fg: "#FFFFFF", mark: "MG" },
  "logo-redis": { bg: "#DC382D", fg: "#FFFFFF", mark: "RD" },
  "logo-sqlite": { bg: "#003B57", fg: "#7EC8E3", mark: "SQ" },
  "logo-kafka": { bg: "#18181B", fg: "#FFFFFF", mark: "KF" },
  "logo-rabbitmq": { bg: "#FF6600", fg: "#FFFFFF", mark: "MQ" },
  "logo-graphql": { bg: "#E10098", fg: "#FFFFFF", mark: "GQ" },
  "logo-grpc": { bg: "#244C5A", fg: "#46C1E6", mark: "RP" },
  "logo-prometheus": { bg: "#E6522C", fg: "#FFFFFF", mark: "PM" },
  "logo-grafana": { bg: "#F46800", fg: "#FFFFFF", mark: "GF" },
  "logo-elastic": { bg: "#005571", fg: "#FEC514", mark: "ES" },
  "logo-sentry": { bg: "#362D59", fg: "#FFFFFF", mark: "SN" },
  "logo-node": { bg: "#339933", fg: "#FFFFFF", mark: "ND" },
  "logo-python": { bg: "#3776AB", fg: "#FFD43B", mark: "PY" },
  "logo-go": { bg: "#00ADD8", fg: "#FFFFFF", mark: "GO" },
  "logo-rust": { bg: "#B7410E", fg: "#FFFFFF", mark: "RS" },
  "logo-ts": { bg: "#3178C6", fg: "#FFFFFF", mark: "TS" },
  "logo-react": { bg: "#20232A", fg: "#61DAFB", mark: "RE" },
  "logo-openai": { bg: "#10A37F", fg: "#FFFFFF", mark: "AI" },
  "logo-anthropic": { bg: "#D97757", fg: "#FFFFFF", mark: "CL" },
  "logo-ollama": { bg: "#111827", fg: "#F8FAFC", mark: "OL" },
};

/** Clean 24×24 geometric glyphs rendered inside each rounded badge. */
function renderVectorGlyph(logoKey: string, fg: string): ReactNode | null {
  switch (logoKey) {
    case "logo-gcp":
      return (
        <>
          <path d="M12 5.2L17.6 8.4V11L12 7.8L6.4 11V8.4Z" fill="#EA4335" />
          <path d="M17.6 8.4V14.8L15.2 16.2V11L17.6 9.6Z" fill="#FBBC04" />
          <path d="M6.4 11L12 14.2L15.2 12.4V16.2L12 18L6.4 14.8Z" fill="#34A853" />
          <circle cx="12" cy="11.6" r="2.2" fill="#4285F4" stroke="#FFFFFF" strokeWidth="1" />
        </>
      );
    case "logo-aws":
      return (
        <>
          <path d="M6.5 14.8C9.8 17.5 14.2 17.5 17.5 14.8" stroke="#FF9900" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          <path d="M15.8 14.1L18.1 14.5L17.4 16.8" stroke="#FF9900" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <text x="12" y="12.1" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800" fontFamily="Inter, system-ui, sans-serif">aws</text>
        </>
      );
    case "logo-azure":
      return (
        <>
          <path d="M13.2 5L6.5 17.8H10.5L14.4 9.8L13.2 5Z" fill="#50E6FF" />
          <path d="M13.2 5L10.9 15.2L15.4 16.1L18.2 17.8H10.5L13.2 5Z" fill="#FFFFFF" fillOpacity="0.92" />
        </>
      );
    case "logo-cloudflare":
      return (
        <>
          <path d="M6.5 15.8H17.3C18.6 15.8 19.6 14.9 19.6 13.7C19.6 12.6 18.8 11.7 17.7 11.6C17.4 9.5 15.6 8 13.5 8C11.7 8 10.2 9 9.6 10.6C9.2 10.4 8.8 10.3 8.3 10.3C6.8 10.3 5.5 11.5 5.4 13C4.6 13.2 4 13.9 4 14.7C4 15.3 5.2 15.8 6.5 15.8Z" fill="#FFFFFF" />
          <path d="M14.2 13L18.4 11.9" stroke="#F38020" strokeWidth="1.2" strokeLinecap="round" />
        </>
      );
    case "logo-vercel":
      return <path d="M12 6.2L18.8 17.6H5.2L12 6.2Z" fill={fg} />;
    case "logo-docker":
      return (
        <>
          <rect x="6" y="10.2" width="2.6" height="2.3" rx="0.3" fill={fg} />
          <rect x="9.1" y="10.2" width="2.6" height="2.3" rx="0.3" fill={fg} />
          <rect x="12.2" y="10.2" width="2.6" height="2.3" rx="0.3" fill={fg} />
          <rect x="9.1" y="7.4" width="2.6" height="2.3" rx="0.3" fill={fg} />
          <rect x="12.2" y="7.4" width="2.6" height="2.3" rx="0.3" fill={fg} />
          <path d="M4.5 13.3H17.3C18.2 13.3 19.3 12.6 19.7 11.4C20.2 12.1 20 13.2 19.2 13.9C17.8 16.3 15 17.8 11.4 17.8C7.6 17.8 5 16 4.5 13.3Z" fill={fg} />
        </>
      );
    case "logo-k8s":
      return (
        <>
          <polygon points="12,4.8 18.2,7.9 19.5,14.5 15.1,19.2 8.9,19.2 4.5,14.5 5.8,7.9" fill="none" stroke={fg} strokeWidth="1.4" />
          <circle cx="12" cy="12" r="2.2" fill={fg} />
          <path d="M12 6.5V9.8M12 14.2V17.4M6.9 10.6L10.1 11.4M13.9 12.6L17.1 13.4M17.1 10.6L13.9 11.4M10.1 12.6L6.9 13.4" stroke={fg} strokeWidth="1.3" strokeLinecap="round" />
        </>
      );
    case "logo-terraform":
      return (
        <>
          <polygon points="6,5.5 10.2,8 10.2,12.8 6,10.3" fill="#B794F4" />
          <polygon points="10.8,8.3 15,10.8 15,15.6 10.8,13.1" fill="#FFFFFF" />
          <polygon points="10.8,13.7 15,16.2 15,19.4 10.8,16.9" fill="#FFFFFF" fillOpacity="0.82" />
          <polygon points="15.6,10.8 19.2,8.7 19.2,13.5 15.6,15.6" fill="#D6BCFA" />
        </>
      );
    case "logo-helm":
      return (
        <>
          <circle cx="12" cy="12" r="5" fill="none" stroke={fg} strokeWidth="1.6" />
          <circle cx="12" cy="12" r="1.4" fill={fg} />
          <path d="M12 4.6V19.4M4.6 12H19.4M6.8 6.8L17.2 17.2M17.2 6.8L6.8 17.2" stroke={fg} strokeWidth="1.2" strokeLinecap="round" />
        </>
      );
    case "logo-nginx":
      return (
        <>
          <polygon points="12,4.5 18.6,8.2 18.6,15.8 12,19.5 5.4,15.8 5.4,8.2" fill="none" stroke={fg} strokeWidth="1.5" />
          <path d="M9.2 15.6V8.4L14.8 15.6V8.4" fill="none" stroke={fg} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case "logo-github":
      return (
        <path
          d="M12 4.8C8 4.8 4.8 8 4.8 12C4.8 15.2 6.9 17.9 9.7 18.9C10.1 19 10.2 18.7 10.2 18.5V17C8.2 17.4 7.8 16.1 7.8 16.1C7.4 15.3 7 15 7 15C6.3 14.5 7 14.5 7 14.5C7.8 14.6 8.2 15.3 8.2 15.3C8.9 16.5 10 16.1 10.3 15.9C10.4 15.4 10.6 15.1 10.8 14.9C9.2 14.7 7.6 14.1 7.6 11.4C7.6 10.6 7.9 10 8.3 9.5C8.2 9.3 8 8.6 8.4 7.6C8.4 7.6 9 7.4 10.3 8.3C10.9 8.1 11.4 8.1 12 8.1C12.6 8.1 13.1 8.1 13.7 8.3C15 7.4 15.6 7.6 15.6 7.6C16 8.6 15.8 9.3 15.7 9.5C16.1 10 16.4 10.6 16.4 11.4C16.4 14.1 14.8 14.7 13.2 14.9C13.5 15.1 13.7 15.6 13.7 16.3V18.5C13.7 18.7 13.9 19 14.3 18.9C17.1 17.9 19.2 15.2 19.2 12C19.2 8 16 4.8 12 4.8Z"
          fill={fg}
        />
      );
    case "logo-gitlab":
      return (
        <path
          d="M12 18.8L15.1 9.6H8.9L12 18.8ZM12 18.8L8.9 9.6H4.8L12 18.8ZM4.8 9.6L3.9 12.5C3.8 12.8 3.9 13.2 4.2 13.4L12 18.8L4.8 9.6ZM8.9 9.6L7.4 5.2C7.3 4.9 6.9 4.9 6.8 5.2L4.8 9.6H8.9ZM12 18.8L15.1 9.6H19.2L12 18.8ZM19.2 9.6L20.1 12.5C20.2 12.8 20.1 13.2 19.8 13.4L12 18.8L19.2 9.6ZM15.1 9.6L16.6 5.2C16.7 4.9 17.1 4.9 17.2 5.2L19.2 9.6H15.1Z"
          fill={fg}
        />
      );
    case "logo-tailscale":
      return (
        <>
          {[7, 12, 17].map((cx) =>
            [7, 12, 17].map((cy) => (
              <circle
                key={`${cx}-${cy}`}
                cx={cx}
                cy={cy}
                r="1.7"
                fill={fg}
                fillOpacity={cy === 12 || (cx === 12 && cy === 17) ? 1 : 0.28}
              />
            )),
          )}
        </>
      );
    case "logo-postgres":
    case "logo-mysql":
    case "logo-sqlite":
      return (
        <>
          <ellipse cx="12" cy="7.5" rx="6" ry="2.6" fill="none" stroke={fg} strokeWidth="1.6" />
          <path d="M6 7.5V16.5C6 17.9 8.7 19.1 12 19.1C15.3 19.1 18 17.9 18 16.5V7.5" fill="none" stroke={fg} strokeWidth="1.6" />
          <path d="M6 12C6 13.4 8.7 14.6 12 14.6C15.3 14.6 18 13.4 18 12" fill="none" stroke={fg} strokeWidth="1.5" />
        </>
      );
    case "logo-mongo":
      return (
        <>
          <path d="M12 4.8C12 4.8 16.2 8.9 16.2 13.1C16.2 16 14.3 18.2 12 19.2C9.7 18.2 7.8 16 7.8 13.1C7.8 8.9 12 4.8 12 4.8Z" fill={fg} />
          <path d="M12 9V19" stroke="#0B7A3B" strokeWidth="1.2" strokeLinecap="round" />
        </>
      );
    case "logo-redis":
      return (
        <>
          <polygon points="12,5.6 18.8,8.7 12,11.8 5.2,8.7" fill={fg} />
          <path d="M5.2 12L12 15.1L18.8 12" fill="none" stroke={fg} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M5.2 15.2L12 18.3L18.8 15.2" fill="none" stroke={fg} strokeWidth="1.6" strokeLinejoin="round" />
        </>
      );
    case "logo-kafka":
      return (
        <>
          <circle cx="9.2" cy="12" r="2.2" fill="none" stroke={fg} strokeWidth="1.6" />
          <circle cx="15.8" cy="7.2" r="1.7" fill={fg} />
          <circle cx="15.8" cy="12" r="1.7" fill={fg} />
          <circle cx="15.8" cy="16.8" r="1.7" fill={fg} />
          <path d="M11 10.7L14.2 8.3M11.4 12H14.1M11 13.3L14.2 15.7M9.2 5.4V9.8M9.2 14.2V18.6" stroke={fg} strokeWidth="1.3" strokeLinecap="round" />
        </>
      );
    case "logo-rabbitmq":
      return (
        <path
          d="M6.8 6H8.8V10.8H11V6H13V10.8H16.8C17.5 10.8 18 11.3 18 12V17.4C18 18.1 17.5 18.6 16.8 18.6H7.2C6.5 18.6 6 18.1 6 17.4V6.8C6 6.4 6.4 6 6.8 6ZM13.5 13.6V15.6H15.5V13.6H13.5Z"
          fill={fg}
        />
      );
    case "logo-graphql":
      return (
        <>
          <polygon points="12,5.1 18,8.6 18,15.4 12,18.9 6,15.4 6,8.6" fill="none" stroke={fg} strokeWidth="1.4" />
          <polygon points="12,5.5 17.6,15.2 6.4,15.2" fill="none" stroke={fg} strokeWidth="1.2" />
          {[[12,5.1],[18,8.6],[18,15.4],[12,18.9],[6,15.4],[6,8.6]].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.4" fill={fg} />
          ))}
        </>
      );
    case "logo-prometheus":
      return (
        <>
          <path d="M12 5.2C10.5 7.4 10.4 9.5 12 10.7C13.6 9.5 13.5 7.4 12 5.2ZM8.4 7.8C7.4 9.4 7.6 11.4 9 12.4C9 10.9 8.7 9.5 8.4 7.8ZM15.6 7.8C15.3 9.5 15 10.9 15 12.4C16.4 11.4 16.6 9.4 15.6 7.8Z" fill={fg} />
          <path d="M6.6 14.5H17.4M8.5 17.2H15.5" stroke={fg} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case "logo-grafana":
      return (
        <>
          <path d="M12 5.2C15.8 5.2 18.8 8.2 18.8 12C18.8 15.8 15.8 18.8 12 18.8C8.6 18.8 5.8 16.3 5.3 13C5.2 11.2 6 9.4 7.6 8.6" fill="none" stroke={fg} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2.6" fill={fg} />
        </>
      );
    case "logo-react":
      return (
        <>
          <ellipse cx="12" cy="12" rx="7.2" ry="2.8" fill="none" stroke={fg} strokeWidth="1.3" />
          <ellipse cx="12" cy="12" rx="7.2" ry="2.8" transform="rotate(60 12 12)" fill="none" stroke={fg} strokeWidth="1.3" />
          <ellipse cx="12" cy="12" rx="7.2" ry="2.8" transform="rotate(120 12 12)" fill="none" stroke={fg} strokeWidth="1.3" />
          <circle cx="12" cy="12" r="1.5" fill={fg} />
        </>
      );
    case "logo-openai":
      return (
        <>
          <circle cx="12" cy="12" r="3" fill="none" stroke={fg} strokeWidth="1.4" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <ellipse key={deg} cx="12" cy="8.2" rx="2.6" ry="3.4" transform={`rotate(${deg} 12 12)`} fill="none" stroke={fg} strokeWidth="1.25" />
          ))}
        </>
      );
    case "logo-anthropic":
      return (
        <>
          <path d="M12 5.4L12 18.6M5.4 12L18.6 12M7.3 7.3L16.7 16.7M16.7 7.3L7.3 16.7" stroke={fg} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="12" cy="12" r="1.8" fill={fg} />
        </>
      );
    case "logo-node":
      return (
        <>
          <polygon points="12,4.8 18.4,8.5 18.4,15.5 12,19.2 5.6,15.5 5.6,8.5" fill="none" stroke={fg} strokeWidth="1.6" />
          <text x="12" y="14.3" textAnchor="middle" fill={fg} fontSize="6.6" fontWeight="800" fontFamily="Inter, system-ui, sans-serif">JS</text>
        </>
      );
    case "logo-python":
      return (
        <>
          <path d="M8.8 10.6V7.7C8.8 6.5 10.2 5.5 12 5.5C13.8 5.5 15.2 6.5 15.2 7.7V11.2C15.2 12.2 14.3 13 13.3 13H9.8" fill="#4B8BBE" stroke="#FFFFFF" strokeWidth="0.9" />
          <path d="M15.2 13.4V16.3C15.2 17.5 13.8 18.5 12 18.5C10.2 18.5 8.8 17.5 8.8 16.3V12.8C8.8 11.8 9.7 11 10.7 11H14.2" fill="#FFD43B" stroke="#FFFFFF" strokeWidth="0.9" />
          <circle cx="10.7" cy="7.8" r="0.85" fill="#FFFFFF" />
          <circle cx="13.3" cy="16.2" r="0.85" fill="#3776AB" />
        </>
      );
    case "logo-sentry":
      return (
        <path
          d="M12.8 5.6L19.1 16.8C19.4 17.3 19 18 18.4 18H15.8C15.8 14.6 13.4 11.8 10.1 11.3L11.2 9.4C14.8 9.9 17.6 12.9 17.8 16.6H18.1L12.1 6L9.7 10.2L8.2 9.3L11.4 5.6C11.7 5 12.5 5 12.8 5.6ZM5.6 18C5 18 4.6 17.3 4.9 16.8L6.8 13.4C8.9 13.7 10.6 15.6 10.8 18H5.6Z"
          fill={fg}
        />
      );
    case "logo-elastic":
      return (
        <>
          <rect x="6" y="6.2" width="10.5" height="3.2" rx="1.6" fill="#00BFB3" />
          <rect x="7.5" y="10.4" width="11" height="3.2" rx="1.6" fill="#FEC514" />
          <rect x="6" y="14.6" width="9" height="3.2" rx="1.6" fill="#FFFFFF" />
        </>
      );
    default:
      return null;
  }
}

export function BrandLogoBadge({
  logoKey,
  size = 18,
}: {
  logoKey: string;
  size?: number;
}) {
  const spec = BRAND_LOGO_SPECS[logoKey];
  if (!spec) return null;
  const vector = renderVectorGlyph(logoKey, spec.fg);
  // White-backed badge for multi-color GCP makes colors pop cleanly!
  const bg = logoKey === "logo-gcp" ? "#FFFFFF" : spec.bg;
  const border = logoKey === "logo-gcp" ? "#E2E8F0" : undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={{
        display: "inline-block",
        flexShrink: 0,
        verticalAlign: "middle",
        borderRadius: Math.max(4, Math.round(size * 0.24)),
      }}
      aria-hidden="true"
    >
      <rect
        x={border ? 0.6 : 0}
        y={border ? 0.6 : 0}
        width={border ? 22.8 : 24}
        height={border ? 22.8 : 24}
        rx="5.5"
        fill={bg}
        stroke={border}
        strokeWidth={border ? 1.2 : 0}
      />
      {vector ?? (
        <text
          x="12"
          y={spec.mark.length >= 3 ? "14.4" : "15.2"}
          textAnchor="middle"
          fill={spec.fg}
          fontSize={spec.mark.length >= 3 ? "7.8" : "9.8"}
          fontWeight={800}
          fontFamily="Inter, system-ui, sans-serif"
          letterSpacing="-0.02em"
        >
          {spec.mark}
        </text>
      )}
    </svg>
  );
}
