'use client';

import React from 'react';
import Link from 'next/link';
import { X, Trash2, Plus, Minus, ShoppingBag, ArrowRight } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { formatARS } from '@/lib/format';

export function CartDrawer() {
  const {
    items,
    isOpen,
    closeCart,
    updateQuantity,
    removeItem,
    subtotal,
    totalWeightGr,
  } = useCart();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
      <div className="relative flex h-full w-full max-w-md flex-col border-l border-gold-500/20 bg-obsidian-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-gold-400" />
            <h2 className="font-serif text-lg font-semibold text-white">Tu Selección</h2>
          </div>
          <button
            onClick={closeCart}
            className="rounded-full p-2 text-zinc-400 transition hover:bg-white/5 hover:text-white"
            aria-label="Cerrar carrito"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag className="mb-3 h-12 w-12 text-zinc-700" />
              <p className="text-sm text-zinc-400">Tu carrito está vacío.</p>
              <button
                onClick={closeCart}
                className="mt-4 rounded-full border border-gold-500/40 px-5 py-2 text-xs font-medium text-gold-300 transition hover:bg-gold-500/10"
              >
                Explorar fragancias
              </button>
            </div>
          ) : (
            <ul className="space-y-4">
              {items.map((item) => (
                <li
                  key={item.variant_id}
                  className="flex gap-3 rounded-xl border border-white/10 bg-obsidian-800/70 p-3"
                >
                  <img
                    src={item.image_url || '/images/perfume-placeholder.svg'}
                    alt={item.name}
                    className="h-20 w-16 shrink-0 rounded-lg object-cover"
                    onError={(event) => {
                      event.currentTarget.onerror = null;
                      event.currentTarget.src = '/images/perfume-placeholder.svg';
                    }}
                  />
                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-gold-400">
                            {item.brand}
                          </p>
                          <h3 className="text-sm font-medium text-white">{item.name}</h3>
                        </div>
                        <button
                          onClick={() => removeItem(item.variant_id)}
                          className="text-zinc-500 transition hover:text-red-400"
                          aria-label="Eliminar"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <span className="mt-1 inline-block rounded-full bg-gold-500/10 px-2 py-0.5 text-[11px] font-medium text-gold-300">
                        {item.variant_label}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-obsidian-950 px-1.5 py-1">
                        <button
                          onClick={() => updateQuantity(item.variant_id, item.quantity - 1)}
                          className="p-0.5 text-zinc-400 hover:text-white"
                          aria-label="Restar"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[20px] text-center text-xs font-medium text-white">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(item.variant_id, item.quantity + 1)}
                          className="p-0.5 text-zinc-400 hover:text-white"
                          aria-label="Sumar"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-sm font-semibold text-gold-300">
                        {formatARS(item.unit_price * item.quantity)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="border-t border-white/10 bg-obsidian-950/90 p-5">
            <div className="mb-1 flex items-center justify-between text-xs text-zinc-400">
              <span>Peso estimado con embalaje</span>
              <span>{totalWeightGr}g</span>
            </div>
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm text-zinc-300">Subtotal</span>
              <span className="text-xl font-bold text-gold-400">{formatARS(subtotal)}</span>
            </div>
            <Link
              href="/checkout"
              onClick={closeCart}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gold-500 to-gold-400 py-3.5 text-sm font-semibold text-obsidian-950 shadow-lg shadow-gold-500/20 transition active:scale-[0.99]"
            >
              Finalizar Compra
              <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="mt-2.5 text-center text-[11px] text-zinc-500">
              Elegís tu zona de envío en GBA en el siguiente paso • 0% recargo por transferencia
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

