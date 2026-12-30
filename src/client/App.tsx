import { useCallback, useEffect, useState } from "react";
import { BoardCanvas } from "./components/canvas/BoardCanvas.js";
import { Dashboard } from "./components/chrome/Dashboard.js";
import { DocsPage } from "./components/docs/DocsPage.js";

interface RouteState {
  view: "dashboard" | "board" | "docs";
  boardId: string | null;
  frameId?: string;
  docsSection?: string;
}

function parseRoute(): RouteState {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  if (path === "/docs" || path.startsWith("/docs/")) {
    return {
      view: "docs",
      boardId: null,
      docsSection: params.get("section") || path.split("/")[2] || undefined,
    };
  }
  const match = path.match(/^\/boards\/([^/]+)$/);
  if (match) {
    return {
      view: "board",
      boardId: decodeURIComponent(match[1]),
      frameId: params.get("frame") || undefined,
    };
  }
  return { view: "dashboard", boardId: null };
}

export function App() {
  const [route, setRoute] = useState<RouteState>(() => parseRoute());

  useEffect(() => {
    const onPop = () => setRoute(parseRoute());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openBoard = useCallback((id: string) => {
    const url = `/boards/${encodeURIComponent(id)}`;
    window.history.pushState({}, "", url);
    setRoute({ view: "board", boardId: id });
  }, []);

  const openDocs = useCallback((section?: string) => {
    const url = section ? `/docs?section=${encodeURIComponent(section)}` : "/docs";
    window.history.pushState({}, "", url);
    setRoute({ view: "docs", boardId: null, docsSection: section });
  }, []);

  const goHome = useCallback(() => {
    window.history.pushState({}, "", "/");
    setRoute({ view: "dashboard", boardId: null });
  }, []);

  if (route.view === "docs") {
    return (
      <DocsPage
        initialSection={route.docsSection}
        onBack={goHome}
        onOpenBoard={openBoard}
      />
    );
  }

  if (route.view === "dashboard" || !route.boardId) {
    return <Dashboard onOpenBoard={openBoard} onOpenDocs={openDocs} />;
  }

  return (
    <BoardCanvas
      key={route.boardId}
      boardId={route.boardId}
      initialFrameId={route.frameId}
      onBack={goHome}
      onOpenBoard={openBoard}
      onOpenDocs={openDocs}
    />
  );
}
