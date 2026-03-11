"use client";

import dynamic from "next/dynamic";

const FileBrowser = dynamic(() => import("@/components/FileBrowser"), {
  ssr: false,
  loading: () => (
    <div data-test-id="file-browser-container" className="min-h-screen p-6 text-sm text-slate-600">
      Loading file browser...
    </div>
  ),
});

export default function ClientFileBrowser(): React.JSX.Element {
  return <FileBrowser />;
}
