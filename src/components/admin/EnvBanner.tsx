import { useEffect } from "react";

const BANNER_HEIGHT = "2rem";
const BANNER_TEXT = "Staging environment for testing";
const STAGING_HOST = "jm-admin-preprod.qiko.ai";

export function EnvBanner() {
  const isStaging = window.location.hostname === STAGING_HOST;

  useEffect(() => {
    if (!isStaging) {
      return;
    }

    document.documentElement.style.setProperty(
      "--env-banner-height",
      BANNER_HEIGHT,
    );
    return () => {
      document.documentElement.style.removeProperty("--env-banner-height");
    };
  }, [isStaging]);

  if (!isStaging) {
    return null;
  }

  return (
    <div
      role="status"
      className="sticky top-0 z-[80] flex h-8 w-full items-center justify-center bg-primary px-3 text-center text-xs font-medium text-primary-foreground sm:text-sm"
    >
      <span className="truncate">{BANNER_TEXT}</span>
    </div>
  );
}
