'use client';

import React, { useState } from 'react';
import { ShoppingBag, Sparkles, Eye } from 'lucide-react';
import type { Product } from '@/types';
import { useCart } from '@/context/CartContext';
import { formatARS } from '@/lib/format';
import { ProductModal } from './ProductModal';

export function ProductCard({ product }: { product: Product }) {
  const activeVariants = (product.product_variants || []).filter((v) => v.active);
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    activeVariants[0]?.id || ''
  );
  const [modalOpen, setModalOpen] = useState(false);
  const { addItem } = useCart();

  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) || activeVariants[0];

  const primaryImage =
    product.image_url?.split('|')[0]?.trim() ||
    '/images/perfume-placeholder.svg';

  const handleAdd = () => {
    if (!selectedVariant) return;
    addItem({
      product_id: product.id,
      variant_id: selectedVariant.id,
      name: product.name,
      brand: product.brand,
      variant_label: selectedVariant.label,
      image_url: primaryImage,
      unit_price: Number(selectedVariant.price),
      weight_gr: Number(selectedVariant.weight_gr),
    });
  };

  return (
    <>
    <article className="animate-fade-up group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-obsidian-900/90 to-obsidian-950 transition duration-300 hover:-translate-y-1 hover:border-gold-500/50 hover:shadow-[0_12px_40px_rgba(212,175,55,0.12)]">
      {/* Imagen clickeable para abrir detalle */}
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="relative aspect-[4/5] w-full overflow-hidden bg-obsidian-800 text-left"
      >
        <img
          src={primaryImage}
          alt={`${product.brand} ${product.name}`}
          className="h-full w-full object-contain p-2 transition duration-700 group-hover:scale-105"
          loading="lazy"
          onError={(event) => {
            event.currentTarget.onerror = null;
            event.currentTarget.src = '/images/perfume-placeholder.svg';
          }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian-950/90 via-transparent to-transparent" />
        <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-gold-500/30 bg-obsidian-950/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-gold-300 backdrop-blur-md">
          {product.category}
        </span>
        {product.category !== 'Gorras' && (
          <span
            className={`pointer-events-none absolute right-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider backdrop-blur-md ${
              product.authenticity === 'replica'
                ? 'border border-zinc-400/30 bg-zinc-900/85 text-zinc-200'
                : 'border border-gold-400/40 bg-gold-500/20 text-gold-200'
            }`}
          >
            {product.authenticity === 'replica' ? 'Réplica' : 'Original'}
          </span>
        )}
        <span className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[10px] font-medium text-zinc-200 opacity-0 backdrop-blur-md transition duration-300 group-hover:opacity-100">
          <Eye className="h-3 w-3 text-gold-400" />
          Ver detalle
        </span>
      </button>

      {/* Contenido */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-gold-400">
            {product.brand}
          </p>
          <h3 className="mt-0.5 font-serif text-lg font-semibold text-white">
            {product.name}
          </h3>
          {product.notes && (
            <p className="mt-1.5 line-clamp-2 flex items-start gap-1 text-xs text-zinc-400">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-gold-500/70" />
              <span>{product.notes}</span>
            </p>
          )}

          {/* Selector rápido de variantes (frascos / minis, sin duplicar decants 5ml/10ml) */}
          {activeVariants.some(
            (v) =>
              !v.label.toLowerCase().includes('5ml') &&
              !v.label.toLowerCase().includes('10ml')
          ) && (
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {activeVariants
                .filter(
                  (v) =>
                    !v.label.toLowerCase().includes('5ml') &&
                    !v.label.toLowerCase().includes('10ml')
                )
                .map((variant) => {
                  const isSelected = variant.id === selectedVariant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => setSelectedVariantId(variant.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                        isSelected
                          ? 'border border-gold-400 bg-gold-500/20 text-gold-300 shadow-sm shadow-gold-500/10'
                          : 'border border-white/10 bg-obsidian-800 text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      {variant.label} · {formatARS(Number(variant.price))}
                    </button>
                  );
                })}
            </div>
          )}
          {/* Botones rápidos de Decant 5ml ($5.000) y 10ml ($10.000) */}
          {product.category !== 'Gorras' && <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const v5 = activeVariants.find((v) =>
                  v.label.toLowerCase().includes('5ml')
                );
                addItem({
                  product_id: product.id,
                  variant_id: v5 ? v5.id : `${product.id}-decant-5ml`,
                  name: product.name,
                  brand: product.brand,
                  variant_label: 'Decant 5ml',
                  image_url: product.image_url,
                  unit_price: v5 ? Number(v5.price) : 5000,
                  weight_gr: v5 ? Number(v5.weight_gr) : 40,
                });
              }}
              className="rounded-lg border border-gold-500/40 bg-gold-500/10 px-2.5 py-2 text-xs font-semibold text-gold-300 transition hover:bg-gold-500/20 active:scale-95"
            >
              Decant 5ml · $5.000
            </button>
            <button
              type="button"
              onClick={() => {
                const v10 = activeVariants.find((v) =>
                  v.label.toLowerCase().includes('10ml')
                );
                addItem({
                  product_id: product.id,
                  variant_id: v10 ? v10.id : `${product.id}-decant-10ml`,
                  name: product.name,
                  brand: product.brand,
                  variant_label: 'Decant 10ml',
                  image_url: product.image_url,
                  unit_price: v10 ? Number(v10.price) : 10000,
                  weight_gr: v10 ? Number(v10.weight_gr) : 60,
                });
              }}
              className="rounded-lg border border-gold-500/40 bg-gold-500/10 px-2.5 py-2 text-xs font-semibold text-gold-300 transition hover:bg-gold-500/20 active:scale-95"
            >
              Decant 10ml · $10.000
            </button>
          </div>}
        </div>

        {/* Precio + CTA */}
        {selectedVariant && (
          <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3.5">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                {selectedVariant.label}
              </p>
              <p className="text-xl font-bold text-gold-300">
                {formatARS(Number(selectedVariant.price))}
              </p>
            </div>
            <button
              type="button"
              disabled={selectedVariant.stock <= 0}
              onClick={handleAdd}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-gold-500 to-gold-400 px-4 py-2.5 text-xs font-semibold text-obsidian-950 shadow-md shadow-gold-500/15 transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ShoppingBag className="h-4 w-4" />
              {selectedVariant.stock > 0 ? 'Agregar' : 'Sin stock'}
            </button>
          </div>
        )}
      </div>
    </article>
    {modalOpen && (
      <ProductModal product={product} onClose={() => setModalOpen(false)} />
    )}
    </>
  );
}

