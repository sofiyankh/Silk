"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Plus, Search, Edit2, Trash2, CheckCircle2, X, AlertTriangle } from "@/components/icons";
import { formatPrice } from "@/lib/money";

export function ProductsManager({ initialProducts }: { initialProducts: any[] }) {
  const [products, setProducts] = useState(initialProducts);
  const [search, setSearch] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [editShopImages, setEditShopImages] = useState<string[]>(["", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form for New Product
  const [form, setForm] = useState({
    nameEn: "",
    nameFr: "",
    slug: "",
    descriptionEn: "450GSM custom heavy terry organic fleece oversized silhouette.",
    descriptionFr: "Sweat à capuche oversize en coton biologique lourd 450GSM.",
    basePriceMillimes: 89000,
    compareAtMillimes: 110000,
    color: "Black",
    colorHex: "#151515",
    imageUrl: "/brand/products/black-signature-hoodie/front.jpg",
    initialStock: 15,
    // 3 shop model photos (shop grid + product page gallery)
    shopImages: ["", "", ""] as string[],
    // Drop membership: when ON the piece hangs on the rails and needs 2 cutouts
    isDrop: false,
    dropId: "",
    collectionName: "",
    railImage: "",
    railBackImage: "",
  });

  const openEditor = (p: any) => {
    const imgs = [...(p.images || [])].sort(
      (a: any, b: any) => (a.position ?? 0) - (b.position ?? 0)
    );
    setEditingProduct({
      ...p,
      isDrop: !!p.dropId,
      dropId: p.dropId || "",
      collectionName: p.collectionName || "",
      railImage: p.railImage || "",
      railBackImage: p.railBackImage || "",
    });
    setEditShopImages([0, 1, 2].map((i) => imgs[i]?.url || ""));
  };

  const updateEditShopImage = (idx: number, value: string) => {
    setEditShopImages((prev) => {
      const next = [...prev];
      next[idx] = value;
      return next;
    });
  };

  const updateFormShopImage = (idx: number, value: string) => {
    setForm((prev) => {
      const next = [...prev.shopImages];
      next[idx] = value;
      return { ...prev, shopImages: next };
    });
  };

  const filtered = products.filter((p) =>
    p.nameEn.toLowerCase().includes(search.toLowerCase()) ||
    p.slug.toLowerCase().includes(search.toLowerCase())
  );

  const handleTogglePublish = async (id: string, currentStatus: boolean) => {
    const nextStatus = !currentStatus;
    // Optimistic UI update
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, isPublished: nextStatus } : p))
    );

    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublished: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update publish status");
    } catch (err: any) {
      alert(err.message || "Could not update status");
      // Revert on error
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, isPublished: currentStatus } : p))
      );
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          shopImages: form.shopImages.map((u) => u.trim()).filter(Boolean),
          dropId: form.isDrop ? form.dropId.trim() : "",
          railImage: form.isDrop ? form.railImage.trim() : "",
          railBackImage: form.isDrop ? form.railBackImage.trim() : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create product");

      setProducts([data.product, ...products]);
      setShowAddModal(false);
      setForm({
        ...form,
        nameEn: "",
        nameFr: "",
        slug: "",
        shopImages: ["", "", ""],
        isDrop: false,
        dropId: "",
        collectionName: "",
        railImage: "",
        railBackImage: "",
      });
    } catch (err: any) {
      setError(err.message || "Failed to create product");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setLoading(true);

    try {
      const res = await fetch(`/api/admin/products/${editingProduct.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...editingProduct,
          shopImages: editShopImages.map((u) => u.trim()).filter(Boolean),
          dropId: editingProduct.isDrop ? String(editingProduct.dropId || "").trim() : "",
          railImage: editingProduct.isDrop
            ? String(editingProduct.railImage || "").trim()
            : "",
          railBackImage: editingProduct.isDrop
            ? String(editingProduct.railBackImage || "").trim()
            : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");

      setProducts(products.map((p) => (p.id === editingProduct.id ? data.product : p)));
      setEditingProduct(null);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePriceUpdate = async (id: string, millimes: number) => {
    if (!Number.isFinite(millimes) || millimes <= 0) return;
    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ basePriceMillimes: Math.round(millimes) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update price");
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, basePriceMillimes: Math.round(millimes) } : p))
      );
    } catch (err: any) {
      alert(err.message || "Could not update price");
    }
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to permanently delete "${name}"?`)) return;

    try {
      const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
      if (res.ok) {
        setProducts(products.filter((p) => p.id !== id));
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Filter and Actions */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-center bg-[#181818] border border-[#272727] p-4 rounded">
        <div className="relative w-full sm:w-80">
          <Search size={14} className="absolute left-3 top-2.5 text-[#666666]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name or SKU..."
            className="w-full bg-[#202020] border border-[#2e2e2e] rounded text-xs pl-8 pr-3 py-2 text-white placeholder-[#666666] focus:outline-none focus:border-[#555555]"
          />
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 bg-white text-black text-xs font-semibold uppercase tracking-wider px-4 py-2 rounded hover:bg-[#e0e0e0] transition"
        >
          <Plus size={14} />
          <span>Add New Product</span>
        </button>
      </div>

      {/* Table */}
      <div className="bg-[#181818] border border-[#272727] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#272727] bg-[#1d1d1d] text-[11px] uppercase tracking-wider text-[#777777]">
                <th className="py-3 px-4">Image</th>
                <th className="py-3 px-4">Name (EN / FR)</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Price</th>
                <th className="py-3 px-4">Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right sticky right-0 bg-[#1d1d1d] z-10 shadow-[-8px_0_12px_-8px_rgba(0,0,0,0.9)]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242424]">
              {filtered.map((p) => {
                const totalStock = p.variants?.reduce((acc: number, v: any) => acc + v.stock, 0) || 0;

                return (
                  <tr key={p.id} className="group hover:bg-[#1f1f1f] transition">
                    <td className="py-3 px-4">
                      <div className="relative w-12 h-14 bg-[#242424] rounded overflow-hidden border border-[#333333]">
                        <Image
                          src={p.images[0]?.url || "/brand/products/butterfly-hoodie/front.jpg"}
                          alt={p.nameEn}
                          fill
                          className="object-cover"
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-white block">{p.nameEn}</span>
                      <span className="text-[10px] text-[#666666] font-mono">{p.slug}</span>
                      {p.dropId ? (
                        <span className="mt-1 inline-flex items-center gap-1.5 text-[9px] uppercase tracking-wider font-semibold text-emerald-400">
                          <span className="size-1.5 rounded-full bg-emerald-400" />
                          {p.dropId}
                          {p.collectionName ? (
                            <span className="text-[#666666] normal-case tracking-normal font-normal">
                              · {p.collectionName}
                            </span>
                          ) : null}
                        </span>
                      ) : p.collectionName ? (
                        <span className="mt-1 block text-[9px] uppercase tracking-wider text-[#777777]">
                          {p.collectionName}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 text-[#aaaaaa]">
                      {p.category?.nameEn || "Hoodies"}
                    </td>
                    <td className="py-3 px-4">
                      <input
                        type="number"
                        min={1}
                        step={500}
                        key={`price-${p.id}-${p.basePriceMillimes}`}
                        defaultValue={p.basePriceMillimes}
                        onBlur={(e) => {
                          const next = Number(e.currentTarget.value);
                          if (next !== p.basePriceMillimes) {
                            handlePriceUpdate(p.id, next);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                        title="Base price in millimes — edit and press Enter to save"
                        className="w-24 bg-[#202020] border border-[#2e2e2e] rounded px-2 py-1 text-white font-mono font-semibold focus:outline-none focus:border-[#555555]"
                      />
                      <span className="block mt-0.5 text-[10px] text-[#777777]">
                        {formatPrice(p.basePriceMillimes)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#aaaaaa]">
                      <span className="font-mono text-white font-semibold">{totalStock}</span> in stock
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleTogglePublish(p.id, p.isPublished)}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                          p.isPublished
                            ? "bg-emerald-950/80 text-emerald-400 border border-emerald-700/80 hover:bg-emerald-900/60"
                            : "bg-zinc-900 text-zinc-400 border border-zinc-700 hover:bg-zinc-800"
                        }`}
                        title={p.isPublished ? "Click to switch OFF (hide from website)" : "Click to switch ON (show on website)"}
                      >
                        <span
                          className={`size-2 rounded-full transition-colors ${
                            p.isPublished
                              ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                              : "bg-zinc-600"
                          }`}
                        />
                        <span>{p.isPublished ? "ON (Live)" : "OFF (Hidden)"}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right sticky right-0 bg-[#181818] group-hover:bg-[#1f1f1f] z-10 shadow-[-8px_0_12px_-8px_rgba(0,0,0,0.9)]">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => openEditor(p)}
                          className="p-1.5 text-[#888888] hover:text-white transition"
                          title="Edit product"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p.id, p.nameEn)}
                          className="p-1.5 text-[#888888] hover:text-rose-400 transition"
                          title="Delete product"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#181818] border border-[#2e2e2e] max-w-xl w-full p-6 space-y-4 rounded shadow-2xl max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-[#2a2a2a]">
              <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                Add New Garment to Catalog
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-[#888888] hover:text-white">
                <X size={16} />
              </button>
            </div>

            {error && (
              <div className="p-3 bg-rose-950/80 border border-rose-800 text-rose-300 rounded">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateProduct} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                    Name (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nameEn}
                    onChange={(e) => {
                      const v = e.target.value;
                      setForm({
                        ...form,
                        nameEn: v,
                        slug: v.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                      });
                    }}
                    placeholder="e.g. Blossom Signature Hoodie"
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                    Name (French)
                  </label>
                  <input
                    type="text"
                    value={form.nameFr}
                    onChange={(e) => setForm({ ...form, nameFr: e.target.value })}
                    placeholder="e.g. Sweat à Capuche Sakura"
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                  URL Slug *
                </label>
                <input
                  type="text"
                  required
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                    Base Price (Millimes) * (89000 = 89.000 TND)
                  </label>
                  <input
                    type="number"
                    required
                    value={form.basePriceMillimes}
                    onChange={(e) => setForm({ ...form, basePriceMillimes: Number(e.target.value) })}
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                    Strikethrough Price (Millimes)
                  </label>
                  <input
                    type="number"
                    value={form.compareAtMillimes}
                    onChange={(e) => setForm({ ...form, compareAtMillimes: Number(e.target.value) })}
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                    Primary Color Name
                  </label>
                  <input
                    type="text"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                    Initial Stock Per Size (XS–XXL)
                  </label>
                  <input
                    type="number"
                    value={form.initialStock}
                    onChange={(e) => setForm({ ...form, initialStock: Number(e.target.value) })}
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                  />
                </div>
              </div>

              {/* 3 shop model photos */}
              <div className="space-y-2">
                <span className="text-[11px] uppercase tracking-wider text-[#888888] block">
                  Shop Model Images (3 photos — shop grid &amp; product gallery)
                </span>
                {[0, 1, 2].map((idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={form.shopImages[idx]}
                    onChange={(e) => updateFormShopImage(idx, e.target.value)}
                    placeholder={`Shop model photo ${idx + 1} URL`}
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white font-mono"
                  />
                ))}
              </div>

              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                  Collection Name
                </label>
                <input
                  type="text"
                  value={form.collectionName}
                  onChange={(e) => setForm({ ...form, collectionName: e.target.value })}
                  placeholder="e.g. Sakura"
                  className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                />
              </div>

              {/* Drop membership */}
              <label className="flex items-center gap-2 text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isDrop}
                  onChange={(e) => setForm({ ...form, isDrop: e.target.checked })}
                />
                <span>Part of a drop (hangs on the garment rail)</span>
              </label>

              {form.isDrop && (
                <div className="space-y-3 rounded border border-[#2e2e2e] bg-[#1c1c1c] p-3">
                  <div>
                    <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                      Drop ID *
                    </label>
                    <input
                      type="text"
                      value={form.dropId}
                      onChange={(e) => setForm({ ...form, dropId: e.target.value })}
                      placeholder="e.g. drop-05"
                      className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white font-mono"
                    />
                  </div>
                  <div className="space-y-2">
                    <span className="text-[11px] uppercase tracking-wider text-[#888888] block">
                      Rail Cutouts (2 images — required for drops)
                    </span>
                    <input
                      type="text"
                      value={form.railImage}
                      onChange={(e) => setForm({ ...form, railImage: e.target.value })}
                      placeholder="Rail image URL (front cutout)"
                      className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white font-mono"
                    />
                    <input
                      type="text"
                      value={form.railBackImage}
                      onChange={(e) => setForm({ ...form, railBackImage: e.target.value })}
                      placeholder="Rail image URL (back cutout)"
                      className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-[#2a2a2a] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-[#333333] text-[#aaaaaa] hover:text-white rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-white text-black font-semibold uppercase text-[11px] rounded hover:bg-[#e0e0e0] disabled:opacity-50"
                >
                  {loading ? "Publishing..." : "Create & Publish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#181818] border border-[#2e2e2e] max-w-lg w-full p-6 space-y-4 rounded shadow-2xl text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-2 border-b border-[#2a2a2a]">
              <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                Edit Product: {editingProduct.nameEn}
              </h3>
              <button onClick={() => setEditingProduct(null)} className="text-[#888888] hover:text-white">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleUpdateProduct} className="space-y-4">
              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                  Product Name (EN)
                </label>
                <input
                  type="text"
                  value={editingProduct.nameEn}
                  onChange={(e) => setEditingProduct({ ...editingProduct, nameEn: e.target.value })}
                  className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                    Price (Millimes)
                  </label>
                  <input
                    type="number"
                    value={editingProduct.basePriceMillimes}
                    onChange={(e) => setEditingProduct({ ...editingProduct, basePriceMillimes: Number(e.target.value) })}
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                    Compare At (Millimes)
                  </label>
                  <input
                    type="number"
                    value={editingProduct.compareAtMillimes || ""}
                    onChange={(e) => setEditingProduct({ ...editingProduct, compareAtMillimes: Number(e.target.value) })}
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                  />
                </div>
              </div>

              {/* 3 shop model photos */}
              <div className="space-y-2">
                <span className="text-[11px] uppercase tracking-wider text-[#888888] block">
                  Shop Model Images (3 photos — shop grid &amp; product gallery)
                </span>
                {[0, 1, 2].map((idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={editShopImages[idx] || ""}
                    onChange={(e) => updateEditShopImage(idx, e.target.value)}
                    placeholder={`Shop model photo ${idx + 1} URL`}
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white font-mono"
                  />
                ))}
              </div>

              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                  Collection Name
                </label>
                <input
                  type="text"
                  value={editingProduct.collectionName || ""}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, collectionName: e.target.value })
                  }
                  placeholder="e.g. Sakura"
                  className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!editingProduct.isDrop}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, isDrop: e.target.checked })
                  }
                />
                <span>Part of a drop (hangs on the garment rail)</span>
              </label>

              {editingProduct.isDrop && (
                <div className="space-y-3 rounded border border-[#2e2e2e] bg-[#1c1c1c] p-3">
                  <div>
                    <label className="text-[11px] uppercase tracking-wider text-[#888888] block mb-1">
                      Drop ID *
                    </label>
                    <input
                      type="text"
                      value={editingProduct.dropId || ""}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, dropId: e.target.value })
                      }
                      placeholder="e.g. drop-05"
                      className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white font-mono"
                    />
                  </div>
                  <div className="space-y-2">
                    <span className="text-[11px] uppercase tracking-wider text-[#888888] block">
                      Rail Cutouts (2 images — required for drops)
                    </span>
                    <input
                      type="text"
                      value={editingProduct.railImage || ""}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, railImage: e.target.value })
                      }
                      placeholder="Rail image URL (front cutout)"
                      className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white font-mono"
                    />
                    <input
                      type="text"
                      value={editingProduct.railBackImage || ""}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, railBackImage: e.target.value })
                      }
                      placeholder="Rail image URL (back cutout)"
                      className="w-full bg-[#202020] border border-[#2e2e2e] rounded p-2 text-white font-mono"
                    />
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProduct.isPublished}
                  onChange={(e) => setEditingProduct({ ...editingProduct, isPublished: e.target.checked })}
                />
                <span>Published in Storefront Catalog</span>
              </label>

              <div className="pt-3 border-t border-[#2a2a2a] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 border border-[#333333] text-[#aaaaaa] hover:text-white rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-white text-black font-semibold uppercase text-[11px] rounded hover:bg-[#e0e0e0] disabled:opacity-50"
                >
                  {loading ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
