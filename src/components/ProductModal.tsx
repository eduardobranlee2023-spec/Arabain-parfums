'use client';

import React, { useState } from 'react';
import { X, Sparkles, ShoppingBag, ShieldCheck, Droplets } from 'lucide-react';
import type { Product } from '@/types';
import { useCart } from '@/context/CartContext';
import { formatARS } from '@/lib/format';

export function ProductModal({
  product,
  onClose,
}: {
  product: Product;
  onClose: () => void;
}) {
  const activeVariants = (product.product_variants || []).filter((v) => v.active);
  const bottleVariants = activeVariants.filter(
    (v) =>
      !v.label.toLowerCase().includes('5ml') &&
      !v.label.toLowerCase().includes('10ml')
  );
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    bottleVariants[0]?.id || activeVariants[0]?.id || ''
  );
  const { addItem } = useCart();

  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) || activeVariants[0];

  const images = (product.image_url || '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const currentImg =
    images[activeImgIdx] ||
    '/images/perfume-placeholder.svg';

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null || images.length <= 1) return;
    const diff = touchStartX - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) {
        setActiveImgIdx((prev) => (prev + 1) % images.length);
      } else {
        setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length);
      }
    }
    setTouchStartX(null);
  };

  const handleAddVariant = (
    variantId: string,
    label: string,
    price: number,
    weightGr: number
  ) => {
    addItem({
      product_id: product.id,
      variant_id: variantId,
      name: product.name,
      brand: product.brand,
      variant_label: label,
      image_url: product.image_url,
      unit_price: price,
      weight_gr: weightGr,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-md sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-reveal relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-gold-500/30 bg-[#0b0b0f] shadow-[0_0_60px_rgba(212,175,55,0.18)] sm:flex-row sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Botón cerrar */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 z-20 rounded-full border border-white/15 bg-black/60 p-2 text-zinc-300 backdrop-blur-md transition hover:border-gold-400 hover:text-white"
          aria-label="Cerrar"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Imagen con swipe táctil */}
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative h-72 w-full shrink-0 select-none overflow-hidden bg-obsidian-950 sm:h-auto sm:w-1/2"
        >
          <img
            src={currentImg}
            alt={product.name}
            className="h-full w-full object-contain p-3"
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = '/images/perfume-placeholder.svg';
            }}
          />
          {images.length > 1 && (
            <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/60 px-2.5 py-1.5 backdrop-blur-md">
              {images.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImgIdx(i)}
                  className={`h-2 w-2 rounded-full transition ${
                    i === activeImgIdx ? 'bg-gold-400 scale-125' : 'bg-white/40'
                  }`}
                  aria-label={`Imagen ${i + 1}`}
                />
              ))}
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b0b0f] via-transparent to-transparent sm:bg-gradient-to-r sm:from-transparent sm:to-[#0b0b0f]/40" />
          <span className="pointer-events-none absolute left-4 top-4 rounded-full border border-gold-500/40 bg-black/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-gold-300 backdrop-blur-md">
            {product.category}
          </span>
        </div>

        {/* Detalles */}
        <div className="flex flex-1 flex-col justify-between overflow-y-auto p-5 sm:p-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-400">
              {product.brand}
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-white sm:text-3xl">
              {product.name}
            </h2>

            {product.description && (
              <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                {product.description}
              </p>
            )}

            {product.notes && (
              <div className="mt-4 rounded-2xl border border-gold-500/20 bg-gold-500/5 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-gold-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  {product.category === 'Gorras' ? 'Detalles' : 'Notas Olfativas'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                  {product.notes}
                </p>
              </div>
            )}

            {/* Variantes frasco / mini */}
            {bottleVariants.length > 0 && (
              <div className="mt-5">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  {product.category === 'Gorras' ? 'Presentación' : 'Presentación Sellada'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {bottleVariants.map((v) => {
                    const active = v.id === selectedVariant?.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                          active
                            ? 'border border-gold-400 bg-gold-500/20 text-gold-200'
                            : 'border border-white/10 bg-obsidian-900 text-zinc-300 hover:border-white/30'
                        }`}
                      >
                        {v.label} · {formatARS(Number(v.price))}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Decants rápidos */}
            {product.category !== 'Gorras' && <div className="mt-5">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                <Droplets className="h-3.5 w-3.5 text-gold-400" />
                Probalo en Decant
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const v5 = activeVariants.find((v) =>
                      v.label.toLowerCase().includes('5ml')
                    );
                    handleAddVariant(
                      v5 ? v5.id : `${product.id}-decant-5ml`,
                      'Decant 5ml',
                      v5 ? Number(v5.price) : 5000,
                      v5 ? Number(v5.weight_gr) : 40
                    );
                  }}
                  className="rounded-xl border border-gold-500/40 bg-gold-500/10 py-2.5 text-xs font-semibold text-gold-300 transition hover:bg-gold-500/20 active:scale-95"
                >
                  Decant 5ml · $5.000
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const v10 = activeVariants.find((v) =>
                      v.label.toLowerCase().includes('10ml')
                    );
                    handleAddVariant(
                      v10 ? v10.id : `${product.id}-decant-10ml`,
                      'Decant 10ml',
                      v10 ? Number(v10.price) : 10000,
                      v10 ? Number(v10.weight_gr) : 60
                    );
                  }}
                  className="rounded-xl border border-gold-500/40 bg-gold-500/10 py-2.5 text-xs font-semibold text-gold-300 transition hover:bg-gold-500/20 active:scale-95"
                >
                  Decant 10ml · $10.000
                </button>
              </div>
            </div>}
          </div>

          {/* CTA Principal */}
          {selectedVariant && (
            <div className="mt-6 flex items-center justify-between gap-4 border-t border-white/10 pt-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                  {selectedVariant.label}
                </p>
                <p className="text-2xl font-bold text-gold-300">
                  {formatARS(Number(selectedVariant.price))}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleAddVariant(
                    selectedVariant.id,
                    selectedVariant.label,
                    Number(selectedVariant.price),
                    Number(selectedVariant.weight_gr)
                  )
                }
                className="btn-luxury flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gold-500 to-gold-400 py-3.5 text-sm font-bold text-obsidian-950 shadow-lg shadow-gold-500/20 transition active:scale-95"
              >
                <ShoppingBag className="h-4 w-4" />
                Agregar al carrito
              </button>
            </div>
          )}

          <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-gold-500/70" />
            {product.category === 'Gorras'
              ? 'Gorras'
              : product.authenticity === 'replica'
                ? 'Réplica'
                : 'Perfume original'}{' '}
            • Envíos por piloto en GBA
          </p>
        </div>
      </div>
    </div>
  );
}

