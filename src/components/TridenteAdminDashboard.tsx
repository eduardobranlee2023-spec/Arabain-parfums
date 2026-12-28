'use client';

import { useCallback, useEffect, useMemo, useState, type ClipboardEvent, type ChangeEvent } from 'react';
import { Check, LogOut, Package, Settings, ShoppingBag } from 'lucide-react';
import { formatARS } from '@/lib/format';

type Tab = 'orders' | 'products' | 'settings';
type DeliveryMethod = 'pilot' | 'pickup' | 'branch' | 'home';
type Variant = { id: string; label: string; price: number; stock: number; active: boolean };
type Product = {
  id: string;
  name: string;
  brand: string | null;
  description: string | null;
  category: string | null;
  image_url: string | null;
  active: boolean;
  product_variants: Variant[];
};
type Order = {
  id: string;
  customer_name: string;
  customer_dni: string | null;
  customer_phone: string;
  customer_email: string | null;
  delivery_address: Record<string, string | undefined>;
  delivery_method: DeliveryMethod;
  shipping_zone_name: string | null;
  shipping_option_label: string;
  shipping_cost: number;
  payment_method: string;
  subtotal: number;
  total: number;
  items: { product_name: string; variant_label: string; quantity: number; unit_price: number }[];
  status: string;
  created_at: string;
};
type PaymentMethod = { id: string; label: string; instructions: string | null; active: boolean };
type ShippingOption = {
  id: string;
  label: string;
  method: DeliveryMethod;
  zone_id: string | null;
  price: number;
  instructions: string | null;
  enabled: boolean;
  shipping_zones?: { name: string } | { name: string }[] | null;
};
type SettingsData = {
  store_name: string;
  support_contact: string | null;
  payment_methods: PaymentMethod[];
};

const statusNames: Record<string, string> = {
  PENDING_VERIFICATION: 'Pendiente de verificación',
  PAID: 'Pagado',
  SHIPPED: 'Enviado',
  CANCELLED: 'Cancelado',
};
const methodNames: Record<DeliveryMethod, string> = {
  pilot: 'Envío por piloto',
  pickup: 'Retiro en el local',
  branch: 'Retiro en sucursal',
  home: 'Envío a domicilio',
};
const inputClass = 'w-full rounded-lg border border-white/10 bg-obsidian-950 px-3 py-2 text-xs text-white';
const buttonClass = 'rounded-lg border border-gold-500/40 px-3 py-2 text-xs font-medium text-gold-300 hover:bg-gold-500/10';

async function requestJson(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
  return data;
}

export function TridenteAdminDashboard({
  onSelectArabian,
  onLogout,
}: {
  onSelectArabian: () => void;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<Tab>('orders');
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([]);
  const [newProduct, setNewProduct] = useState({ name: '', brand: '', category: '', description: '', image_url: '' });
  const [newProductVariants, setNewProductVariants] = useState([{ label: 'Única', price: '', stock: '0' }]);
  const [newVariant, setNewVariant] = useState<Record<string, { label: string; price: string; stock: string }>>({});
  const [productSearch, setProductSearch] = useState('');
  const [productCategory, setProductCategory] = useState('Todas');
  const [uploadingImagesFor, setUploadingImagesFor] = useState<string | null>(null);
  const productCategories = useMemo(
    () => ['Todas', ...Array.from(new Set(products.map((product) => product.category).filter((value): value is string => Boolean(value))))],
    [products],
  );
  const visibleProducts = useMemo(() => {
    const query = productSearch.trim().toLocaleLowerCase('es-AR');
    return products.filter((product) => {
      const matchesCategory = productCategory === 'Todas' || product.category === productCategory;
      const searchable = [product.name, product.brand, product.category, product.description]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('es-AR');
      return matchesCategory && (!query || searchable.includes(query));
    });
  }, [products, productCategory, productSearch]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3000);
  };

  const loadOrders = useCallback(async () => {
    const data = await requestJson('/api/admin/tridente/orders');
    setOrders(data.orders);
  }, []);

  const loadProducts = useCallback(async () => {
    const data = await requestJson('/api/admin/tridente/products');
    setProducts(data.products);
  }, []);

  const loadSettings = useCallback(async () => {
    const data = await requestJson('/api/admin/tridente/settings');
    setSettings(data.settings);
    setShippingOptions(data.shippingOptions);
  }, []);

  const reload = useCallback(async () => {
    setError(null);
    try {
      await Promise.all([loadOrders(), loadProducts(), loadSettings()]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar Tridente.');
    }
  }, [loadOrders, loadProducts, loadSettings]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const send = async (url: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) => {
    try {
      await requestJson(url, {
        method,
        ...(body === undefined
          ? {}
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      showToast('Cambios guardados.');
      await reload();
      return true;
    } catch (saveError) {
      showToast(saveError instanceof Error ? saveError.message : 'No se pudo guardar.');
      return false;
    }
  };

  const uploadProductImage = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.set('file', file);
    const response = await fetch('/api/admin/tridente/images', { method: 'POST', body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'No se pudo subir la imagen.');
    if (typeof data.url !== 'string' || !data.url) {
      throw new Error('El servidor no devolvió la URL de la imagen.');
    }
    return data.url;
  };

  const uploadNewProductImages = async (files: File[]) => {
    if (!files.length) return;
    setUploadingImagesFor('new-product');
    const imageUrls = newProduct.image_url.split('|').map((url) => url.trim()).filter(Boolean);
    try {
      for (const file of files) {
        imageUrls.push(await uploadProductImage(file));
        setNewProduct((current) => ({ ...current, image_url: imageUrls.join('|') }));
      }
      showToast('Imágenes agregadas al producto.');
    } catch (uploadError) {
      showToast(uploadError instanceof Error ? uploadError.message : 'No se pudieron subir las imágenes.');
    } finally {
      setUploadingImagesFor(null);
    }
  };

  const uploadExistingProductImages = async (productId: string, currentImageUrl: string | null, files: File[]) => {
    if (!files.length) return;
    setUploadingImagesFor(productId);
    const imageUrls = (currentImageUrl || '').split('|').map((url) => url.trim()).filter(Boolean);
    try {
      for (const file of files) {
        imageUrls.push(await uploadProductImage(file));
        await requestJson('/api/admin/tridente/products', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: productId, image_url: imageUrls.join('|') }),
        });
      }
      await loadProducts();
      showToast('Imágenes guardadas.');
    } catch (uploadError) {
      showToast(uploadError instanceof Error ? uploadError.message : 'No se pudieron guardar las imágenes.');
      try {
        await loadProducts();
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'No se pudo actualizar el catálogo.');
      }
    } finally {
      setUploadingImagesFor(null);
    }
  };

  const handleImagePaste = (
    event: ClipboardEvent<HTMLLabelElement>,
    upload: (files: File[]) => Promise<void>,
  ) => {
    if (uploadingImagesFor) return;
    const files = Array.from(event.clipboardData.items)
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
    if (!files.length) return;
    event.preventDefault();
    void upload(files);
  };

  const handleImageSelection = (
    event: ChangeEvent<HTMLInputElement>,
    upload: (files: File[]) => Promise<void>,
  ) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    void upload(files);
  };

  const updateNewProductVariant = (index: number, changes: Partial<(typeof newProductVariants)[number]>) => {
    setNewProductVariants((current) => current.map((variant, itemIndex) =>
      itemIndex === index ? { ...variant, ...changes } : variant,
    ));
  };

  return (
    <div className="min-h-screen bg-obsidian-950 pb-16">
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-gold-400/40 bg-obsidian-800 px-4 py-2 text-xs font-medium text-gold-300 shadow-xl">
          <Check className="h-4 w-4" />
          {toast}
        </div>
      )}
      <header className="border-b border-white/10 bg-obsidian-900 px-4 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-lg font-bold text-white">Panel Admin • Tridente Shop</h1>
            <p className="text-[11px] text-zinc-400">Base de datos independiente de Arabian Parfums</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onSelectArabian} className={buttonClass}>Ir a Arabian Parfums</button>
            <button type="button" onClick={onLogout} aria-label="Cerrar sesión" className="rounded-xl border border-white/10 p-2 text-zinc-400 hover:text-white">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        <nav className="mx-auto mt-4 flex max-w-6xl gap-2" aria-label="Secciones de Tridente">
          {([
            ['orders', 'Pedidos', ShoppingBag],
            ['products', 'Productos', Package],
            ['settings', 'Configuración', Settings],
          ] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => setTab(id)} className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${tab === id ? 'border border-gold-500/40 bg-gold-500/20 text-gold-300' : 'text-zinc-400 hover:text-white'}`}>
              <Icon className="h-4 w-4" />{label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 pt-6">
        {error && (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200">
            {error}
            <button type="button" onClick={() => void reload()} className="ml-3 underline">Reintentar</button>
          </div>
        )}

        {tab === 'orders' && (
          <section className="space-y-3">
            {orders.length === 0 ? <p className="rounded-xl border border-white/10 bg-obsidian-900 p-8 text-center text-sm text-zinc-400">No hay pedidos para mostrar.</p> : orders.map((order) => {
              const address = order.delivery_address || {};
              return (
                <article key={order.id} className="space-y-3 rounded-2xl border border-white/10 bg-obsidian-900 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                    <div>
                      <p className="text-xs text-zinc-400">{new Date(order.created_at).toLocaleString('es-AR')}</p>
                      <h2 className="font-semibold text-white">{order.customer_name} · {formatARS(Number(order.total))}</h2>
                      <p className="text-xs text-zinc-400">{order.customer_phone}{order.customer_email ? ` · ${order.customer_email}` : ''}{order.customer_dni ? ` · DNI ${order.customer_dni}` : ''}</p>
                    </div>
                    <select aria-label={`Estado del pedido de ${order.customer_name}`} value={order.status} onChange={(event) => void send('/api/admin/tridente/orders', 'PATCH', { id: order.id, status: event.target.value })} className={inputClass + ' w-auto'}>
                      {Object.entries(statusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </div>
                  <ul className="space-y-1 text-xs text-zinc-300">
                    {order.items.map((item, index) => <li key={`${order.id}-${index}`}>{item.quantity} × {item.product_name} — {item.variant_label} ({formatARS(Number(item.unit_price))})</li>)}
                  </ul>
                  <div className="rounded-xl bg-obsidian-950 p-3 text-xs text-zinc-400">
                    <p>{methodNames[order.delivery_method]} · {order.shipping_option_label}{order.shipping_zone_name ? ` · ${order.shipping_zone_name}` : ''} · Envío {formatARS(Number(order.shipping_cost))}</p>
                    <p>{[address.line1, address.line2, address.city, address.province, address.postalCode || address.postal_code].filter(Boolean).join(', ') || 'Sin dirección de entrega'}</p>
                    <p>Pago: {order.payment_method} · Subtotal: {formatARS(Number(order.subtotal))}</p>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {tab === 'products' && (
          <section className="space-y-5">
            <form onSubmit={(event) => {
              event.preventDefault();
              void send('/api/admin/tridente/products', 'POST', {
                ...newProduct,
                active: true,
                variants: newProductVariants.map((variant) => ({
                  ...variant,
                  price: Number(variant.price),
                  stock: Number(variant.stock),
                  active: true,
                })),
              }).then((saved) => {
                if (saved) {
                  setNewProduct({ name: '', brand: '', category: '', description: '', image_url: '' });
                  setNewProductVariants([{ label: 'Única', price: '', stock: '0' }]);
                }
              });
            }} className="space-y-3 rounded-2xl border border-white/10 bg-obsidian-900 p-4">
              <h2 className="font-semibold text-white">Crear producto de Tridente</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input required maxLength={180} placeholder="Nombre" value={newProduct.name} onChange={(event) => setNewProduct({ ...newProduct, name: event.target.value })} className={inputClass} />
                <input maxLength={180} placeholder="Marca (opcional)" value={newProduct.brand} onChange={(event) => setNewProduct({ ...newProduct, brand: event.target.value })} className={inputClass} />
                <input maxLength={120} placeholder="Categoría" value={newProduct.category} onChange={(event) => setNewProduct({ ...newProduct, category: event.target.value })} className={inputClass} />
                <input maxLength={2000} type="url" placeholder="URL de imagen (opcional)" value={newProduct.image_url} onChange={(event) => setNewProduct({ ...newProduct, image_url: event.target.value })} className={inputClass} />
                <div className="space-y-2 sm:col-span-2">
                  <label
                    tabIndex={0}
                    onPaste={(event) => handleImagePaste(event, uploadNewProductImages)}
                    className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-gold-500/40 bg-obsidian-950 px-3 py-3 text-xs text-gold-300 hover:bg-gold-500/10"
                  >
                    {uploadingImagesFor === 'new-product' ? 'Subiendo imágenes…' : 'Elegir o pegar imágenes (Ctrl + V)'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      disabled={uploadingImagesFor === 'new-product'}
                      className="hidden"
                      onChange={(event) => handleImageSelection(event, uploadNewProductImages)}
                    />
                  </label>
                  {newProduct.image_url.split('|').filter(Boolean).length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {newProduct.image_url.split('|').filter(Boolean).map((url, index) => (
                        <button
                          key={`${url}-${index}`}
                          type="button"
                          title="Quitar imagen"
                          onClick={() => setNewProduct((current) => ({
                            ...current,
                            image_url: current.image_url.split('|').filter((_, imageIndex) => imageIndex !== index).join('|'),
                          }))}
                          className="h-14 w-14 overflow-hidden rounded-lg border border-white/15"
                        >
                          <img src={url} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <textarea maxLength={4000} placeholder="Descripción" value={newProduct.description} onChange={(event) => setNewProduct({ ...newProduct, description: event.target.value })} className={inputClass + ' sm:col-span-2'} />
              </div>
              <div className="space-y-2 rounded-xl border border-white/10 bg-obsidian-950 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-white">Variantes, precios y stock</h3>
                    <p className="text-[11px] text-zinc-400">Ingresá el precio de venta en pesos argentinos y el stock disponible.</p>
                  </div>
                  <button type="button" onClick={() => setNewProductVariants((current) => [...current, { label: '', price: '', stock: '0' }])} className={buttonClass}>Agregar variante</button>
                </div>
                {newProductVariants.map((variant, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[1fr_150px_120px_auto]">
                    <input required maxLength={120} aria-label={`Presentación ${index + 1}`} placeholder="Presentación o variante (ej. Única, talle M)" value={variant.label} onChange={(event) => updateNewProductVariant(index, { label: event.target.value })} className={inputClass} />
                    <input required min="0" step="1" type="number" aria-label={`Precio de la variante ${index + 1}`} placeholder="Precio ARS" value={variant.price} onChange={(event) => updateNewProductVariant(index, { price: event.target.value })} className={inputClass} />
                    <input required min="0" step="1" type="number" aria-label={`Stock de la variante ${index + 1}`} placeholder="Stock" value={variant.stock} onChange={(event) => updateNewProductVariant(index, { stock: event.target.value })} className={inputClass} />
                    <button type="button" disabled={newProductVariants.length === 1} onClick={() => setNewProductVariants((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-300 disabled:cursor-not-allowed disabled:opacity-40">Quitar</button>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-zinc-400">Al crear el producto, queda publicado con sus variantes activas, igual que en Arabian. Revisá precio y stock antes de guardarlo.</p>
              <button className={buttonClass}>Crear producto</button>
            </form>

            <div className="grid gap-2 rounded-xl border border-white/10 bg-obsidian-900 p-3 sm:grid-cols-[1fr_220px]">
              <input type="search" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Buscar por nombre, marca o descripción" aria-label="Buscar productos de Tridente" className={inputClass} />
              <select value={productCategory} onChange={(event) => setProductCategory(event.target.value)} aria-label="Filtrar por categoría" className={inputClass}>
                {productCategories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </div>

            {visibleProducts.length === 0 && <p className="rounded-xl border border-white/10 bg-obsidian-900 p-6 text-center text-sm text-zinc-400">{products.length === 0 ? 'Todavía no hay productos cargados.' : 'No hay productos que coincidan con la búsqueda.'}</p>}
            {visibleProducts.map((product) => (
              <article key={product.id} className="space-y-3 rounded-2xl border border-white/10 bg-obsidian-900 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {product.image_url && <img src={product.image_url.split('|')[0]?.trim()} alt="" className="h-14 w-14 rounded-lg object-cover" />}
                    <div className="min-w-0 flex-1 space-y-2">
                      <h3 className="font-semibold text-white">{product.name}</h3>
                      <p className="text-xs text-zinc-400">{[product.brand, product.category].filter(Boolean).join(' · ')}</p>
                      {product.description && <p className="mt-1 text-xs text-zinc-400">{product.description}</p>}
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input aria-label={`Nombre de ${product.name}`} defaultValue={product.name} id={`tri-name-${product.id}`} className={inputClass} />
                        <input aria-label={`Marca de ${product.name}`} defaultValue={product.brand || ''} id={`tri-brand-${product.id}`} className={inputClass} placeholder="Marca" />
                        <input aria-label={`Categoría de ${product.name}`} defaultValue={product.category || ''} id={`tri-category-${product.id}`} className={inputClass} placeholder="Categoría" />
                        <textarea aria-label={`Descripción de ${product.name}`} defaultValue={product.description || ''} id={`tri-description-${product.id}`} className={inputClass + ' sm:col-span-2'} placeholder="Descripción" />
                        <label
                          tabIndex={0}
                          onPaste={(event) => handleImagePaste(event, (files) => uploadExistingProductImages(product.id, product.image_url, files))}
                          className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-gold-500/40 bg-obsidian-950 px-3 py-2 text-xs text-gold-300 hover:bg-gold-500/10 sm:col-span-2"
                        >
                          {uploadingImagesFor === product.id ? 'Subiendo imágenes…' : 'Agregar imágenes o pegar (Ctrl + V)'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            multiple
                            disabled={uploadingImagesFor === product.id}
                            className="hidden"
                            onChange={(event) => handleImageSelection(event, (files) => uploadExistingProductImages(product.id, product.image_url, files))}
                          />
                        </label>
                        {product.image_url && (
                          <div className="flex flex-wrap gap-2 sm:col-span-2">
                            {product.image_url.split('|').filter(Boolean).map((url, index) => (
                              <button
                                key={`${url}-${index}`}
                                type="button"
                                title="Quitar imagen"
                                onClick={() => {
                                  const remaining = product.image_url?.split('|').filter((_, imageIndex) => imageIndex !== index).join('|') || '';
                                  void send('/api/admin/tridente/products', 'PATCH', { id: product.id, image_url: remaining });
                                }}
                                className="h-14 w-14 overflow-hidden rounded-lg border border-white/15"
                              >
                                <img src={url} alt="" className="h-full w-full object-cover" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <button type="button" onClick={() => {
                        const value = (field: string) => (document.getElementById(`tri-${field}-${product.id}`) as HTMLInputElement | HTMLTextAreaElement | null)?.value;
                        void send('/api/admin/tridente/products', 'PATCH', {
                          id: product.id,
                          name: value('name'),
                          brand: value('brand'),
                          category: value('category'),
                          description: value('description'),
                        });
                      }} className={buttonClass}>Guardar datos del producto</button>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => {
                      const shouldActivate = !product.active || product.product_variants.some((variant) => !variant.active);
                      void send('/api/admin/tridente/products', 'PATCH', { id: product.id, active: shouldActivate });
                    }} className={buttonClass}>
                      {!product.active
                        ? 'Publicar producto'
                        : product.product_variants.some((variant) => !variant.active)
                          ? 'Activar variantes'
                          : 'Desactivar producto'}
                    </button>
                    <button type="button" onClick={() => {
                      if (window.confirm(`¿Eliminar ${product.name} y sus variantes?`)) {
                        void send(`/api/admin/tridente/products?id=${product.id}`, 'DELETE');
                      }
                    }} className="rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-300">Eliminar</button>
                  </div>
                </div>
                <div className="space-y-2">
                  {product.product_variants.map((variant) => (
                    <div key={variant.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-obsidian-950 p-2">
                      <input aria-label="Presentación" defaultValue={variant.label} id={`tri-label-${variant.id}`} className={inputClass + ' min-w-32 flex-1'} />
                      <input aria-label="Precio" type="number" min="0" step="1" defaultValue={variant.price} id={`tri-price-${variant.id}`} className={inputClass + ' w-28'} />
                      <input aria-label="Stock" type="number" min="0" step="1" defaultValue={variant.stock} id={`tri-stock-${variant.id}`} className={inputClass + ' w-24'} />
                      <button type="button" onClick={() => {
                        const label = document.getElementById(`tri-label-${variant.id}`) as HTMLInputElement | null;
                        const price = document.getElementById(`tri-price-${variant.id}`) as HTMLInputElement | null;
                        const stock = document.getElementById(`tri-stock-${variant.id}`) as HTMLInputElement | null;
                        void send('/api/admin/tridente/products', 'PATCH', { type: 'variant', id: variant.id, label: label?.value, price: Number(price?.value), stock: Number(stock?.value) });
                      }} className={buttonClass}>Guardar</button>
                      <span className="px-2 text-[11px] text-zinc-400">{variant.active ? 'Activa' : 'Se activa al publicar el producto'}</span>
                      <button type="button" onClick={() => {
                        if (window.confirm(`¿Eliminar la variante ${variant.label}?`)) {
                          void send(`/api/admin/tridente/products?id=${variant.id}&type=variant`, 'DELETE');
                        }
                      }} className="text-xs text-red-300">Eliminar</button>
                    </div>
                  ))}
                </div>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  const variant = newVariant[product.id];
                  if (!variant) return;
                  void send('/api/admin/tridente/products', 'POST', {
                    type: 'variant',
                    product_id: product.id,
                    ...variant,
                    price: Number(variant.price),
                    stock: Number(variant.stock),
                    active: true,
                  }).then((saved) => {
                    if (saved) setNewVariant((current) => ({ ...current, [product.id]: { label: '', price: '', stock: '' } }));
                  });
                }} className="grid gap-2 sm:grid-cols-[1fr_130px_100px_auto]">
                  <input required maxLength={120} placeholder="Nueva presentación o talle" value={newVariant[product.id]?.label || ''} onChange={(event) => setNewVariant({ ...newVariant, [product.id]: { label: event.target.value, price: newVariant[product.id]?.price || '', stock: newVariant[product.id]?.stock || '' } })} className={inputClass} />
                  <input required min="0" step="1" type="number" placeholder="Precio ARS" value={newVariant[product.id]?.price || ''} onChange={(event) => setNewVariant({ ...newVariant, [product.id]: { label: newVariant[product.id]?.label || '', price: event.target.value, stock: newVariant[product.id]?.stock || '' } })} className={inputClass} />
                  <input required min="0" step="1" type="number" placeholder="Stock" value={newVariant[product.id]?.stock || ''} onChange={(event) => setNewVariant({ ...newVariant, [product.id]: { label: newVariant[product.id]?.label || '', price: newVariant[product.id]?.price || '', stock: event.target.value } })} className={inputClass} />
                  <button className={buttonClass}>Agregar variante</button>
                </form>
              </article>
            ))}
          </section>
        )}

        {tab === 'settings' && settings && (
          <section className="space-y-5">
            <section className="space-y-3 rounded-2xl border border-white/10 bg-obsidian-900 p-4">
              <h2 className="font-semibold text-white">Configuración compartida</h2>
              <p className="text-xs text-zinc-400">
                Tridente usa las mismas tarifas de envío por piloto, el mismo retiro en Monte Grande y los mismos datos de transferencia que Arabian Parfums. Los cambios se administran desde la configuración general de Arabian y se sincronizan automáticamente.
              </p>
              <p className="text-xs text-zinc-300">
                Los productos y pedidos de Tridente siguen guardándose en su propia base de datos.
              </p>
            </section>

            <section className="space-y-3 rounded-2xl border border-white/10 bg-obsidian-900 p-4">
              <h2 className="font-semibold text-white">Medio de pago</h2>
              {settings.payment_methods.length ? settings.payment_methods.map((payment) => (
                <div key={payment.id} className="rounded-lg bg-obsidian-950 p-3 text-xs text-white">
                  <p className="font-medium">{payment.label}</p>
                  {payment.instructions && <p className="mt-1 whitespace-pre-wrap text-zinc-400">{payment.instructions}</p>}
                </div>
              )) : <p className="text-xs text-amber-300">Configurá el alias o CBU/CVU desde Arabian para habilitar el pago en Tridente.</p>}
            </section>

            <section className="space-y-3 rounded-2xl border border-white/10 bg-obsidian-900 p-4">
              <h2 className="font-semibold text-white">Entrega compartida</h2>
              {shippingOptions.filter((option) => option.enabled).map((option) => {
                const linkedZone = Array.isArray(option.shipping_zones) ? option.shipping_zones[0] : option.shipping_zones;
                return (
                  <div key={option.id} className="flex items-center justify-between gap-3 rounded-lg bg-obsidian-950 p-3 text-xs text-white">
                    <span>{methodNames[option.method]}{linkedZone ? ` · ${linkedZone.name}` : ''}</span>
                    <span>{formatARS(Number(option.price))}</span>
                  </div>
                );
              })}
              {!shippingOptions.some((option) => option.enabled) && (
                <p className="text-xs text-amber-300">No hay tarifas compartidas disponibles. Revisá las zonas desde Arabian.</p>
              )}
            </section>
          </section>
        )}
      </main>
    </div>
  );
}
