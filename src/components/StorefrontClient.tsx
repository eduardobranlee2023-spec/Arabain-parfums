'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ShoppingBag, ShieldCheck, Truck, MapPin, Clock, MessageCircle, Instagram, UserPlus, Search, X, Droplets, Sparkles, Flame, Wind, ChevronDown } from 'lucide-react';
import type { Product } from '@/types';
import { useCart } from '@/context/CartContext';
import { ProductCard } from './ProductCard';
import { CartDrawer } from './CartDrawer';
import { ShaderMetal } from '@/components/ui/shader-metal';
import { supabaseClient } from '@/lib/supabase/client';

type FilterType = 'ALL' | 'Perfume' | 'Mini Perfume' | 'Decant' | 'Gorras';

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'ALL', label: 'Todos' },
  { key: 'Perfume', label: 'Perfumes 100ml' },
  { key: 'Mini Perfume', label: 'Mini Perfumes' },
  { key: 'Decant', label: 'Decants (5ml / 10ml)' },
  { key: 'Gorras', label: 'Gorras' },
];

export function StorefrontClient({
  products,
  storeName,
}: {
  products: Product[];
  storeName: string;
}) {
  const [activeFilter, setActiveFilter] = useState<FilterType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [registerOpen, setRegisterOpen] = useState(false);
  const [registeredName, setRegisteredName] = useState<string | null>(null);
  const [regForm, setRegForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [regLoading, setRegLoading] = useState(false);
  const [regMessage, setRegMessage] = useState<string | null>(null);
  const [regError, setRegError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const { totalItems, openCart } = useCart();

  useEffect(() => {
    supabaseClient.auth.getUser().then(({ data }) => {
      const fullName = data?.user?.user_metadata?.full_name;
      if (fullName) {
        setRegisteredName(String(fullName).trim().split(' ')[0]);
      }
    });
    try {
      const saved = localStorage.getItem('arabian_customer_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.name) {
          setRegForm((prev) => ({ ...prev, ...parsed }));
          setRegisteredName((prev) => prev || String(parsed.name).trim().split(' ')[0]);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const filteredProducts = useMemo(() => {
    let list = products;
    if (activeFilter === 'Decant') {
      list = list.filter(
        (p) =>
          p.category === 'Decant' ||
          p.product_variants?.some((v) => v.label.toLowerCase().includes('decant'))
      );
    } else if (activeFilter !== 'ALL') {
      list = list.filter((p) => p.category === activeFilter);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q)
      );
    }
    return list;
  }, [products, activeFilter, searchQuery]);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regForm.name.trim() || !regForm.email.trim() || !regForm.password) return;
    setRegLoading(true);
    setRegError(null);
    setRegMessage(null);

    const { error } = await supabaseClient.auth.signUp({
      email: regForm.email.trim(),
      password: regForm.password,
      options: {
        data: {
          full_name: regForm.name.trim(),
          phone: regForm.phone.trim(),
        },
      },
    });

    setRegLoading(false);
    if (error) {
      setRegError(error.message);
      return;
    }

    localStorage.setItem(
      'arabian_customer_profile',
      JSON.stringify({ name: regForm.name, email: regForm.email, phone: regForm.phone })
    );
    setRegisteredName(regForm.name.trim().split(' ')[0]);
    setRegMessage(
      '¡Registro exitoso! Te enviamos un código/enlace de confirmación a tu email. Revisá tu bandeja de entrada o spam.'
    );
  };

  return (
    <div className="min-h-screen bg-obsidian-950">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-obsidian-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/logo.jpg"
              alt={storeName}
              className="h-9 w-9 rounded-full border border-gold-500/40 object-cover"
            />
            <span className="font-serif text-lg font-bold tracking-wide gold-gradient-text">
              {storeName}
            </span>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-300 md:flex">
            <a href="#catalogo" className="transition hover:text-gold-300">Catálogo</a>
            <a href="#decants" className="transition hover:text-gold-300">Decants</a>
            <a href="#familias" className="transition hover:text-gold-300">Aromas</a>
            <a href="#faq" className="transition hover:text-gold-300">FAQ</a>
            <a href="#ubicacion" className="transition hover:text-gold-300">Ubicación</a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setRegisterOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-obsidian-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-gold-500/40 hover:text-gold-300"
            >
              <UserPlus className="h-3.5 w-3.5 text-gold-400" />
              <span>{registeredName ? `Hola, ${registeredName}` : 'Registrarse'}</span>
            </button>

            <button
              onClick={openCart}
              className="relative flex items-center gap-2 rounded-full border border-gold-500/30 bg-obsidian-900 px-4 py-2 text-xs font-medium text-gold-300 transition hover:bg-gold-500/10"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Carrito</span>
              {totalItems > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gold-500 px-1.5 text-[11px] font-bold text-obsidian-950">
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Hero con ShaderMetal Gold */}
      <section className="relative overflow-hidden border-b border-white/10 bg-[#050507] px-4 py-14 sm:py-24">
        <ShaderMetal
          metal="gold"
          color="#FFD38A"
          theme="dark"
          ribbons={3}
          speed={0.28}
          iridescence={0.25}
          interactive={true}
          className="opacity-65"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/40 via-black/30 to-[#050507]" />
        <div className="animate-fade-up relative z-10 mx-auto max-w-4xl text-center">
          <img
            src="/logo.jpg"
            alt={storeName}
            className="mx-auto mb-5 h-20 w-20 rounded-full border-2 border-gold-500/50 object-cover shadow-[0_0_35px_rgba(212,175,55,0.3)] sm:h-24 sm:w-24"
          />
          <span className="inline-block rounded-full border border-gold-500/30 bg-gold-500/10 px-3 py-1 text-[11px] font-medium uppercase tracking-widest text-gold-300">
            Perfumería Árabe • Originales y Réplicas
          </span>
          <h1 className="mt-4 font-serif text-3xl font-bold tracking-tight text-white sm:text-5xl">
            Descubrí fragancias{' '}
            <span className="gold-gradient-text">intensas, elegantes y duraderas</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-300 sm:text-base">
            Perfumes que dejan huella desde la primera aplicación. Contamos con fragancias
            originales y réplicas de alta calidad, con envíos por piloto en CABA y los 40 municipios del AMBA.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-gold-400" />
              Envíos por piloto en AMBA
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-gold-400" />
              Originales y Réplicas • 0% recargo por transferencia
            </span>
          </div>
        </div>
      </section>

      {/* Buscador + Filtros + Catálogo */}
      <main id="catalogo" className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar producto, marca o nota..."
              className="w-full rounded-full border border-white/10 bg-obsidian-900 py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-500 outline-none focus:border-gold-500/60"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map((f) => {
            const active = activeFilter === f.key;
            return (
              <button
                key={f.key}
                onClick={() => setActiveFilter(f.key)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-gold-500 text-obsidian-950 shadow-md shadow-gold-500/20'
                    : 'border border-white/10 bg-obsidian-900 text-zinc-300 hover:border-gold-500/40'
                }`}
              >
                {f.label}
              </button>
            );
          })}
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-obsidian-900/50 p-12 text-center text-sm text-zinc-400">
            No hay productos disponibles en esta categoría por el momento.
          </div>
        ) : (
          <div className="product-grid grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </main>

      {/* Sección: Por qué Decants */}
      <section id="decants" className="border-t border-white/10 bg-obsidian-900/40 px-4 py-14">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-400">
              Experiencia Arabian
            </span>
            <h2 className="mt-2 font-serif text-2xl font-bold text-white sm:text-3xl">
              ¿Por qué elegir nuestros Decants?
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-obsidian-900/80 p-5">
              <Droplets className="h-7 w-7 text-gold-400" />
              <h3 className="mt-3 font-serif text-base font-semibold text-white">
                Probá antes de invertir
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Un decant de 5ml rinde ~75 atomizaciones y uno de 10ml ~150. Ideal para
                llevar en el bolsillo o probar varias fragancias sin comprar el frasco entero.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-obsidian-900/80 p-5">
              <ShieldCheck className="h-7 w-7 text-gold-400" />
              <h3 className="mt-3 font-serif text-base font-semibold text-white">
                Originales y Réplicas
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Cada publicación indica claramente si es un perfume original o una réplica
                de alta calidad, para que elijas con total transparencia.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-obsidian-900/80 p-5">
              <Truck className="h-7 w-7 text-gold-400" />
              <h3 className="mt-3 font-serif text-base font-semibold text-white">
                Envíos por piloto en AMBA
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Coordinamos entregas con piloto propio en CABA y los 40 municipios del AMBA
                con tarifas fijas por zona, o retiro sin cargo en Monte Grande.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Sección: Familias Olfativas */}
      <section id="familias" className="border-t border-white/10 px-4 py-14">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-400">
              Guía de Aromas
            </span>
            <h2 className="mt-2 font-serif text-2xl font-bold text-white sm:text-3xl">
              Encontrá tu firma olfativa
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {[
              { title: 'Dulces & Gourmand', desc: 'Vainilla, caramelo, praliné y dátiles.', icon: Sparkles, q: 'vainilla' },
              { title: 'Amaderados & Oud', desc: 'Maderas nobles, cuero y resinas.', icon: Flame, q: 'oud' },
              { title: 'Frescos & Acuáticos', desc: 'Cítricos, bergamota y brisa marina.', icon: Wind, q: 'bergamota' },
              { title: 'Especiados & Nocturnos', desc: 'Canela, pimienta, ámbar y tabaco.', icon: Flame, q: 'canela' },
            ].map((fam) => {
              const Icon = fam.icon;
              return (
                <a
                  key={fam.title}
                  href="#catalogo"
                  onClick={() => setSearchQuery(fam.q)}
                  className="group rounded-2xl border border-white/10 bg-obsidian-900/60 p-4 transition hover:border-gold-500/50 hover:bg-obsidian-900"
                >
                  <Icon className="h-5 w-5 text-gold-400 transition group-hover:scale-110" />
                  <h3 className="mt-2.5 text-sm font-semibold text-white">
                    {fam.title}
                  </h3>
                  <p className="mt-1 text-[11px] text-zinc-400">{fam.desc}</p>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      {/* Sección: Preguntas Frecuentes */}
      <section id="faq" className="border-t border-white/10 bg-obsidian-900/40 px-4 py-14">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center font-serif text-2xl font-bold text-white sm:text-3xl">
            Preguntas Frecuentes
          </h2>
          <div className="mt-8 space-y-3">
            {[
              {
                q: '¿Los perfumes son originales o réplicas?',
                a: 'Trabajamos tanto perfumes árabes originales como réplicas. En cada producto vas a ver la etiqueta que indica claramente cuál es su categoría.',
              },
              {
                q: '¿Cómo funcionan los envíos en AMBA?',
                a: 'Realizamos envíos con piloto propio en CABA y los 40 municipios del AMBA, con precios fijos según tu localidad, o podés retirar sin cargo en nuestro local de Monte Grande.',
              },
              {
                q: '¿Por qué el pago es por transferencia?',
                a: 'Al pagar por transferencia bancaria o Mercado Pago directo a nuestro alias no pagás comisiones de pasarelas, manteniendo los precios más bajos.',
              },
            ].map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-white/10 bg-obsidian-900/80"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-gold-400 transition ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="border-t border-white/5 px-5 py-3.5 text-xs leading-relaxed text-zinc-400">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer id="ubicacion" className="border-t border-white/10 bg-obsidian-900/60 py-10">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 md:grid-cols-2">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/logo.jpg"
                alt={storeName}
                className="h-12 w-12 rounded-full border border-gold-500/40 object-cover"
              />
              <div>
                <h2 className="font-serif text-lg font-bold gold-gradient-text">
                  {storeName}
                </h2>
                <p className="text-xs text-zinc-400">
                  Perfumes que dejan huella desde la primera aplicación.
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs text-zinc-300">
              <p className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-gold-400" />
                Todos los días (Lunes a Domingo) • 10:00hs - 21:00hs
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-gold-400" />
                <span>
                  <strong>Av. Luis Vernet 3860, B1842 Monte Grande</strong>, Provincia de Buenos Aires (envíos por piloto en CABA y los 40 municipios del AMBA)
                </span>
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <a
                href="https://wa.me/5491131066550"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp: 11 3106-6550
              </a>
              <a
                href="https://www.instagram.com/arabianperfumes.arg/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-gold-500/40 bg-obsidian-950 px-4 py-2 text-xs font-semibold text-gold-300 transition hover:bg-gold-500/10"
              >
                <Instagram className="h-4 w-4" />
                @arabianperfumes.arg
              </a>
              <a
                href="https://www.whatsapp.com/channel/0029VbCkv2MLo4hZBtBgI60I"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-obsidian-950 px-4 py-2 text-xs font-medium text-zinc-200 transition hover:border-gold-500/40"
              >
                Canal de WhatsApp
              </a>
              <Link
                href="/terminos"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-obsidian-950 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:border-gold-500/40 hover:text-gold-300"
              >
                Términos y Condiciones
              </Link>
            </div>
          </div>

          <div className="space-y-2">
            <div className="overflow-hidden rounded-2xl border border-white/10">
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m14!1m8!1m3!1d409.6186879727445!2d-58.4903741!3d-34.7820465!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x95bcd119b72177d3%3A0xf2e81d7c8e102aef!2zQmFyYmVyw61hICJUUklERU5URSIg8J-UsQ!5e0!3m2!1ses-419!2sar!4v1796754159019!5m2!1ses-419!2sar"
                width="100%"
                height="240"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                title="Ubicación Arabian Perfumes ARG"
              />
            </div>
            <p className="flex items-center justify-between text-xs text-zinc-400">
              <span>📍 Av. Luis Vernet 3860, B1842 Monte Grande, Buenos Aires</span>
              <a
                href="https://maps.google.com/?q=-34.7820465,-58.4903741"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-gold-400 hover:underline"
              >
                Abrir en Maps
              </a>
            </p>
          </div>
        </div>
      </footer>

      <CartDrawer />

      {/* Modal de Registro */}
      {registerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setRegisterOpen(false)}
        >
          <form
            onSubmit={handleRegisterSubmit}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-reveal relative w-full max-w-sm rounded-3xl border border-gold-500/30 bg-[#0b0b0f] p-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setRegisterOpen(false)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <h2 className="font-serif text-xl font-bold text-white">
              Crear tu cuenta
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Guardá tus datos para comprar más rápido y recibir novedades.
            </p>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Nombre completo"
                value={regForm.name}
                onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-obsidian-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-gold-500"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={regForm.email}
                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-obsidian-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-gold-500"
              />
              <input
                required
                type="tel"
                placeholder="WhatsApp (ej: 11 1234 5678)"
                value={regForm.phone}
                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-obsidian-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-gold-500"
              />
              <input
                required
                type="password"
                minLength={6}
                placeholder="Contraseña (mín. 6 caracteres)"
                value={regForm.password}
                onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-obsidian-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-gold-500"
              />
            </div>
            {regError && (
              <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-[11px] text-red-300">
                {regError}
              </p>
            )}
            {regMessage && (
              <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-300">
                {regMessage}
              </p>
            )}
            <button
              type="submit"
              disabled={regLoading}
              className="btn-luxury mt-5 w-full rounded-xl bg-gradient-to-r from-gold-500 to-gold-400 py-3 text-xs font-bold text-obsidian-950 disabled:opacity-50"
            >
              {regLoading ? 'Registrando...' : 'Registrarme'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

