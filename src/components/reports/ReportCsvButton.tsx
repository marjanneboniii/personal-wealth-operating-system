"use client";
import { useState } from "react";
import Icon from "@/components/ui/Icon";

export default function ReportCsvButton({
  csv,
  fileName,
}: {
  csv: string;
  fileName: string;
}) {
  const [done, setDone] = useState(false);

  function handleDownload() {
    const safeName = `${fileName}.csv`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safeName;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setDone(true);
    setTimeout(() => setDone(false), 2200);
  }

  return (
    <button
      type="button"
      className="btn btn-soft mrep-csv-btn"
      onClick={handleDownload}
      aria-label="خروجی اکسل / CSV"
    >
      <Icon name="download" size={15} />
      <span>{done ? "دانلود شد" : "خروجی CSV"}</span>
    </button>
  );
}
