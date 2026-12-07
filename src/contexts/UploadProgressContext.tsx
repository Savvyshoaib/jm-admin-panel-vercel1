import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/apiClient";
import { cn } from "@/lib/utils";
import {
  fetchAllDataExportRows,
  importDataExport,
} from "@/services/dataExportsApi";

type UploadProgressContextValue = {
  active: boolean;
  progress: number;
  fileName: string;
  /** Bumps after a successful import so list pages can refresh. */
  importVersion: number;
  startExcelImport: (file: File) => void;
};

const UploadProgressContext = createContext<UploadProgressContextValue | null>(
  null,
);

function TopEdgeProgressBar({
  active,
  progress,
  fileName,
}: {
  active: boolean;
  progress: number;
  fileName: string;
}) {
  const visible = active || progress > 0;
  if (!visible) return null;

  const pct = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[200]"
      role="status"
      aria-live="polite"
      aria-label={`Uploading ${fileName || "file"}, ${pct} percent`}
    >
      <div className="relative h-[2px] w-full overflow-hidden">
        <div
          className={cn(
            "absolute inset-y-0 left-0 bg-primary transition-[width] duration-300 ease-out",
            "shadow-[0_0_8px_color-mix(in_oklab,var(--primary)_85%,transparent),0_0_16px_color-mix(in_oklab,var(--primary)_50%,transparent)]",
          )}
          style={{ width: `${pct}%` }}
        >
          {active && progress < 100 ? (
            <span className="absolute inset-y-0 right-0 w-20 animate-pulse bg-gradient-to-r from-transparent to-white/50" />
          ) : null}
        </div>
      </div>
      <span
        className="absolute top-1.5 text-[10px] font-semibold tabular-nums text-primary drop-shadow-[0_0_8px_color-mix(in_oklab,var(--primary)_55%,transparent)]"
        style={{
          left: `min(calc(${pct}% - 1.5rem), calc(100% - 2.25rem))`,
        }}
      >
        {pct}%
      </span>
    </div>
  );
}

export function UploadProgressProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileName, setFileName] = useState("");
  const [importVersion, setImportVersion] = useState(0);
  const timerRef = useRef<number | null>(null);
  const busyRef = useRef(false);

  const stopTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    setProgress(8);
    timerRef.current = window.setInterval(() => {
      setProgress((p) => {
        if (p >= 90) return p;
        return Math.min(90, p + Math.random() * 8 + 2);
      });
    }, 280);
  }, [stopTimer]);

  useEffect(() => () => stopTimer(), [stopTimer]);

  const startExcelImport = useCallback(
    (file: File) => {
      if (busyRef.current) {
        toast.message("An upload is already in progress.");
        return;
      }
      busyRef.current = true;
      setFileName(file.name);
      setActive(true);
      startTimer();

      void (async () => {
        try {
          await importDataExport(file);
          setProgress(92);
          // Warm-refresh list data so returning to Data upload is fast.
          await fetchAllDataExportRows({ limit: 100, offset: 0 }).catch(
            () => undefined,
          );
          setProgress(100);
          setImportVersion((v) => v + 1);
          toast.success("Import complete — data updated.");
        } catch (err) {
          toast.error(
            err instanceof ApiError ? err.message : "Unable to import file.",
          );
        } finally {
          stopTimer();
          setActive(false);
          busyRef.current = false;
          window.setTimeout(() => {
            setProgress(0);
            setFileName("");
          }, 650);
        }
      })();
    },
    [startTimer, stopTimer],
  );

  const value = useMemo(
    () => ({
      active,
      progress,
      fileName,
      importVersion,
      startExcelImport,
    }),
    [active, progress, fileName, importVersion, startExcelImport],
  );

  return (
    <UploadProgressContext.Provider value={value}>
      <TopEdgeProgressBar
        active={active}
        progress={progress}
        fileName={fileName}
      />
      {children}
    </UploadProgressContext.Provider>
  );
}

export function useUploadProgress(): UploadProgressContextValue {
  const ctx = useContext(UploadProgressContext);
  if (!ctx) {
    throw new Error(
      "useUploadProgress must be used within UploadProgressProvider",
    );
  }
  return ctx;
}
