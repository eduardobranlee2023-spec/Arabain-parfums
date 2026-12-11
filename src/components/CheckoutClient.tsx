'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Copy,
  Truck,
  Home as HomeIcon,
  MapPin,
  Upload,
  CheckCircle2,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { formatARS } from '@/lib/format';
import type { ShippingQuoteOption, ShippingType, StoreSettings } from '@/types';

export function CheckoutClient({ settings }: { settings: StoreSettings }) {
  const { items, subtotal, clearCart } = useCart();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [toast, setToast] = useState<string | null>(null);

  // Paso 1: Datos del comprador y envío
  const [form, setForm] = useState({
    customer_name: '',
    customer_dni: '',
    customer_phone: '',
    customer_email: '',
    address_street: '',
    address_number: '',
    address_floor_apt: '',
    city: '',
    province: 'Buenos Aires',
    postal_code: '',
  });

  const [quotes, setQuotes] = useState<ShippingQuoteOption[]>([]);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [selectedShipping, setSelectedShipping] = useState<ShippingType | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const zones = settings.shipping_zones || [];
  const selectedZone = zones.find((zone) => zone.id === selectedZoneId);

  // Paso 2: Comprobante y envío de orden
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Paso 3: Orden creada
  const [createdOrder, setCreatedOrder] = useState<{
    order_number: number;
    total_amount: number;
    shipping_type: ShippingType;
  } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const chooseZone = (zoneId: string) => {
    if (zoneId === selectedZoneId) return;
    setSelectedZoneId(zoneId);
    setQuotes([]);
    setSelectedShipping(null);
    setLoadingQuote(Boolean(zoneId));
    setQuoteError(null);
  };

  // Consultar la tarifa fija configurada para la zona seleccionada.
  useEffect(() => {
    if (!selectedZoneId || items.length === 0) {
      setQuotes([]);
      setSelectedShipping(null);
      setQuoteError(null);
      return;
    }

    let cancelled = false;
    const fetchQuote = async () => {
      setLoadingQuote(true);
      setQuoteError(null);
      try {
        const res = await fetch('/api/shipping/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ zoneId: selectedZoneId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al cotizar');
        if (!cancelled) {
          setQuotes(data.quotes || []);
          const defaultOption = data.quotes?.find(
            (quote: ShippingQuoteOption) => quote.type === 'pilot'
          ) || data.quotes?.find(
            (quote: ShippingQuoteOption) => quote.type === 'pickup'
          );
          setSelectedShipping(defaultOption?.type || null);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setQuotes([]);
          setSelectedShipping(null);
          setQuoteError(err instanceof Error ? err.message : 'No se pudo cotizar');
        }
      } finally {
        if (!cancelled) setLoadingQuote(false);
      }
    };

    fetchQuote();
    return () => {
      cancelled = true;
    };
  }, [selectedZoneId, items.length]);

  const selectedQuoteObj = quotes.find((q) => q.type === selectedShipping);
  const shippingCost = selectedQuoteObj ? selectedQuoteObj.price : 0;
  const totalAmount = subtotal + shippingCost;

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      showToast('No se pudo copiar');
    }
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedZone || !selectedShipping) {
      setQuoteError('Elegí una zona y una modalidad de entrega.');
      return;
    }
    if (!acceptedTerms) {
      setQuoteError('Tenés que aceptar los términos y condiciones para continuar.');
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmPayment = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      let receiptUrl: string | null = null;

      if (receiptFile) {
        const fd = new FormData();
        fd.append('file', receiptFile);
        const upRes = await fetch('/api/upload', { method: 'POST', body: fd });
        const upData = await upRes.json();
        if (!upRes.ok) throw new Error(upData.error || 'Error subiendo comprobante');
        receiptUrl = upData.url;
      }

      const orderRes = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          city: selectedZone?.name || form.city,
          province: selectedZone?.name === 'CABA' ? 'Ciudad Autónoma de Buenos Aires' : 'Buenos Aires',
          shipping_zone_id: selectedZoneId,
          shipping_type: selectedShipping,
          shipping_cost: shippingCost,
          subtotal,
          total_amount: totalAmount,
          items,
          receipt_url: receiptUrl,
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) throw new Error(orderData.error || 'Error al registrar pedido');

      setCreatedOrder({
        order_number: orderData.order.order_number,
        total_amount: orderData.order.total_amount,
        shipping_type: orderData.order.shipping_type,
      });
      clearCart();
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Error inesperado');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0 && step !== 3) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-obsidian-950 px-4 text-center">
        <p className="text-zinc-400">Tu carrito está vacío.</p>
        <Link
          href="/"
          className="mt-4 rounded-full bg-gold-500 px-6 py-2.5 text-xs font-semibold text-obsidian-950"
        >
          Volver a la tienda
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-obsidian-950 pb-16">
      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-gold-400/40 bg-obsidian-800 px-4 py-2 text-xs font-medium text-gold-300 shadow-xl">
          <Check className="h-4 w-4" />
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="border-b border-white/10 bg-obsidian-950/90 px-4 py-4">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver
          </Link>
          <span className="font-serif text-base font-bold gold-gradient-text">
            {settings.store_name}
          </span>
          <span className="text-xs text-zinc-500">
          {step === 1 ? 'Paso 1/2' : step === 2 ? 'Paso 2/2' : 'Confirmado'}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-6">
        {/* PASO 1: DATOS Y ENVÍO */}
        {step === 1 && (
          <form onSubmit={handleStep1Submit} className="space-y-6">
            <div>
              <h1 className="font-serif text-2xl font-bold text-white">
                Datos de envío
              </h1>
              <p className="mt-1 text-xs text-zinc-400">
                Elegí tu localidad para ver la tarifa fija del piloto antes de pagar.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-zinc-400">
                  Nombre completo *
                </label>
                <input
                  required
                  type="text"
                  value={form.customer_name}
                  onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                  placeholder="Ej: Juan Pérez"
                  className="w-full rounded-xl border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">DNI *</label>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={form.customer_dni}
                  onChange={(e) => setForm({ ...form, customer_dni: e.target.value })}
                  placeholder="Sin puntos"
                  className="w-full rounded-xl border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">
                  Teléfono (WhatsApp) *
                </label>
                <input
                  required
                  type="tel"
                  value={form.customer_phone}
                  onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                  placeholder="11 1234 5678"
                  className="w-full rounded-xl border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-zinc-400">Email *</label>
                <input
                  required
                  type="email"
                  value={form.customer_email}
                  onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
                  placeholder="tu@email.com"
                  className="w-full rounded-xl border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Calle *</label>
                <input
                  required
                  type="text"
                  value={form.address_street}
                  onChange={(e) => setForm({ ...form, address_street: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Altura *</label>
                  <input
                    required
                    type="text"
                    value={form.address_number}
                    onChange={(e) => setForm({ ...form, address_number: e.target.value })}
                    className="w-full rounded-xl border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Piso/Depto</label>
                  <input
                    type="text"
                    value={form.address_floor_apt}
                    onChange={(e) =>
                      setForm({ ...form, address_floor_apt: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-gold-300">
                  Localidad / zona de entrega *
                </label>
                <select
                  required
                  value={selectedZoneId}
                  onChange={(e) => chooseZone(e.target.value)}
                  className="w-full rounded-xl border border-gold-500/40 bg-obsidian-900 px-3.5 py-3 text-sm text-white outline-none focus:border-gold-400"
                >
                  <option value="">Seleccioná tu localidad</option>
                  {zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>{zone.name}</option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Por ahora cubrimos GBA y CABA. Si no encontrás tu localidad, escribinos antes de comprar.
                </p>
              </div>
            </div>

            <section className="space-y-3 rounded-2xl border border-white/10 bg-obsidian-900/70 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                <MapPin className="h-4 w-4 text-gold-400" />
                <span>Mapa de zonas de entrega</span>
              </div>

              <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#101817]">
                <svg viewBox="0 0 640 290" role="img" aria-label="Mapa esquemático de cobertura en GBA y CABA" className="h-auto w-full">
                  <defs>
                    <linearGradient id="map-bg" x1="0" x2="1" y1="0" y2="1">
                      <stop offset="0" stopColor="#172321" />
                      <stop offset="1" stopColor="#0b1112" />
                    </linearGradient>
                  </defs>
                  <rect width="640" height="290" fill="url(#map-bg)" />
                  <path d="M0 54H640M0 112H640M0 174H640M0 236H640M82 0V290M180 0V290M282 0V290M386 0V290M492 0V290M580 0V290" stroke="#90a5a0" strokeOpacity=".12" strokeWidth="2" />
                  <path d="M-20 240C110 205 145 242 240 170S380 136 660 40M-30 98C105 130 155 45 270 92S460 210 670 170" fill="none" stroke="#d4af37" strokeOpacity=".36" strokeWidth="3" />
                  <text x="24" y="30" fill="#d4af37" fontSize="12" letterSpacing="2">COBERTURA GBA + CABA</text>
                  {[
                    { name: 'CABA', x: 470, y: 58 },
                    { name: 'Avellaneda', x: 420, y: 112 },
                    { name: 'Quilmes', x: 495, y: 160 },
                    { name: 'Berazategui', x: 555, y: 210 },
                    { name: 'Lomas de Zamora', x: 328, y: 154 },
                    { name: 'Monte Grande', x: 250, y: 220 },
                  ].map((place) => {
                    const zone = zones.find((item) => item.name === place.name);
                    const amount = typeof zone?.price === 'number' ? formatARS(zone.price) : 'A configurar';
                    return (
                      <g key={place.name}>
                        <circle cx={place.x} cy={place.y} r="5" fill="#f3cf71" />
                        <circle cx={place.x} cy={place.y} r="10" fill="none" stroke="#f3cf71" strokeOpacity=".35" />
                        <text x={place.x + 12} y={place.y - 2} fill="#f4f1e7" fontSize="11">{place.name}</text>
                        <text x={place.x + 12} y={place.y + 13} fill="#d4af37" fontSize="10">{amount}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <p className="text-[10px] text-zinc-500">Mapa orientativo. Seleccioná una localidad para consultar la tarifa exacta.</p>

              <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                {zones.map((zone) => (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => chooseZone(zone.id)}
                    className={`rounded-lg border px-3 py-2 text-left transition ${
                      selectedZoneId === zone.id
                        ? 'border-gold-400 bg-gold-500/15'
                        : 'border-white/10 bg-obsidian-950 hover:border-gold-500/40'
                    }`}
                  >
                    <span className="block truncate text-[11px] text-zinc-200">{zone.name}</span>
                    <span className="mt-0.5 block text-xs font-semibold text-gold-300">
                      {typeof zone.price === 'number' ? formatARS(zone.price) : 'A configurar'}
                    </span>
                  </button>
                ))}
              </div>
              {selectedZone && typeof selectedZone.price !== 'number' && (
                <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] text-amber-200">
                  La tarifa de {selectedZone.name} todavía no está cargada. Podés elegir retiro en el local o consultar por WhatsApp.
                </p>
              )}
            </section>

            {loadingQuote && (
              <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-obsidian-900" />
            )}
            {quoteError && <p className="text-xs text-red-400">{quoteError}</p>}

            {!loadingQuote && quotes.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {quotes.map((quote) => (
                  <button
                    key={quote.type}
                    type="button"
                    onClick={() => setSelectedShipping(quote.type)}
                    className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${
                      selectedShipping === quote.type
                        ? 'border-gold-400 bg-gold-500/15'
                        : 'border-white/10 bg-obsidian-900 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {quote.type === 'pilot' ? (
                        <Truck className="h-5 w-5 text-gold-400" />
                      ) : (
                        <HomeIcon className="h-5 w-5 text-gold-400" />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {quote.type === 'pilot' ? `Envío por piloto · ${selectedZone?.name}` : 'Retiro en el local · Monte Grande'}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          {quote.type === 'pilot' ? 'Tarifa fija por localidad' : 'Sin cargo'}
                        </p>
                      </div>
                    </div>
                    <span className="text-base font-bold text-gold-300">{formatARS(quote.price)}</span>
                  </button>
                ))}
              </div>
            )}

            <label className="flex items-start gap-2 text-[11px] leading-relaxed text-zinc-400">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(event) => setAcceptedTerms(event.target.checked)}
                className="mt-0.5 accent-[#d4af37]"
              />
              <span>
                Acepto los <Link href="/terminos" target="_blank" className="text-gold-300 underline">Términos y Condiciones</Link> y las políticas de la tienda.
              </span>
            </label>

            <button
              type="submit"
              disabled={!selectedShipping || loadingQuote || !acceptedTerms}
              className="w-full rounded-xl bg-gradient-to-r from-gold-500 to-gold-400 py-3.5 text-sm font-semibold text-obsidian-950 shadow-lg shadow-gold-500/20 transition disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continuar al pago
            </button>
          </form>
        )}

        {/* PASO 2: PAGO POR TRANSFERENCIA (0% COMISIÓN) */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <button
                onClick={() => setStep(1)}
                className="mb-2 text-xs text-gold-400 hover:underline"
              >
                ← Editar datos de envío
              </button>
              <h1 className="font-serif text-2xl font-bold text-white">
                Transferencia Bancaria
              </h1>
              <p className="mt-1 text-xs text-zinc-400">
                Sin comisiones ni recargos. Transferí el monto exacto y tocá &quot;Ya pagué&quot;.
              </p>
            </div>

            {/* Resumen */}
            <div className="rounded-2xl border border-white/10 bg-obsidian-900 p-4 text-sm">
              <div className="flex justify-between text-zinc-400">
                <span>Subtotal productos</span>
                <span>{formatARS(subtotal)}</span>
              </div>
              <div className="mt-1.5 flex justify-between text-zinc-400">
                <span>
                  {selectedShipping === 'pilot' ? `Envío por piloto (${selectedZone?.name})` : 'Retiro en el local'}
                </span>
                <span>{formatARS(shippingCost)}</span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
                <span className="font-medium text-white">Total exacto a transferir</span>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-bold text-gold-300">
                    {formatARS(totalAmount)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(String(totalAmount), '¡Monto exacto copiado!')
                    }
                    className="flex items-center gap-1 rounded-lg border border-gold-500/40 bg-gold-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-gold-300 active:scale-95"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copiar Monto Exacto
                  </button>
                </div>
              </div>
            </div>

            {/* Card Alias destacada */}
            <div className="rounded-2xl border border-gold-500/40 bg-gradient-to-b from-obsidian-900 to-obsidian-950 p-5 text-center shadow-xl">
              <p className="text-[11px] uppercase tracking-widest text-gold-400">
                Alias para transferir
              </p>
              <p className="mt-2 select-all font-mono text-xl font-bold tracking-wide text-white">
                {settings.alias_mp}
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Titular: {settings.account_holder} • CBU/CVU: {settings.cbu_cvu}
              </p>

              <button
                type="button"
                onClick={() => copyText(settings.alias_mp, '¡Alias copiado!')}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gold-500 py-3.5 text-sm font-bold text-obsidian-950 shadow-md shadow-gold-500/20 transition active:scale-[0.98]"
              >
                <Copy className="h-4 w-4" />
                Copiar Alias
              </button>

              {/* Accesos rápidos a billeteras */}
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <a
                  href="intent://home#Intent;scheme=mercadopago;package=com.mercadopago.wallet;end"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-obsidian-800 py-2.5 text-xs font-medium text-zinc-200 hover:border-gold-500/40"
                >
                  Abrir Mercado Pago
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href="intent://#Intent;scheme=modo;package=com.playdigital.modo;end"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-obsidian-800 py-2.5 text-xs font-medium text-zinc-200 hover:border-gold-500/40"
                >
                  Abrir MODO
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Subir comprobante (opcional) */}
            <div className="rounded-2xl border border-white/10 bg-obsidian-900 p-4">
              <label className="block text-xs font-medium text-zinc-300">
                Subir comprobante (opcional)
              </label>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Podés adjuntar captura o PDF para acelerar la verificación.
              </p>
              <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-obsidian-950 px-4 py-3 text-xs text-zinc-300 hover:border-gold-500/50">
                <Upload className="h-4 w-4 text-gold-400" />
                <span>{receiptFile ? receiptFile.name : 'Elegir imagen o PDF'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            {submitError && (
              <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                {submitError}
              </p>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmPayment}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gold-500 to-gold-400 py-4 text-base font-bold text-obsidian-950 shadow-xl shadow-gold-500/20 transition active:scale-[0.99] disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Registrando pedido...
                </>
              ) : (
                'Ya pagué'
              )}
            </button>
          </div>
        )}

        {/* PASO 3: ÉXITO */}
        {step === 3 && createdOrder && (
          <div className="rounded-2xl border border-gold-500/30 bg-obsidian-900 p-6 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-gold-400" />
            <h1 className="mt-4 font-serif text-2xl font-bold text-white">
              ¡Pedido #{createdOrder.order_number} recibido!
            </h1>
            <p className="mt-2 text-sm text-zinc-300">
              Total informado:{' '}
              <strong className="text-gold-300">
                {formatARS(Number(createdOrder.total_amount))}
              </strong>
            </p>
            <p className="mt-2 text-xs text-zinc-400">
              Envío seleccionado:{' '}
              {createdOrder.shipping_type === 'pickup'
                ? 'Retiro en el local de Monte Grande'
                : `Envío por piloto a ${selectedZone?.name || 'tu localidad'}`}
              . En breve verificaremos tu transferencia y recibirás la confirmación.
            </p>

            <Link
              href="/"
              className="mt-6 inline-block rounded-xl bg-gold-500 px-6 py-3 text-xs font-semibold text-obsidian-950"
            >
              Volver a la tienda
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

