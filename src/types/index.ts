export type ProductCategory = 'Perfume' | 'Mini Perfume' | 'Decant' | 'Gorras';

export interface ProductVariant {
  id: string;
  product_id: string;
  label: string;
  price: number;
  weight_gr: number;
  stock: number;
  active: boolean;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  description: string;
  notes: string;
  category: ProductCategory;
  authenticity?: 'original' | 'replica';
  image_url: string;
  active: boolean;
  created_at: string;
  product_variants: ProductVariant[];
}

export interface ShippingZone {
  id: string;
  name: string;
  price: number | null;
  municipality?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface StoreSettings {
  id: number;
  store_name: string;
  alias_mp: string;
  cbu_cvu: string;
  account_holder: string;
  shipping_zones?: ShippingZone[];
}

export interface CartItem {
  product_id: string;
  variant_id: string;
  name: string;
  brand: string;
  variant_label: string;
  image_url: string;
  quantity: number;
  unit_price: number;
  weight_gr: number;
}

export type ShippingType = 'pilot' | 'pickup' | 'branch' | 'home';

export interface ShippingQuoteOption {
  type: ShippingType;
  price: number;
}

export type OrderStatus =
  | 'PENDING_VERIFICATION'
  | 'PAID'
  | 'SHIPPED'
  | 'CANCELLED';

export interface Order {
  id: string;
  order_number: number;
  customer_name: string;
  customer_dni: string;
  customer_phone: string;
  customer_email: string;
  address_street: string;
  address_number: string;
  address_floor_apt: string;
  city: string;
  province: string;
  postal_code: string;
  shipping_type: ShippingType;
  shipping_zone_id?: string | null;
  shipping_zone_name?: string | null;
  shipping_cost: number;
  subtotal: number;
  total_amount: number;
  items: CartItem[];
  receipt_url: string | null;
  status: OrderStatus;
  tracking_code: string | null;
  created_at: string;
}

