import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { api, ApiError, type Envelope } from "../../lib/api";
import type { ImageCandidate } from "../../types";
import PlatformShell from "./PlatformShell";

interface Coverage {
  name: string;
  rank: string;
  total: number;
  four: number;
  three: number;
  two: number;
  one: number;
  none: number;
  pending: number;
  rejected: number;
  photos: number;
}
interface Batch {
  number: number;
  photos: number;
  products: number;
  live: number;
  publishedAt: string | null;
}
interface PhotoProduct {
  id: string;
  sku: string;
  name: string;
  genericName: string;
  maker: string;
  photos: number;
  pending: number;
}

const TYPE_LABEL: Record<ImageCandidate["imageType"], string> = { FRONT: "Front", BACK: "Back", SIDE: "Side", CONTENTS: "Contents", OTHER: "Other view" };
const RIGHTS_LABEL: Record<ImageCandidate["licenseStatus"], string> = {
  UNCONFIRMED: "Permission to use: not confirmed",
  PERMISSION_GRANTED: "Maker gave permission",
  LICENSED: "Licensed",
  OWN_PHOTO: "Our own photo",
};
// How the match was checked. Never a claim that the maker approved us.
const STATUS = (i: ImageCandidate) =>
  i.verificationStatus !== "VERIFIED" ? "Not on the site" : i.sourceType?.startsWith("manufacturer") ? "From the maker’s own source, matched to the pack text" : i.licenseStatus === "LICENSED" ? "Authorised supplier source" : "Checked by hand";
const REJECT = [
  ["REJECTED", "Reject"],
  ["WRONG_MEDICINE", "Wrong medicine"],
  ["WRONG_MANUFACTURER", "Wrong maker"],
  ["REQUEST_BETTER_IMAGE", "Need a better photo"],
] as const;

const cell = "px-3 py-2 text-right tabular-nums";

export default function PlatformPhotos() {
  const [q, setQ] = useState("");
  const [rank, setRank] = useState("");
  const [mcat, setMcat] = useState("");
  const [photos, setPhotos] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<PhotoProduct | null>(null);

  const cov = useQuery({
    queryKey: ["photo-coverage"],
    queryFn: () => api.get<Envelope<{ mcats: Coverage[]; totals: Coverage[]; batches: Batch[] }>>("/api/v1/platform/enrichment/photo-coverage"),
    retry: false,
  });
  const params = new URLSearchParams({ q, mcat, rank, photos, page: String(page) }).toString();
  const list = useQuery({
    queryKey: ["photo-products", params],
    queryFn: () => api.get<Envelope<{ items: PhotoProduct[]; total: number; pageSize: number }>>(`/api/v1/platform/enrichment/photo-products?${params}`),
    placeholderData: keepPreviousData,
    retry: false,
  });

  const filter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(1);
  };
  const setRankF = filter(setRank);
  const setMcatF = filter(setMcat);
  const setPhotosF = filter(setPhotos);
  const mcats = (cov.data?.data.mcats ?? []).filter((m) => !rank || m.rank === rank);
  const d = list.data?.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;

  return (
    <PlatformShell>
      <div className="space-y-6 p-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Product photos</h1>
          <p className="text-sm text-slate-500">Counts approved pictures of the real pack: photos, and official drawn pictures from the brand. Our own illustrations do not count. Rank sets which photos to look for first, nothing else.</p>
        </div>
        {(cov.error || list.error) && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {cov.error instanceof ApiError ? cov.error.message : list.error instanceof ApiError ? list.error.message : "Could not load the photo numbers."}
          </p>
        )}

        <CoverageTable caption="By rank (each product counted once, under its best rank)" rows={cov.data?.data.totals ?? []} nameOf={(r) => (r.rank === "all" ? "All products" : r.rank === "none" ? "No MCAT" : `Rank ${r.rank}`)} />

        <div className="flex flex-wrap gap-3 text-sm">
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by name" aria-label="Search products" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5" />
          <label className="flex items-center gap-2">
            Rank
            <select value={rank} onChange={(e) => { setRankF(e.target.value); setMcat(""); }} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5">
              <option value="">All</option>
              {["A", "B", "C"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            MCAT
            <select value={mcat} onChange={(e) => setMcatF(e.target.value)} className="max-w-xs rounded-lg border border-slate-300 bg-white px-2 py-1.5">
              <option value="">All</option>
              {mcats.map((m) => <option key={m.name} value={m.name}>{m.name} ({m.total})</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            Photos
            <select value={photos} onChange={(e) => setPhotosF(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5">
              <option value="">Any</option>
              <option value="none">No photo</option>
              <option value="some">Has a photo</option>
              <option value="partial">Partly complete (1–2)</option>
              <option value="complete">Complete (3 or more)</option>
              <option value="pending">Waiting for review</option>
              <option value="rejected">Has a rejected photo</option>
            </select>
          </label>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm" data-testid="photo-products">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr><th className="px-3 py-2">Product</th><th className="px-3 py-2">Maker</th><th className={cell}>Photos</th><th className={cell}>To review</th><th className="px-3 py-2" /></tr>
            </thead>
            <tbody>
              {d?.items.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="px-3 py-2"><span className="font-medium text-slate-900">{p.name}</span><span className="block text-xs text-slate-500">{p.genericName}</span></td>
                  <td className="px-3 py-2 text-slate-600">{p.maker || "Not known"}</td>
                  <td className={cell}>{p.photos}</td>
                  <td className={cell}>{p.pending || ""}</td>
                  <td className="px-3 py-2 text-right"><button onClick={() => setOpen(p)} className="font-semibold text-brand-700 hover:underline">Open</button></td>
                </tr>
              ))}
              {d?.items.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">No products match.</td></tr>}
            </tbody>
          </table>
        </div>
        {d && (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
            Page {page} of {pages} · {d.total} products
            <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        )}

        {!!cov.data?.data.batches.length && (
          <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
            <h2 className="font-semibold text-slate-700">Published batches</h2>
            <ul className="mt-1 text-slate-600">
              {cov.data.data.batches.map((b) => (
                <li key={b.number}>Batch {b.number}: {b.photos} photos of {b.products} products, {b.live} on the site{b.publishedAt ? `, ${new Date(b.publishedAt).toLocaleDateString("en-IN")}` : ""}</li>
              ))}
            </ul>
          </div>
        )}
        <CoverageTable caption="By MCAT (a product can be in several)" rows={mcats} nameOf={(r) => r.name} onPick={(r) => { setMcatF(r.name); window.scrollTo({ top: 0 }); }} />
      </div>
      {open && <Photos product={open} onClose={() => setOpen(null)} />}
    </PlatformShell>
  );
}

function CoverageTable({ caption, rows, nameOf, onPick }: { caption: string; rows: Coverage[]; nameOf: (r: Coverage) => string; onPick?: (r: Coverage) => void }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <caption className="px-3 py-2 text-left text-sm font-semibold text-slate-700">{caption}</caption>
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-left">Rank</th>
            {["Products", "4+ photos", "3 photos", "2 photos", "1 photo", "No photo", "To review", "Rejected", "Photos live"].map((h) => <th key={h} className={cell}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name + r.rank} className="border-t border-slate-100">
              <td className="px-3 py-2">{onPick ? <button onClick={() => onPick(r)} className="text-left font-medium text-brand-700 hover:underline">{nameOf(r)}</button> : nameOf(r)}</td>
              <td className="px-3 py-2">{["A", "B", "C", "-VE"].includes(r.rank) ? r.rank : ""}</td>
              {[r.total, r.four, r.three, r.two, r.one, r.none, r.pending, r.rejected, r.photos].map((n, i) => <td key={i} className={cell}>{n}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Every stored photo of one product: approve, reject, or change the order.
function Photos({ product, onClose }: { product: PhotoProduct; onClose: () => void }) {
  const qc = useQueryClient();
  const base = `/api/v1/platform/enrichment/products/${product.id}`;
  const q = useQuery({ queryKey: ["enrichment-images", product.id], queryFn: () => api.get<Envelope<ImageCandidate[]>>(`${base}/images`) });
  const done = () => Promise.all([["enrichment-images", product.id], ["photo-coverage"], ["photo-products"]].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const decide = useMutation({ mutationFn: (v: { imageId: string; imageDecision: string }) => api.patch(base, v), onSuccess: done });
  const order = useMutation({ mutationFn: (imageIds: string[]) => api.put(`${base}/images/order`, { imageIds }), onSettled: done });
  const all = q.data?.data ?? [];
  const live = all.filter((i) => i.verificationStatus === "VERIFIED");
  const busy = decide.isPending || order.isPending;
  const err = decide.error ?? order.error ?? q.error;
  const move = (i: number, by: number) => {
    const ids = live.map((x) => x.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    order.mutate(ids);
  };
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30" onClick={onClose}>
      <div role="dialog" aria-label={`Photos of ${product.name}`} className="h-full w-full max-w-2xl overflow-y-auto bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900">{product.name}</h2>
            <p className="text-xs text-slate-500">{product.genericName} · {product.maker || "maker not known"} · {product.sku}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
        </div>
        {err && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err instanceof ApiError ? err.message : "That did not work. Try again."}</p>}
        {q.isSuccess && all.length === 0 && <p className="text-sm text-slate-500">No photo has been found for this product yet.</p>}
        <AddPhoto base={base} onDone={done} />
        <p className="mb-3 text-xs text-slate-500">Before you approve, read the pack: brand, strength, form and maker must all match the product above.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {[...live, ...all.filter((i) => i.verificationStatus !== "VERIFIED")].map((i) => {
            const pos = live.indexOf(i);
            return (
              <figure key={i.id} className={`rounded-xl border border-slate-200 p-3 text-xs ${i.verificationStatus === "REJECTED" ? "opacity-60" : ""}`}>
                <a href={i.originalUrl ?? i.url} target="_blank" rel="noreferrer"><img src={i.url} alt={`${product.name}, ${TYPE_LABEL[i.imageType]}`} loading="lazy" className="aspect-square w-full object-contain" /></a>
                <figcaption className="mt-2 space-y-1 text-slate-600">
                  <span className="block font-semibold text-slate-900">{TYPE_LABEL[i.imageType]} · {i.verificationStatus === "VERIFIED" ? (pos === 0 ? "Main photo" : "Shown to customers") : i.verificationStatus === "PENDING" ? "Waiting for review" : "Rejected"}</span>
                  <span className="block">{i.width && i.height ? `${i.width} × ${i.height}` : "Size unknown"} · {i.sourceName ?? "Source not recorded"}</span>
                  <span className="block">{RIGHTS_LABEL[i.licenseStatus]}</span>
                  <span className="block">{STATUS(i)}</span>
                  {i.packText && <span className="block">On the pack: {i.packText}</span>}
                  {i.qaNotes && <span className="block text-amber-700">{i.qaNotes}</span>}
                  {i.sourcePageUrl && <a href={i.sourcePageUrl} target="_blank" rel="noreferrer" className="underline">Source page</a>}
                </figcaption>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pos >= 0 && live.length > 1 && (
                    <>
                      <button disabled={busy || pos === 0} onClick={() => move(pos, -1)} aria-label="Move earlier" className="rounded-lg border border-slate-300 p-1.5 disabled:opacity-40"><ArrowLeft size={14} /></button>
                      <button disabled={busy || pos === live.length - 1} onClick={() => move(pos, 1)} aria-label="Move later" className="rounded-lg border border-slate-300 p-1.5 disabled:opacity-40"><ArrowRight size={14} /></button>
                    </>
                  )}
                  {pos >= 0 && (
                    <button disabled={busy} onClick={() => window.confirm("Take this photo off the site?") && decide.mutate({ imageId: i.id, imageDecision: "REJECTED" })} className="rounded-lg border border-red-300 px-2.5 py-1.5 text-red-700 disabled:opacity-50">Remove from site</button>
                  )}
                  {i.verificationStatus === "PENDING" && (
                    <>
                      <button disabled={busy} onClick={() => decide.mutate({ imageId: i.id, imageDecision: "APPROVE" })} className="rounded-lg bg-green-600 px-2.5 py-1.5 font-semibold text-white disabled:opacity-50">Approve</button>
                      {REJECT.map(([key, label]) => (
                        <button key={key} disabled={busy} onClick={() => decide.mutate({ imageId: i.id, imageDecision: key })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 disabled:opacity-50">{label}</button>
                      ))}
                    </>
                  )}
                </div>
              </figure>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// A photo staff took of the real pack, or got from the maker with permission.
function AddPhoto({ base, onDone }: { base: string; onDone: () => unknown }) {
  const [rights, setRights] = useState("OWN_PHOTO");
  const add = useMutation({ mutationFn: (form: FormData) => api.upload(`${base}/images`, form), onSuccess: onDone });
  const field = "w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5";
  return (
    <details className="mb-4 rounded-xl border border-slate-200 p-3 text-sm">
      <summary className="cursor-pointer font-semibold text-slate-900">Add a photo</summary>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          add.mutate(new FormData(form), { onSuccess: () => form.reset() });
        }}
      >
        <label className="sm:col-span-2">Photo of the real pack (JPG, PNG or WebP)<input name="file" type="file" accept="image/jpeg,image/png,image/webp" required className={field} /></label>
        <label>It shows
          <select name="imageType" className={field}>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label>Where it is from
          <select name="rights" value={rights} onChange={(e) => setRights(e.target.value)} className={field}>
            <option value="OWN_PHOTO">We took it ourselves</option>
            <option value="PERMISSION_GRANTED">Maker sent it with permission</option>
            <option value="LICENSED">Licensed source</option>
          </select>
        </label>
        <label className="sm:col-span-2">Brand and strength printed on the pack<input name="packText" required maxLength={300} className={field} /></label>
        {rights !== "OWN_PHOTO" && <label className="sm:col-span-2">Who gave permission, and when<input name="rightsNote" required maxLength={500} className={field} /></label>}
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={add.isPending} className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white disabled:opacity-50">{add.isPending ? "Saving…" : "Save for review"}</button>
          {add.isSuccess && <span role="status" className="text-green-700">Saved. Approve it below to show it to customers.</span>}
          {add.error && <span role="alert" className="text-red-700">{add.error instanceof ApiError ? add.error.message : "The photo was not saved. Try again."}</span>}
        </div>
      </form>
    </details>
  );
}
