import type { CacDocumentPanelProps } from "../types";

/** The submitted document or photo (CAC document for organizations, photo for individuals) */
export function CacDocumentPanel({ title, imageUrl, alt, onPreview }: CacDocumentPanelProps) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 w-full">
      <h3 className="mb-3 text-sm font-semibold text-slate-900">{title}</h3>
      <button
        type="button"
        onClick={onPreview}
        className="block w-full rounded-lg text-left focus:outline-none focus:ring-2 focus:ring-blue-300"
      >
        <img src={imageUrl} alt={alt} className="h-64 w-full rounded-lg border border-slate-200 object-contain bg-slate-50" />
      </button>
      <p className="mt-3 text-sm text-slate-500">
        Click to open a full-screen comparison with the submitted details.
      </p>
    </article>
  );
}
