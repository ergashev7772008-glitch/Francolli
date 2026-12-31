import type { Product, StoreSettings } from '../src/types.js';

type Store = { products: Product[]; settings: StoreSettings };

export class CheckoutError extends Error {}

function field(value: unknown, max: number, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max)
    throw new CheckoutError('details');
  return value.trim();
}

// Only the catalog determines what is being sold and at what price.
export function quote(input: Record<string, unknown>, store: Store) {
  if (!Array.isArray(input.items) || !input.items.length || input.items.length > 50)
    throw new CheckoutError('items');
  const seen = new Set<string>();
  const items = input.items.map(line => {
    const product = store.products.find(p => p.id === line?.productId);
    if (!product || product.isVisible === false || product.inStock === false ||
        !Number.isSafeInteger(product.price) || product.price <= 0 ||
        !product.sizes.includes(line.size) || !Number.isInteger(line.quantity) ||
        line.quantity < 1 || line.quantity > 20)
      throw new CheckoutError('items');
    const color = product.colors.find(c => c.nameUz === line.colorName || c.nameRu === line.colorName);
    const key = JSON.stringify([product.id, line.size, color?.nameUz]);
    if (!color || seen.has(key)) throw new CheckoutError('items');
    seen.add(key);
    return {
      productId: product.id, productName: product.nameUz, size: line.size as string,
      colorName: color.nameUz, colorHex: color.hex, quantity: line.quantity as number,
      unitPrice: product.price,
    };
  });
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const { freeDeliveryThreshold, standardDeliveryFee } = store.settings;
  const deliveryFee = subtotal >= freeDeliveryThreshold ? 0 : standardDeliveryFee;
  const totalAmount = subtotal + deliveryFee;
  if (!Number.isSafeInteger(deliveryFee) || deliveryFee < 0 ||
      !Number.isSafeInteger(totalAmount * 100) || totalAmount !== input.totalAmount)
    throw new CheckoutError('price');
  const customerPhone = field(input.customerPhone, 24);
  if (!/^\+?[\d() -]+$/.test(customerPhone) || customerPhone.replace(/\D/g, '').length < 9)
    throw new CheckoutError('details');
  const { deliveryLat, deliveryLng } = input;
  return {
    customerName: field(input.customerName, 80, 2), customerPhone,
    city: field(input.city, 60), address: field(input.address, 180, 4),
    note: field(input.note ?? '', 240, 0),
    ...(typeof deliveryLat === 'number' && typeof deliveryLng === 'number' &&
        Math.abs(deliveryLat) <= 90 && Math.abs(deliveryLng) <= 180 ? { deliveryLat, deliveryLng } : {}),
    items, subtotal, deliveryFee, totalAmount,
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
  };
}
