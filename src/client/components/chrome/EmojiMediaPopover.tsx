import { useRef, useState } from "react";
import { ImagePlus, Link2, Upload } from "lucide-react";
import { isSafeMediaSrc, MAX_MEDIA_BYTES } from "../../../shared/schema.js";

const EMOJI_SETS: Array<{ key: string; label: string; emojis: string[] }> = [
  {
    key: "react",
    label: "React",
    emojis: ["👍", "👎", "❤️", "🔥", "🎉", "😂", "🤔", "😮", "👏", "💯", "🙌", "👀", "✅", "❌", "⚠️", "🚀"],
  },
  {
    key: "work",
    label: "Work",
    emojis: ["💡", "🧠", "📌", "📝", "📊", "📈", "📉", "🎯", "🛠️", "⚙️", "🔒", "🔑", "🧪", "🐛", "✨", "⏱️"],
  },
  {
    key: "biz",
    label: "Biz",
    emojis: ["💰", "💳", "🏢", "🤝", "📣", "🎁", "🏷️", "🏆", "🥇", "📦", "🚚", "🧭", "⭐", "🚩", "🔔", "📅"],
  },
  {
    key: "fun",
    label: "Fun",
    emojis: ["😄", "🥳", "😎", "🤯", "🤩", "☕", "🍕", "🍜", "🧋", "🐱", "🐶", "🦄", "🎮", "🎵", "🌈", "👑"],
  },
];

interface EmojiMediaPopoverProps {
  onPickEmoji: (emoji: string) => void;
  onInsertMedia: (payload: {
    src: string;
    alt: string;
    mimeType: "image/gif" | "image/png" | "image/jpeg" | "image/webp";
  }) => void;
  onError: (msg: string) => void;
}

async function uploadMediaDataUri(dataUri: string): Promise<string> {
  try {
    const res = await fetch("/api/media", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dataUri }),
    });
    if (!res.ok) return dataUri;
    const data = (await res.json()) as { url?: unknown };
    if (typeof data.url === "string" && data.url.startsWith("/api/media/")) {
      return data.url;
    }
    return dataUri;
  } catch {
    return dataUri;
  }
}

export function fileToMediaPayload(file: File): Promise<{
  src: string;
  alt: string;
  mimeType: "image/gif" | "image/png" | "image/jpeg" | "image/webp";
}> {
  const allowed: Array<"image/gif" | "image/png" | "image/jpeg" | "image/webp"> = [
    "image/gif",
    "image/png",
    "image/jpeg",
    "image/webp",
  ];
  const lowerName = file.name.toLowerCase();
  const mime = allowed.includes(file.type as (typeof allowed)[number])
    ? (file.type as (typeof allowed)[number])
    : lowerName.endsWith(".gif")
      ? "image/gif"
      : lowerName.endsWith(".png")
        ? "image/png"
        : lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")
          ? "image/jpeg"
          : lowerName.endsWith(".webp")
            ? "image/webp"
            : null;
  if (!mime) {
    return Promise.reject(new Error("Supported formats: GIF, PNG, JPG, WebP."));
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return Promise.reject(
      new Error(`File too large (${(file.size / 1_000_000).toFixed(2)} MB). Max embedded size is 1.5 MB so .frameboard.json stays portable.`),
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!isSafeMediaSrc(result)) {
        reject(new Error("File could not be encoded as a safe image."));
        return;
      }
      void uploadMediaDataUri(result).then((src) => {
        resolve({
          src,
          alt: file.name.slice(0, 80) || "Uploaded image",
          mimeType: mime,
        });
      });
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

export function EmojiMediaPopover({
  onPickEmoji,
  onInsertMedia,
  onError,
}: EmojiMediaPopoverProps) {
  const [tab, setTab] = useState<"emoji" | "gif">("emoji");
  const [emojiCat, setEmojiCat] = useState("react");
  const [urlInput, setUrlInput] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeSet = EMOJI_SETS.find((s) => s.key === emojiCat) ?? EMOJI_SETS[0];

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!isSafeMediaSrc(raw) || raw.startsWith("data:")) {
      onError("Enter a valid https:// GIF/image URL (or upload a file below).");
      return;
    }
    const lower = raw.toLowerCase().split("?")[0];
    const mimeType = lower.endsWith(".png")
      ? "image/png"
      : lower.endsWith(".webp")
        ? "image/webp"
        : lower.endsWith(".jpg") || lower.endsWith(".jpeg")
          ? "image/jpeg"
          : "image/gif";
    onInsertMedia({ src: raw, alt: "Linked GIF / Image", mimeType });
    setUrlInput("");
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const payload = await fileToMediaPayload(file);
      onInsertMedia(payload);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Upload failed.");
    }
  };

  return (
    <div className="tool-popover emoji-media-popover" data-testid="emoji-media-popover">
      <div className="symbol-cat-tabs" style={{ marginBottom: 6 }}>
        <button
          type="button"
          className={`symbol-cat-btn ${tab === "emoji" ? "active" : ""}`}
          onClick={() => setTab("emoji")}
          data-testid="tab-emoji"
        >
          Emoji
        </button>
        <button
          type="button"
          className={`symbol-cat-btn ${tab === "gif" ? "active" : ""}`}
          onClick={() => setTab("gif")}
          data-testid="tab-gif"
        >
          <ImagePlus size={11} style={{ marginRight: 3 }} />
          GIF / Image
        </button>
      </div>

      {tab === "emoji" ? (
        <>
          <div className="symbol-cat-tabs" style={{ marginBottom: 6 }}>
            {EMOJI_SETS.map((s) => (
              <button
                key={s.key}
                type="button"
                className={`symbol-cat-btn ${emojiCat === s.key ? "active" : ""}`}
                onClick={() => setEmojiCat(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="emoji-grid">
            {activeSet.emojis.map((em) => (
              <button
                key={em}
                type="button"
                className="emoji-btn"
                onClick={() => onPickEmoji(em)}
                title={`Place ${em}`}
                data-testid={`pick-emoji-${em}`}
              >
                {em}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <input
            ref={fileRef}
            type="file"
            accept="image/gif,image/png,image/jpeg,image/webp,.gif,.png,.jpg,.jpeg,.webp"
            style={{ display: "none" }}
            onChange={(e) => void handleFile(e)}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ width: "100%", justifyContent: "center" }}
            onClick={() => fileRef.current?.click()}
            data-testid="upload-gif-btn"
          >
            <Upload size={13} /> Upload GIF / Image (≤1.5 MB)
          </button>
          <div className="drawer-hint" style={{ margin: 0 }}>
            Uploaded to deduplicated <code>/api/media</code> store (≤1.5 MB) — or drag &amp; drop a GIF directly onto the canvas.
          </div>
          <form onSubmit={handleUrlSubmit} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <input
              type="url"
              className="mini-input"
              placeholder="https://.../reaction.gif"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              data-testid="gif-url-input"
            />
            <button type="submit" className="btn btn-sm" style={{ width: "100%", justifyContent: "center" }}>
              <Link2 size={12} /> Insert from HTTPS URL
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
