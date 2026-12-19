import { useCallback, useEffect, useState } from "react";
import { ToastContainer } from "./components/ToastContainer";
import { useHealthCheck } from "./hooks/useHealthCheck";
import { useRepositories } from "./hooks/useRepositories";
import { useToast } from "./hooks/useToast";
import { DashboardPage } from "./pages/DashboardPage";
import { WorkspacePage } from "./pages/WorkspacePage";
import type { RepositoryResponse } from "./types/api";

function getRepoIdFromHash(): string | null {
  const match = window.location.hash.match(/^#\/repos\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function App() {
  const { toasts, pushToast, dismissToast } = useToast();
  const { health } = useHealthCheck();

  const handleStatusTransition = useCallback(
    (repo: RepositoryResponse) => {
      if (repo.status === "ready") {
        pushToast({
          tone: "success",
          title: `${repo.owner}/${repo.repo_name} indexed`,
          description: `${repo.files.length} files · ${repo.chunk_count} code chunks ready.`,
        });
      } else if (repo.status === "failed") {
        pushToast({
          tone: "error",
          title: `Failed to index ${repo.owner}/${repo.repo_name}`,
          description: repo.error_message || "Repository ingestion failed.",
        });
      }
    },
    [pushToast]
  );

  const {
    repositories,
    isSyncingList,
    isAdding,
    addError,
    clearAddError,
    addRepository,
    refreshRepository,
    removeRepository,
    syncStoredRepositories,
  } = useRepositories({ onStatusTransition: handleStatusTransition });

  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(() =>
    getRepoIdFromHash()
  );

  useEffect(() => {
    const onHashChange = () => {
      setSelectedRepoId(getRepoIdFromHash());
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!selectedRepoId) return;
    const exists = repositories.some((r) => r.id === selectedRepoId);
    if (!exists) {
      void refreshRepository(selectedRepoId);
    }
  }, [selectedRepoId, repositories, refreshRepository]);

  const openRepository = (repoId: string) => {
    setSelectedRepoId(repoId);
    window.location.hash = `#/repos/${encodeURIComponent(repoId)}`;
  };

  const backToDashboard = () => {
    setSelectedRepoId(null);
    if (window.location.hash) {
      window.location.hash = "";
    }
  };

  const handleRemoveRepo = (repoId: string) => {
    const target = repositories.find((r) => r.id === repoId);
    removeRepository(repoId);
    if (target) {
      pushToast({
        tone: "info",
        title: `Removed ${target.owner}/${target.repo_name}`,
      });
    }
  };

  const activeRepo = selectedRepoId
    ? repositories.find((r) => r.id === selectedRepoId) ?? null
    : null;

  return (
    <>
      {activeRepo ? (
        <WorkspacePage
          repo={activeRepo}
          onBack={backToDashboard}
          onRefreshRepo={refreshRepository}
          onCopyPath={(path) =>
            pushToast({
              tone: "info",
              title: "Copied file path",
              description: path,
            })
          }
          onClearChat={() =>
            pushToast({
              tone: "info",
              title: "Conversation cleared",
            })
          }
        />
      ) : (
        <DashboardPage
          health={health}
          repositories={repositories}
          isSyncingList={isSyncingList}
          isAdding={isAdding}
          addError={addError}
          onClearAddError={clearAddError}
          onAddRepository={addRepository}
          onSelectRepository={openRepository}
          onRefreshList={() => void syncStoredRepositories()}
          onRemoveRepository={handleRemoveRepo}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default App;
