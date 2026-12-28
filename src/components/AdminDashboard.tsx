'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  Copy,
  ExternalLink,
  LogOut,
  Package,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Order, OrderStatus, Product, StoreSettings } from '@/types';
import { formatARS } from '@/lib/format';
import { TridenteAdminDashboard } from '@/components/TridenteAdminDashboard';
import {
  filterShippingZones,
  getShippingZoneLabel,
  mergeShippingZones,
} from '@/lib/shipping-zones';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function getDeliveryLabel(shippingType: Order['shipping_type']) {
  if (shippingType === 'pilot') return 'Envío por piloto';
  if (shippingType === 'pickup') return 'Retiro en el local';
  if (shippingType === 'branch') return 'Retiro en sucursal (pedido anterior)';
  return 'Entrega a domicilio (pedido anterior)';
}

type DashboardOrder = Omit<Order, 'id' | 'order_number' | 'items'> & {
  id: string;
  sourceId: string;
  store: 'arabian' | 'tridente';
  order_number: number | null;
  items: { name: string; brand: string | null; variant_label: string; quantity: number; unit_price: number }[];
};

type TridenteOrderRecord = {
  id: string;
  order_number?: number | null;
  customer_name: string;
  customer_dni: string | null;
  customer_phone: string;
  customer_email: string | null;
  delivery_address: Record<string, unknown> | null;
  delivery_method: Order['shipping_type'];
  shipping_zone_id: string | null;
  shipping_zone_name: string | null;
  shipping_cost: number;
  subtotal: number;
  total: number;
  items: { product_name: string; variant_label: string; quantity: number; unit_price: number }[];
  status: OrderStatus;
  tracking_code?: string | null;
  created_at: string;
};

async function loadCombinedOrders(status: string) {
  const [arabianFetch, tridenteFetch] = await Promise.allSettled([
    fetch(`/api/admin/orders?status=${status}`),
    fetch(`/api/admin/tridente/orders?status=${status}`),
  ]);
  if (arabianFetch.status === 'rejected') {
    throw new Error('No se pudieron cargar los pedidos de Arabian.');
  }
  const arabianResponse = arabianFetch.value;
  const arabianData = await arabianResponse.json() as { orders?: Order[]; error?: string };
  if (!arabianResponse.ok) {
    throw new Error(arabianData.error || 'No se pudieron cargar los pedidos de Arabian.');
  }
  let tridenteOrders: DashboardOrder[] = [];
  let integrationError: string | null = null;
  if (tridenteFetch.status === 'rejected') {
    integrationError = 'No fue posible conectar con la base de Tridente.';
  } else {
    const tridenteResponse = tridenteFetch.value;
    const tridenteData = await tridenteResponse.json() as { orders?: TridenteOrderRecord[]; error?: string };
    if (!tridenteResponse.ok) {
      integrationError = tridenteData.error || 'No se pudieron cargar los pedidos de Tridente.';
    } else {
      tridenteOrders = (tridenteData.orders || []).map((order) => {
        const address = order.delivery_address || {};
        const addressText = (key: string) => {
          const value = address[key];
          return typeof value === 'string' ? value : '';
        };
        return {
          id: `tridente:${order.id}`,
          sourceId: order.id,
          store: 'tridente',
          order_number: order.order_number ?? null,
          customer_name: order.customer_name,
          customer_dni: order.customer_dni || '',
          customer_phone: order.customer_phone,
          customer_email: order.customer_email || '',
          address_street: addressText('line1'),
          address_number: '',
          address_floor_apt: addressText('line2'),
          city: addressText('city'),
          province: addressText('province'),
          postal_code: addressText('postalCode') || addressText('postal_code'),
          shipping_type: order.delivery_method,
          shipping_zone_id: order.shipping_zone_id,
          shipping_zone_name: order.shipping_zone_name,
          shipping_cost: order.shipping_cost,
          subtotal: order.subtotal,
          total_amount: order.total,
          items: (order.items || []).map((item) => ({
            name: item.product_name,
            brand: null,
            variant_label: item.variant_label,
            quantity: item.quantity,
            unit_price: item.unit_price,
          })),
          receipt_url: null,
          status: order.status,
          tracking_code: order.tracking_code ?? null,
          created_at: order.created_at,
        };
      });
    }
  }

  const arabianOrders: DashboardOrder[] = (arabianData.orders || []).map((order) => ({
    ...order,
    id: `arabian:${order.id}`,
    sourceId: order.id,
    store: 'arabian',
    items: (order.items || []).map((item) => ({
      name: item.name,
      brand: item.brand,
      variant_label: item.variant_label,
      quantity: item.quantity,
      unit_price: item.unit_price,
    })),
  }));
  return {
    orders: [...arabianOrders, ...tridenteOrders].sort(
      (left, right) => Date.parse(right.created_at) - Date.parse(left.created_at),
    ),
    integrationError,
  };
}

export function AdminDashboard() {
  const [tab, setTab] = useState<'orders' | 'products' | 'settings'>('orders');
  const [selectedStore, setSelectedStore] = useState<'arabian' | 'tridente'>('arabian');
  const [toast, setToast] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);

  // Orders state
  const [orders, setOrders] = useState<DashboardOrder[]>([]);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>({});

  // Products state
  const [products, setProducts] = useState<Product[]>([]);
  const [uploadingProductId, setUploadingProductId] = useState<string | null>(null);
  const [newProduct, setNewProduct] = useState<{
    name: string;
    brand: string;
    category: string;
    authenticity: 'original' | 'replica';
    notes: string;
    image_url: string;
  }>({
    name: '',
    brand: '',
    category: 'Perfume',
    authenticity: 'original',
    notes: '',
    image_url: '',
  });
  const [newZoneName, setNewZoneName] = useState('');
  const [zoneSearch, setZoneSearch] = useState('');
  const [newVariants, setNewVariants] = useState<
    { label: string; price: number; weight_gr: number; stock: number }[]
  >([]);

  // Settings state
  const [settings, setSettings] = useState<StoreSettings | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const filteredShippingZones = filterShippingZones(
    settings?.shipping_zones || [],
    zoneSearch
  );

  const fetchOrders = useCallback(async () => {
    try {
      const result = await loadCombinedOrders(statusFilter);
      setOrders(result.orders);
      setOrdersError(result.integrationError);
    } catch (error) {
      setOrdersError(error instanceof Error ? error.message : 'No se pudieron cargar los pedidos.');
    }
  }, [statusFilter]);

  const fetchProducts = useCallback(async () => {
    const res = await fetch('/api/admin/products');
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products || []);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    const res = await fetch('/api/admin/settings');
    if (res.ok) {
      const data = await res.json();
      setSettings({
        ...data.settings,
        shipping_zones: mergeShippingZones(data.settings.shipping_zones || []),
      });
    }
  }, []);

  useEffect(() => {
    if (selectedStore !== 'arabian') return;
    fetchOrders();
    fetchProducts();
    fetchSettings();
  }, [fetchOrders, fetchProducts, fetchSettings, selectedStore]);

  // Polling en vivo cada 15s para alertar con Notification nativa aunque PushManager no esté disponible
  useEffect(() => {
    if (selectedStore !== 'arabian') return;
    let knownOrderIds: Set<string> | null = null;
    const interval = setInterval(async () => {
      try {
        const result = await loadCombinedOrders('ALL');
        const list = result.orders;
        const currentIds = new Set(list.map((order) => order.id));
        if (knownOrderIds) {
          const newest = list.find((order) => !knownOrderIds?.has(order.id));
          if (newest && 'Notification' in window && Notification.permission === 'granted') {
            const number = newest.order_number ? `#${newest.order_number}` : newest.sourceId.slice(0, 8).toUpperCase();
            new Notification(`🛍️ Nuevo pedido ${newest.store === 'tridente' ? 'Tridente' : 'Arabian'} ${number}`, {
              body: `${newest.customer_name} - ${formatARS(Number(newest.total_amount))}`,
              icon: '/logo.jpg',
            });
          }
          if (newest) void fetchOrders();
        }
        knownOrderIds = currentIds;
        setOrdersError(result.integrationError);
      } catch (error) {
        setOrdersError(error instanceof Error ? error.message : 'No se pudieron revisar los pedidos nuevos.');
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchOrders, selectedStore]);

  const handleEnablePush = async () => {
    try {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;

      if (isIOS && !isStandalone) {
        showToast('En iPhone: tocá Compartir → Agregar a pantalla de inicio y abrila desde ahí.');
        return;
      }

      if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        showToast('Tu navegador no soporta notificaciones.');
        return;
      }

      // Llamar requestPermission() de inmediato en el gesto del usuario (requerido por Safari)
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        showToast('Permiso de notificaciones denegado.');
        return;
      }

      await navigator.serviceWorker.register('/sw.js');
      const registration = await navigator.serviceWorker.ready;

      if (!registration.pushManager) {
        setPushEnabled(true);
        showToast('¡Notificaciones activadas en vivo (pestaña /admin)!');
        return;
      }

      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) {
        showToast('Falta NEXT_PUBLIC_VAPID_PUBLIC_KEY en .env');
        return;
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription),
      });

      if (!res.ok) throw new Error('Error guardando suscripción');
      setPushEnabled(true);
      showToast('¡Notificaciones de ventas activadas!');
    } catch (err) {
      console.error(err);
      showToast('No se pudieron activar las notificaciones.');
    }
  };

  const handleUpdateOrderStatus = async (order: DashboardOrder, status: OrderStatus) => {
    const tracking_code = trackingInputs[order.id] ?? order.tracking_code ?? '';
    const res = await fetch(order.store === 'tridente' ? '/api/admin/tridente/orders' : '/api/admin/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: order.sourceId, status, tracking_code }),
    });
    if (res.ok) {
      showToast(`Pedido actualizado a ${status}`);
      fetchOrders();
    } else {
      const data = await res.json();
      showToast(typeof data.error === 'string' ? data.error : 'No se pudo actualizar el pedido.');
    }
  };

  const copyDeliveryData = async (o: DashboardOrder) => {
    const text = [
      `Nombre: ${o.customer_name}`,
      `DNI: ${o.customer_dni}`,
      `Tel: ${o.customer_phone}`,
      `Email: ${o.customer_email}`,
      `Dirección: ${o.address_street} ${o.address_number} ${o.address_floor_apt || ''}`.trim(),
      `Localidad: ${o.city}, ${o.province}`,
      `CP: ${o.postal_code}`,
      `Entrega: ${getDeliveryLabel(o.shipping_type)}`,
    ].join('\n');
    await navigator.clipboard.writeText(text);
    showToast('¡Datos de entrega copiados!');
  };

  const addStandardDecants = () => {
    setNewVariants((prev) => [
      ...prev,
      { label: 'Decant 5ml', price: 5000, weight_gr: 40, stock: 20 },
      { label: 'Decant 10ml', price: 10000, weight_gr: 60, stock: 15 },
    ]);
  };

  const [uploadingImage, setUploadingImage] = useState(false);

  const uploadImageFile = async (file: File): Promise<string | null> => {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Error subiendo imagen');
        return null;
      }
      if (typeof data.url !== 'string' || !data.url) {
        showToast('El servidor no devolvió la URL de la imagen');
        return null;
      }
      return data.url;
    } catch {
      showToast('Error al subir imagen');
      return null;
    }
  };

  const uploadProductImageFile = async (file: File) => {
    setUploadingImage(true);
    try {
      const url = await uploadImageFile(file);
      if (!url) return;
      setNewProduct((prev) => ({
        ...prev,
        image_url: prev.image_url ? `${prev.image_url}|${url}` : url,
      }));
      showToast('Imagen agregada correctamente');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleReplaceProductImages = async (productId: string, files: File[]) => {
    if (files.length === 0) return;
    setUploadingProductId(productId);
    try {
      const imageUrls: string[] = [];
      for (const file of files) {
        const url = await uploadImageFile(file);
        if (!url) return;
        imageUrls.push(url);
      }

      const res = await fetch('/api/admin/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: productId, image_url: imageUrls.join('|') }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Error al reemplazar las imágenes');
        return;
      }
      showToast('Imágenes reemplazadas correctamente');
      fetchProducts();
    } catch {
      showToast('Error al reemplazar las imágenes');
    } finally {
      setUploadingProductId(null);
    }
  };

  const handleProductImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadProductImageFile(file);
  };

  const handleProductImagePaste = async (
    e: React.ClipboardEvent<HTMLLabelElement>
  ) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          await uploadProductImageFile(file);
          return;
        }
      }
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newProduct, variants: newVariants }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Error al guardar producto');
        return;
      }
      setNewProduct({
        name: '',
        brand: '',
        category: 'Perfume',
        authenticity: 'original',
        notes: '',
        image_url: '',
      });
      setNewVariants([]);
      showToast('Producto creado');
      fetchProducts();
    } catch {
      showToast('Error de conexión al guardar producto');
    }
  };

  const handleUpdateVariant = async (id: string, price: number, stock: number) => {
    const res = await fetch('/api/admin/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'variant', id, price, stock }),
    });
    if (res.ok) {
      showToast('Variante actualizada');
      fetchProducts();
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const res = await fetch(`/api/admin/products?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Producto eliminado');
      fetchProducts();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      showToast('Configuración guardada');
    } else {
      const data = await res.json();
      showToast(data.error || 'No se pudo guardar la configuración');
    }
  };

  const addShippingZone = () => {
    const name = newZoneName.trim();
    if (!name || !settings) return;
    if (settings.shipping_zones?.some((zone) => zone.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      showToast('Esa localidad ya está en la lista');
      return;
    }
    const id = `zone-${Date.now()}`;
    setSettings({
      ...settings,
      shipping_zones: [
        ...(settings.shipping_zones || []),
        { id, name, price: null, latitude: null, longitude: null },
      ],
    });
    setNewZoneName('');
  };

  const handleLogout = async () => {
    await fetch('/api/admin/login', { method: 'DELETE' });
    window.location.reload();
  };

  if (selectedStore === 'tridente') {
    return (
      <TridenteAdminDashboard
        onSelectArabian={() => setSelectedStore('arabian')}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="min-h-screen bg-obsidian-950 pb-16">
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-gold-400/40 bg-obsidian-800 px-4 py-2 text-xs font-medium text-gold-300 shadow-xl">
          <Check className="h-4 w-4" />
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="border-b border-white/10 bg-obsidian-900 px-4 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-gold-400" />
            <h1 className="font-serif text-lg font-bold text-white">
              Panel Admin • Arabian Perfumes ARG
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-zinc-400">
              Tienda
              <select
                value={selectedStore}
                onChange={(event) => setSelectedStore(event.target.value as 'arabian' | 'tridente')}
                className="ml-2 rounded-lg border border-white/10 bg-obsidian-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="arabian">Arabian Parfums</option>
                <option value="tridente">Tridente Shop</option>
              </select>
            </label>
            <button
              onClick={handleEnablePush}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${pushEnabled
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'bg-gold-500 text-obsidian-950'
                }`}
            >
              {pushEnabled ? (
                <BellRing className="h-4 w-4" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
              {pushEnabled ? 'Notificaciones Activas' : 'Activar Notificaciones de Ventas'}
            </button>

            <button
              onClick={handleLogout}
              className="rounded-xl border border-white/10 p-2 text-zinc-400 hover:text-white"
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="mx-auto mt-2 max-w-6xl text-[11px] text-zinc-400">
          📱 En iPhone/iOS: tocá <strong>Compartir → Agregar a pantalla de inicio</strong> antes de activar las notificaciones.
        </p>

        {/* Tabs */}
        <div className="mx-auto mt-4 flex max-w-6xl gap-2">
          <button
            onClick={() => setTab('orders')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${tab === 'orders'
                ? 'bg-gold-500/20 text-gold-300 border border-gold-500/40'
                : 'text-zinc-400 hover:text-white'
              }`}
          >
            <ShoppingBag className="h-4 w-4" />
            Pedidos ({orders.length})
          </button>
          <button
            onClick={() => setTab('products')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${tab === 'products'
                ? 'bg-gold-500/20 text-gold-300 border border-gold-500/40'
                : 'text-zinc-400 hover:text-white'
              }`}
          >
            <Package className="h-4 w-4" />
            Productos ({products.length})
          </button>
          <button
            onClick={() => setTab('settings')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${tab === 'settings'
                ? 'bg-gold-500/20 text-gold-300 border border-gold-500/40'
                : 'text-zinc-400 hover:text-white'
              }`}
          >
            <Settings className="h-4 w-4" />
            Configuración
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6">
        {/* TAB PEDIDOS */}
        {tab === 'orders' && (
          <div className="space-y-4">
            {ordersError && (
              <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-3 text-xs text-amber-200">
                Aviso al cargar los pedidos: {ordersError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {['ALL', 'PENDING_VERIFICATION', 'PAID', 'SHIPPED', 'CANCELLED'].map(
                (st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusFilter === st
                        ? 'bg-gold-500 text-obsidian-950'
                        : 'border border-white/10 bg-obsidian-900 text-zinc-400'
                      }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>

            {orders.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-obsidian-900 p-8 text-center text-sm text-zinc-400">
                No hay pedidos para mostrar.
              </p>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-white/10 bg-obsidian-900 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <span className="text-xs font-bold text-gold-400">
                          {order.store === 'tridente'
                            ? `Tridente · Pedido #${order.order_number ?? order.sourceId.slice(0, 8).toUpperCase()}`
                            : `Arabian Parfums · Pedido #${order.order_number}`}
                        </span>
                        <h3 className="text-base font-semibold text-white">
                          {order.customer_name} • {formatARS(Number(order.total_amount))}
                        </h3>
                        <p className="text-xs text-zinc-400">
                          DNI {order.customer_dni} • {order.customer_phone} •{' '}
                          {order.customer_email}
                        </p>
                      </div>
                      <span className="rounded-full border border-gold-500/30 bg-gold-500/10 px-2.5 py-1 text-[11px] font-semibold text-gold-300">
                        {order.status}
                      </span>
                    </div>

                    {/* Items */}
                    <ul className="mt-3 space-y-1 text-xs text-zinc-300">
                      {order.items?.map((item, idx) => (
                        <li key={idx}>
                          • <strong>{item.quantity}x</strong> {item.brand ? `${item.brand} ` : ''}{item.name} —{' '}
                          <span className="text-gold-300">{item.variant_label}</span> (
                          {formatARS(item.unit_price)})
                        </li>
                      ))}
                    </ul>

                    {/* Dirección y entrega */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-obsidian-950 p-3 text-xs text-zinc-400">
                      <div>
                        <p>
                          {order.address_street} {order.address_number}{' '}
                          {order.address_floor_apt} — {order.shipping_zone_name || order.city}, {order.province} (CP{' '}
                          {order.postal_code})
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Envío:{' '}
                          {getDeliveryLabel(order.shipping_type)}{' '}
                          ({formatARS(Number(order.shipping_cost))})
                        </p>
                      </div>
                      <button
                        onClick={() => copyDeliveryData(order)}
                        className="flex items-center gap-1.5 rounded-lg border border-gold-500/40 bg-gold-500/10 px-3 py-1.5 text-xs font-semibold text-gold-300"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar datos de entrega
                      </button>
                    </div>

                    {/* Comprobante & Acciones */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {order.receipt_url ? (
                          <a
                            href={order.receipt_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-gold-400 hover:underline"
                          >
                            Ver comprobante
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span className="text-xs text-zinc-500">
                            Sin comprobante adjunto
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder="Código seguimiento"
                          value={trackingInputs[order.id] ?? order.tracking_code ?? ''}
                          onChange={(e) =>
                            setTrackingInputs({
                              ...trackingInputs,
                              [order.id]: e.target.value,
                            })
                          }
                          className="rounded-lg border border-white/10 bg-obsidian-950 px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          onClick={() => handleUpdateOrderStatus(order, 'PAID')}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Aprobar Pago
                        </button>
                        <button
                          onClick={() => handleUpdateOrderStatus(order, 'SHIPPED')}
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Marcar Enviado
                        </button>
                        <button
                          onClick={() => handleUpdateOrderStatus(order, 'CANCELLED')}
                          className="rounded-lg bg-red-600/80 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB PRODUCTOS */}
        {tab === 'products' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateProduct}
              className="rounded-2xl border border-white/10 bg-obsidian-900 p-4 space-y-3"
            >
              <h2 className="font-serif text-base font-semibold text-white">
                Nuevo producto
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  required
                  placeholder="Nombre (ej: Khamrah)"
                  value={newProduct.name}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, name: e.target.value })
                  }
                  className="rounded-xl border border-white/10 bg-obsidian-950 px-3 py-2 text-xs text-white"
                />
                <input
                  required
                  placeholder="Marca (ej: Lattafa)"
                  value={newProduct.brand}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, brand: e.target.value })
                  }
                  className="rounded-xl border border-white/10 bg-obsidian-950 px-3 py-2 text-xs text-white"
                />
                <select
                  value={newProduct.category}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, category: e.target.value })
                  }
                  className="rounded-xl border border-white/10 bg-obsidian-950 px-3 py-2 text-xs text-white"
                >
                  <option value="Perfume">Perfume</option>
                  <option value="Mini Perfume">Mini Perfume</option>
                  <option value="Decant">Decant</option>
                  <option value="Gorras">Gorras</option>
                </select>
                {newProduct.category !== 'Gorras' && (
                  <select
                    value={newProduct.authenticity}
                    onChange={(e) =>
                      setNewProduct({
                        ...newProduct,
                        authenticity: e.target.value as 'original' | 'replica',
                      })
                    }
                    className="rounded-xl border border-white/10 bg-obsidian-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="original">Original</option>
                    <option value="replica">Réplica</option>
                  </select>
                )}
                <input
                  placeholder={
                    newProduct.category === 'Gorras'
                      ? 'Detalles (ej: visera curva, bordado)'
                      : 'Notas olfativas'
                  }
                  value={newProduct.notes}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, notes: e.target.value })
                  }
                  className="rounded-xl border border-white/10 bg-obsidian-950 px-3 py-2 text-xs text-white sm:col-span-2"
                />
                <div className="flex flex-col gap-2">
                  <label
                    tabIndex={0}
                    onMouseEnter={(e) => e.currentTarget.focus()}
                    onPaste={handleProductImagePaste}
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-gold-500/40 bg-obsidian-950 px-3 py-2 text-xs text-gold-300 outline-none hover:bg-gold-500/10 focus:border-gold-400"
                  >
                    <span>
                      {uploadingImage
                        ? 'Subiendo imagen...'
                        : 'Subir o pegar imágenes (Ctrl + V)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        for (const f of files) {
                          await uploadProductImageFile(f);
                        }
                      }}
                    />
                  </label>
                  {newProduct.image_url && (
                    <div className="flex flex-wrap gap-1.5">
                      {newProduct.image_url.split('|').filter(Boolean).map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          title="Clic para quitar"
                          onClick={() => {
                            const remaining = newProduct.image_url
                              .split('|')
                              .filter((_, i) => i !== idx)
                              .join('|');
                            setNewProduct({ ...newProduct, image_url: remaining });
                          }}
                          className="group relative h-10 w-10 overflow-hidden rounded-lg border border-white/15"
                        >
                          <img src={url} alt="" className="h-full w-full object-cover" />
                          <span className="absolute inset-0 hidden items-center justify-center bg-black/70 text-[10px] text-red-400 group-hover:flex">
                            ✕
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {newProduct.category !== 'Gorras' && (
                  <button
                    type="button"
                    onClick={addStandardDecants}
                    className="flex items-center gap-1 rounded-lg border border-gold-500/40 bg-gold-500/10 px-3 py-1.5 text-xs font-medium text-gold-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar Decants estándar 5ml ($5.000) y 10ml ($10.000)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setNewVariants((prev) => [
                      ...prev,
                      {
                        label: newProduct.category === 'Gorras' ? 'Única' : '100ml Sellado',
                        price: 60000,
                        weight_gr: 500,
                        stock: 5,
                      },
                    ])
                  }
                  className="rounded-lg border border-white/15 bg-obsidian-800 px-3 py-1.5 text-xs text-zinc-300"
                >
                  {newProduct.category === 'Gorras' ? '+ Agregar variante' : '+ Frasco 100ml'}
                </button>
              </div>

              {newVariants.length > 0 && (
                <div className="space-y-2 pt-2">
                  {newVariants.map((v, idx) => (
                    <div key={idx} className="grid grid-cols-4 gap-2 text-xs">
                      <input
                        value={v.label}
                        onChange={(e) => {
                          const copy = [...newVariants];
                          copy[idx].label = e.target.value;
                          setNewVariants(copy);
                        }}
                        className="rounded-lg border border-white/10 bg-obsidian-950 px-2 py-1.5 text-white"
                      />
                      <input
                        type="number"
                        value={v.price}
                        onChange={(e) => {
                          const copy = [...newVariants];
                          copy[idx].price = Number(e.target.value);
                          setNewVariants(copy);
                        }}
                        className="rounded-lg border border-white/10 bg-obsidian-950 px-2 py-1.5 text-white"
                      />
                      <input
                        type="number"
                        value={v.weight_gr}
                        onChange={(e) => {
                          const copy = [...newVariants];
                          copy[idx].weight_gr = Number(e.target.value);
                          setNewVariants(copy);
                        }}
                        className="rounded-lg border border-white/10 bg-obsidian-950 px-2 py-1.5 text-white"
                      />
                      <input
                        type="number"
                        value={v.stock}
                        onChange={(e) => {
                          const copy = [...newVariants];
                          copy[idx].stock = Number(e.target.value);
                          setNewVariants(copy);
                        }}
                        className="rounded-lg border border-white/10 bg-obsidian-950 px-2 py-1.5 text-white"
                      />
                    </div>
                  ))}
                </div>
              )}

              <button
                type="submit"
                className="rounded-xl bg-gold-500 px-5 py-2.5 text-xs font-semibold text-obsidian-950"
              >
                Guardar Producto
              </button>
            </form>

            <div className="space-y-3">
              {products.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-white/10 bg-obsidian-900 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        defaultValue={p.brand}
                        id={`brand-${p.id}`}
                        className="w-28 rounded-lg border border-white/10 bg-obsidian-950 px-2.5 py-1 text-xs text-gold-300"
                        placeholder="Marca"
                      />
                      <input
                        defaultValue={p.name}
                        id={`name-${p.id}`}
                        className="w-44 rounded-lg border border-white/10 bg-obsidian-950 px-2.5 py-1 text-xs font-semibold text-white"
                        placeholder="Nombre"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const brandEl = document.getElementById(`brand-${p.id}`) as HTMLInputElement;
                          const nameEl = document.getElementById(`name-${p.id}`) as HTMLInputElement;
                          try {
                            const res = await fetch('/api/admin/products', {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                id: p.id,
                                brand: brandEl?.value ?? p.brand,
                                name: nameEl?.value ?? p.name,
                                category: (
                                  document.getElementById(`category-${p.id}`) as HTMLSelectElement
                                )?.value ?? p.category,
                                authenticity: (
                                  document.getElementById(`authenticity-${p.id}`) as HTMLSelectElement
                                )?.value ?? p.authenticity ?? 'original',
                              }),
                            });
                            const data = await res.json();
                            if (!res.ok) {
                              showToast(data.error || 'Error al actualizar producto');
                              return;
                            }
                            showToast('Producto actualizado');
                            fetchProducts();
                          } catch {
                            showToast('Error de conexión al actualizar producto');
                          }
                        }}
                        className="rounded-lg bg-gold-500/20 px-2.5 py-1 text-[11px] font-semibold text-gold-300 hover:bg-gold-500/30"
                      >
                        Guardar
                      </button>
                      {p.category !== 'Gorras' && (
                        <select
                          id={`authenticity-${p.id}`}
                          defaultValue={p.authenticity || 'original'}
                          aria-label={`Autenticidad de ${p.name}`}
                          className="rounded-lg border border-white/10 bg-obsidian-950 px-2.5 py-1 text-xs text-zinc-200"
                        >
                          <option value="original">Original</option>
                          <option value="replica">Réplica</option>
                        </select>
                      )}
                    </div>
                    <button
                      onClick={() => handleDeleteProduct(p.id)}
                      className="text-zinc-500 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(p.image_url || '').split('|').filter(Boolean).map((url, index) => (
                        <img
                          key={`${p.id}-${index}`}
                          src={url}
                          alt={`Imagen ${index + 1} de ${p.name}`}
                          className="h-12 w-12 rounded-lg border border-white/15 object-cover"
                        />
                      ))}
                    </div>
                    <label className="cursor-pointer rounded-lg border border-dashed border-gold-500/40 px-3 py-2 text-xs text-gold-300 hover:bg-gold-500/10">
                      {uploadingProductId === p.id ? 'Subiendo imágenes...' : 'Reemplazar imágenes'}
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingProductId !== null}
                        aria-label={`Reemplazar imágenes de ${p.name}`}
                        className="hidden"
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          e.target.value = '';
                          handleReplaceProductImages(p.id, files);
                        }}
                      />
                    </label>
                    <span className="text-[10px] text-zinc-500">
                      Las imágenes seleccionadas reemplazarán las actuales.
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    {p.product_variants?.map((v) => (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-obsidian-950 px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-zinc-200">{v.label}</span>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1 text-zinc-400">
                            <span>$</span>
                            <input
                              type="number"
                              defaultValue={Number(v.price)}
                              id={`price-${v.id}`}
                              className="w-24 rounded border border-white/10 bg-obsidian-900 px-2 py-1 text-xs text-white"
                            />
                          </label>
                          <label className="flex items-center gap-1 text-zinc-400">
                            <span>Stock:</span>
                            <input
                              type="number"
                              defaultValue={v.stock}
                              id={`stock-${v.id}`}
                              className="w-16 rounded border border-white/10 bg-obsidian-900 px-2 py-1 text-xs text-white"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const priceEl = document.getElementById(`price-${v.id}`) as HTMLInputElement;
                              const stockEl = document.getElementById(`stock-${v.id}`) as HTMLInputElement;
                              handleUpdateVariant(
                                v.id,
                                Number(priceEl?.value ?? v.price),
                                Number(stockEl?.value ?? v.stock)
                              );
                            }}
                            className="rounded bg-gold-500 px-2.5 py-1 text-[11px] font-semibold text-obsidian-950"
                          >
                            Guardar
                          </button>
                          <select
                            id={`category-${p.id}`}
                            defaultValue={p.category}
                            aria-label={`Categoría de ${p.name}`}
                            className="rounded-lg border border-white/10 bg-obsidian-950 px-2.5 py-1 text-xs text-zinc-200"
                          >
                            <option value="Perfume">Perfume</option>
                            <option value="Mini Perfume">Mini Perfume</option>
                            <option value="Decant">Decant</option>
                            <option value="Gorras">Gorras</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB CONFIGURACIÓN */}
        {tab === 'settings' && settings && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-xl space-y-4 rounded-2xl border border-white/10 bg-obsidian-900 p-5"
          >
            <h2 className="font-serif text-lg font-semibold text-white">
              Datos de transferencia y entregas
            </h2>
            <div className="grid grid-cols-1 gap-3 text-xs">
              <label className="block">
                <span className="text-zinc-400">Nombre de la tienda</span>
                <input
                  value={settings.store_name}
                  onChange={(e) =>
                    setSettings({ ...settings, store_name: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-obsidian-950 px-3 py-2 text-white"
                />
              </label>
              <label className="block">
                <span className="text-zinc-400">Alias Mercado Pago / Banco</span>
                <input
                  value={settings.alias_mp}
                  onChange={(e) =>
                    setSettings({ ...settings, alias_mp: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-obsidian-950 px-3 py-2 text-white"
                />
              </label>
              <label className="block">
                <span className="text-zinc-400">CBU / CVU</span>
                <input
                  value={settings.cbu_cvu}
                  onChange={(e) =>
                    setSettings({ ...settings, cbu_cvu: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-obsidian-950 px-3 py-2 text-white"
                />
              </label>
              <label className="block">
                <span className="text-zinc-400">Titular de la cuenta</span>
                <input
                  value={settings.account_holder}
                  onChange={(e) =>
                    setSettings({ ...settings, account_holder: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-obsidian-950 px-3 py-2 text-white"
                />
              </label>
            </div>
            <section className="space-y-3 rounded-xl border border-white/10 bg-obsidian-950/70 p-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Tarifas fijas por localidad</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                  Cargá el precio y las coordenadas del centro de la localidad. Las zonas nuevas necesitan latitud y longitud para aparecer en el mapa.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addShippingZone();
                    }
                  }}
                  placeholder="Agregar localidad o zona"
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-obsidian-900 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={addShippingZone}
                  className="rounded-lg border border-gold-500/40 px-3 py-2 text-xs font-medium text-gold-300"
                >
                  Agregar zona
                </button>
              </div>
              <input
                type="search"
                value={zoneSearch}
                onChange={(e) => setZoneSearch(e.target.value)}
                placeholder="Buscar localidad o municipio..."
                aria-label="Buscar zona de envío"
                className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3 py-2 text-xs text-white"
              />
              <p className="text-[10px] text-zinc-500">
                Mostrando {filteredShippingZones.length} de {settings.shipping_zones?.length || 0} zonas.
              </p>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {filteredShippingZones.map((zone) => (
                  <div key={zone.id} className="space-y-2 rounded-lg border border-white/5 bg-obsidian-950/60 p-2">
                    <div className="grid grid-cols-[minmax(0,1fr)_112px_32px] items-center gap-2">
                      <input
                        value={zone.name}
                        aria-label={`Localidad ${getShippingZoneLabel(zone)}`}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            shipping_zones: settings.shipping_zones?.map((item) =>
                              item.id === zone.id ? { ...item, name: e.target.value } : item
                            ),
                          })
                        }
                        className="min-w-0 rounded-lg border border-white/10 bg-obsidian-900 px-2.5 py-2 text-xs text-white"
                      />
                      <label className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">$</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={zone.price ?? ''}
                          placeholder="Pendiente"
                          aria-label={`Tarifa de ${zone.name}`}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              shipping_zones: settings.shipping_zones?.map((item) =>
                                item.id === zone.id
                                  ? { ...item, price: e.target.value === '' ? null : Number(e.target.value) }
                                  : item
                              ),
                            })
                          }
                          className="w-full rounded-lg border border-white/10 bg-obsidian-900 py-2 pl-6 pr-2 text-xs text-white"
                        />
                      </label>
                      <button
                        type="button"
                        title={`Quitar ${zone.name}`}
                        onClick={() =>
                          setSettings({
                            ...settings,
                            shipping_zones: settings.shipping_zones?.filter((item) => item.id !== zone.id),
                          })
                        }
                        className="rounded-lg p-2 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {zone.municipality && (
                      <p className="text-[10px] text-zinc-500">
                        Partido: {zone.municipality}
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="any"
                        min="-90"
                        max="90"
                        value={zone.latitude ?? ''}
                        placeholder="Latitud"
                        aria-label={`Latitud de ${zone.name}`}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            shipping_zones: settings.shipping_zones?.map((item) =>
                              item.id === zone.id
                                ? { ...item, latitude: e.target.value === '' ? null : Number(e.target.value) }
                                : item
                            ),
                          })
                        }
                        className="min-w-0 rounded-lg border border-white/10 bg-obsidian-900 px-2.5 py-1.5 text-[11px] text-zinc-300"
                      />
                      <input
                        type="number"
                        step="any"
                        min="-180"
                        max="180"
                        value={zone.longitude ?? ''}
                        placeholder="Longitud"
                        aria-label={`Longitud de ${zone.name}`}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            shipping_zones: settings.shipping_zones?.map((item) =>
                              item.id === zone.id
                                ? { ...item, longitude: e.target.value === '' ? null : Number(e.target.value) }
                                : item
                            ),
                          })
                        }
                        className="min-w-0 rounded-lg border border-white/10 bg-obsidian-900 px-2.5 py-1.5 text-[11px] text-zinc-300"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <button
              type="submit"
              className="rounded-xl bg-gold-500 px-5 py-2.5 text-xs font-semibold text-obsidian-950"
            >
              Guardar Configuración
            </button>
          </form>
        )}
      </main>
    </div>
  );
}

