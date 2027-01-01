export type CategoryKey =
  | 'all'
  | 'new'
  | 'clothing'
  | 'footwear'
  | 'accessories';

export type GarmentIllustrationType =
  | 'overcoat'
  | 'hoodie'
  | 'jeans'
  | 'sneakers'
  | 'shirt'
  | 'knit'
  | 'jogger'
  | 'blazer'
  | 'polo'
  | 'boots'
  | 'loafers'
  | 'belt'
  | 'watch'
  | 'scarf'
  | 'cap'
  | 'bag';

export interface ProductColor {
  nameUz: string;
  nameRu: string;
  hex: string;
  image?: string;
}

export interface Product {
  id: string;
  sku: string;
  nameUz: string;
  nameRu: string;
  category: Exclude<CategoryKey, 'all' | 'new'>;
  categoryLabelUz: string;
  categoryLabelRu: string;
  isNewCollection: boolean;
  price: number;
  oldPrice?: number;
  tagUz?: string;
  tagRu?: string;
  image?: string;
  illustrationType?: GarmentIllustrationType;
  sizes: string[];
  colors: ProductColor[];
  fabricUz: string;
  fabricRu: string;
  descriptionUz: string;
  descriptionRu: string;
  fitUz: string;
  fitRu: string;
  isVisible?: boolean;
  inStock?: boolean;
}

export interface CategoryCardConfig {
  key: Exclude<CategoryKey, 'all'>;
  titleUz: string;
  titleRu: string;
  subtitleUz: string;
  subtitleRu: string;
  image: string;
  isVisible: boolean;
}

export interface StoreSettings {
  brand: string;
  phone: string;
  telHref: string;
  branchNameUz: string;
  branchNameRu: string;
  districtUz: string;
  districtRu: string;
  addressUz: string;
  addressRu: string;
  hoursUz: string;
  hoursRu: string;
  mapUrl: string;
  lat: number;
  lon: number;
  freeDeliveryThreshold: number;
  standardDeliveryFee: number;
}

export interface CartItem {
  key: string;
  productId: string;
  productName: string;
  unitPrice: number;
  size: string;
  colorName: string;
  colorHex: string;
  quantity: number;
  image?: string;
  illustrationType?: GarmentIllustrationType;
  isPrimaryPhotoColor?: boolean;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'shipping'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'cash' | 'payme' | 'click' | 'card';

export interface OrderItemRecord {
  id?: string;
  orderId?: string;
  productId: string;
  productName: string;
  size: string;
  colorName: string;
  colorHex?: string;
  unitPrice: number;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  city: string;
  address: string;
  deliveryLat?: number;
  deliveryLng?: number;
  paymentMethod: PaymentMethod;
  receiptState?: 'awaiting' | 'checking' | 'review';
  note?: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  itemCount: number;
  status: OrderStatus;
  items?: OrderItemRecord[];
  createdAt?: string | { toDate?: () => Date } | null;
  updatedAt?: string | { toDate?: () => Date } | null;
}

export interface StoreBranch {
  id: string;
  nameUz: string;
  nameRu: string;
  addressUz: string;
  addressRu: string;
  hoursUz: string;
  hoursRu: string;
  phone: string;
  telHref: string;
  districtUz: string;
  districtRu: string;
  mapUrl: string;
  lat: number;
  lon: number;
}
