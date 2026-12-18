import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import {
  DEFAULT_CATEGORY_CARDS,
  DEFAULT_STORE_SETTINGS,
  PRODUCTS,
} from './src/data/catalog.ts';
import type {
  CategoryCardConfig,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductColor,
  StoreSettings,
} from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_STATE_FILE = path.join(DATA_DIR, 'store-state.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');

interface StoreState {
  version: number;
  products: Product[];
  categories: CategoryCardConfig[];
  settings: StoreSettings;
}

interface AdminAuthRecord {
  salt: string;
  hash: string;
  claimedAt: string;
}

const SESSION_SECRET =
  (process.env.ADMIN_SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

const VALID_CATEGORIES = ['clothing', 'footwear', 'accessories'] as const;
const VALID_ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'shipping',
  'delivered',
  'cancelled',
];
const VALID_PAYMENT_METHODS: PaymentMethod[] = ['cash', 'payme', 'click', 'card'];
const VALID_ILLUSTRATIONS = [
  'overcoat',
  'hoodie',
  'jeans',
  'sneakers',
  'shirt',
  'knit',
  'jogger',
  'blazer',
  'polo',
  'boots',
  'loafers',
  'belt',
  'watch',
  'scarf',
  'cap',
  'bag',
] as const;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown): void {
  ensureDataDir();
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function getInitialStoreState(): StoreState {
  const existing = readJsonFile<StoreState | null>(STORE_STATE_FILE, null);
  if (
    existing &&
    Array.isArray(existing.products) &&
    Array.isArray(existing.categories) &&
    existing.settings
  ) {
    return existing;
  }
  const initial: StoreState = {
    version: Date.now(),
    products: PRODUCTS,
    categories: DEFAULT_CATEGORY_CARDS,
    settings: DEFAULT_STORE_SETTINGS,
  };
  writeJsonFile(STORE_STATE_FILE, initial);
  return initial;
}

let storeState: StoreState = getInitialStoreState();
let ordersList: OrderRecord[] = readJsonFile<OrderRecord[]>(ORDERS_FILE, []);

const sseClients = new Set<express.Response>();
const loginFailures = new Map<string, { count: number; resetAt: number }>();

function broadcastStoreUpdate(): void {
  const payload = JSON.stringify(storeState);
  for (const res of sseClients) {
    try {
      res.write(`event: store-update\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function getAuthMode(): 'env' | 'claimed' | 'claim' {
  if (getEnvPasscode().length > 0) return 'env';
  if (fs.existsSync(ADMIN_AUTH_FILE)) return 'claimed';
  return 'claim';
}

function signAdminToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: expiresAt })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminToken(authHeader?: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { role?: string; exp?: number };
    return (
      decoded.role === 'admin' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function verifyPasscode(candidate: string): boolean {
  const envCode = getEnvPasscode();
  if (envCode.length > 0) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envCode).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const saved = readJsonFile<AdminAuthRecord | null>(ADMIN_AUTH_FILE, null);
  if (!saved || !saved.salt || !saved.hash) return false;
  try {
    const derived = crypto.scryptSync(candidate, saved.salt, 64);
    const stored = Buffer.from(saved.hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function isSafeUrl(url: string, allowRelative = true): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeColorHex(hex: string): string {
  return /^#[0-9A-Fa-f]{6}$/.test(hex.trim()) ? hex.trim() : '#141413';
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function normalizeTelHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return 'tel:+998770000022';
  return `tel:${digits.startsWith('+') ? digits : `+${digits}`}`;
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  next();
}

function parseProductInput(
  body: Record<string, unknown>,
  existing?: Product
): Product | { error: string } {
  const nameUz = sanitizeText(body.nameUz, 100);
  const nameRu = sanitizeText(body.nameRu, 100) || nameUz;
  const sku =
    sanitizeText(body.sku, 24).toUpperCase() ||
    existing?.sku ||
    `FRC-${Date.now().toString().slice(-4)}`;

  if (nameUz.length < 2) {
    return { error: 'Mahsulot nomi kamida 2 ta belgidan iborat bo‘lishi kerak.' };
  }

  const rawCat = String(body.category || existing?.category || 'clothing');
  const category = (
    VALID_CATEGORIES.includes(rawCat as (typeof VALID_CATEGORIES)[number])
      ? rawCat
      : 'clothing'
  ) as Product['category'];

  const categoryLabels: Record<Product['category'], { uz: string; ru: string }> = {
    clothing: { uz: 'Kiyimlar', ru: 'Одежда' },
    footwear: { uz: 'Oyoq kiyimlar', ru: 'Обувь' },
    accessories: { uz: 'Aksessuarlar', ru: 'Аксессуары' },
  };

  const price = Math.round(Number(body.price));
  if (!Number.isFinite(price) || price <= 0 || price > 200000000) {
    return { error: 'Narx noto‘g‘ri kiritildi.' };
  }

  const rawOldPrice =
    body.oldPrice === undefined || body.oldPrice === null || body.oldPrice === ''
      ? undefined
      : Math.round(Number(body.oldPrice));
  const oldPrice =
    rawOldPrice && Number.isFinite(rawOldPrice) && rawOldPrice > price
      ? rawOldPrice
      : undefined;

  const isNewCollection = Boolean(body.isNewCollection);
  const isVisible =
    body.isVisible === undefined ? true : Boolean(body.isVisible);
  const inStock = body.inStock === undefined ? true : Boolean(body.inStock);

  const rawSizes = Array.isArray(body.sizes)
    ? body.sizes
    : typeof body.sizes === 'string'
      ? body.sizes.split(',')
      : existing?.sizes || ['M', 'L', 'XL'];

  const sizes = rawSizes
    .map((s) => sanitizeText(String(s), 16))
    .filter(Boolean)
    .slice(0, 12);
  if (sizes.length === 0) {
    return { error: 'Kamida bitta o‘lcham kiriting.' };
  }

  const rawColors = Array.isArray(body.colors)
    ? body.colors
    : existing?.colors || [
        { nameUz: 'Qora', nameRu: 'Чёрный', hex: '#171717' },
      ];
  const colors: ProductColor[] = rawColors
    .map((c) => {
      const obj = (c || {}) as Record<string, unknown>;
      const cUz = sanitizeText(obj.nameUz, 40) || 'Qora';
      const cRu = sanitizeText(obj.nameRu, 40) || cUz;
      const hex = sanitizeColorHex(String(obj.hex || '#171717'));
      return { nameUz: cUz, nameRu: cRu, hex };
    })
    .slice(0, 8);
  if (colors.length === 0) {
    colors.push({ nameUz: 'Qora', nameRu: 'Чёрный', hex: '#171717' });
  }

  const rawIllustration = String(
    body.illustrationType || existing?.illustrationType || 'shirt'
  );
  const illustrationType = (
    VALID_ILLUSTRATIONS.includes(
      rawIllustration as (typeof VALID_ILLUSTRATIONS)[number]
    )
      ? rawIllustration
      : 'shirt'
  ) as Product['illustrationType'];

  const rawImage = sanitizeText(body.image, 500);
  const image = rawImage && isSafeUrl(rawImage, true) ? rawImage : undefined;

  const id =
    existing?.id ||
    `${nameUz
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'product'}-${Date.now().toString().slice(-5)}`;

  const tagUz = isNewCollection
    ? sanitizeText(body.tagUz, 40) || 'Yangi kolleksiya'
    : sanitizeText(body.tagUz, 40) || undefined;
  const tagRu = isNewCollection
    ? sanitizeText(body.tagRu, 40) || 'Новая коллекция'
    : sanitizeText(body.tagRu, 40) || undefined;

  return {
    id,
    sku,
    nameUz,
    nameRu,
    category,
    categoryLabelUz: categoryLabels[category].uz,
    categoryLabelRu: categoryLabels[category].ru,
    isNewCollection,
    price,
    oldPrice,
    tagUz,
    tagRu,
    image,
    illustrationType,
    sizes,
    colors,
    fabricUz: sanitizeText(body.fabricUz, 140) || '100% tabiiy mato',
    fabricRu: sanitizeText(body.fabricRu, 140) || '100% натуральный материал',
    fitUz: sanitizeText(body.fitUz, 80) || 'Regular Fit',
    fitRu: sanitizeText(body.fitRu, 80) || 'Regular Fit',
    descriptionUz:
      sanitizeText(body.descriptionUz, 400) ||
      'FRANCOLLI erkaklar kolleksiyasi uchun tayyorlangan zamonaviy model.',
    descriptionRu:
      sanitizeText(body.descriptionRu, 400) ||
      'Современная модель из мужской коллекции FRANCOLLI.',
    isVisible,
    inStock,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  const photoDirectory = path.join(DATA_DIR, 'product-images');
  app.use('/api/product-images', (_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  }, express.static(photoDirectory, { index: false, immutable: true, maxAge: '1y', fallthrough: false }));

  app.post('/api/admin/product-images', requireAdminAuth,
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '4mb' }),
    (req, res) => {
      const bytes = req.body;
      let extension: string | undefined;
      if (Buffer.isBuffer(bytes)) {
        if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) extension = 'jpg';
        if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) extension = 'png';
        if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') extension = 'webp';
      }
      if (!extension) {
        res.status(415).json({ error: 'JPG, PNG yoki WebP rasm tanlang.' });
        return;
      }
      const name = crypto.createHash('sha256').update(bytes).digest('hex') + '.' + extension;
      fs.mkdirSync(photoDirectory, { recursive: true });
      const destination = path.join(photoDirectory, name);
      if (!fs.existsSync(destination)) {
        const temp = destination + '.' + crypto.randomUUID() + '.tmp';
        fs.writeFileSync(temp, bytes);
        fs.renameSync(temp, destination);
      }
      res.status(201).json({ image: '/api/product-images/' + name });
    });

  // Public Store API
  const editionPath=path.join(DATA_DIR,'atelier.json')
  let entries=readJsonFile<Record<string,Record<string,string>>>(editionPath,{})
  app.get('/api/atelier',(_req,res)=>{
    const tally=new Map<string,number>()
    for(const order of ordersList) if(order.status==='delivered')
      for(const item of order.items||[]) tally.set(item.productId,(tally.get(item.productId)||0)+item.quantity)
    res.json({entries,top:[...tally].sort((a,b)=>b[1]-a[1]).map(([id])=>id)})
  })
  app.put('/api/admin/atelier',requireAdminAuth,(req,res)=>{
    const {id,entry}=req.body||{}
    if(!storeState.products.some(p=>p.id===id)||!entry){res.sendStatus(400);return}
    const clean:Record<string,string>={}
    for(const k of ['story','guide','review','photos','video']){
      const value=String(entry[k]||'').trim()
      if(!value)continue
      if(value.length>(k==='photos'?7000:1000)){res.sendStatus(400);return}
      if(k==='photos'||k==='video'){
        const links=value.split(/\s+/)
        if(links.length>(k==='photos'?7:1)||links.some(link=>!/^https:\/\//i.test(link)||!URL.canParse(link))){res.sendStatus(400);return}
      }
      clean[k]=value
    }
    const updated={...entries,[id]:clean}
    writeJsonFile(editionPath,updated);entries=updated;res.json({ok:true})
  })
  app.get('/api/store', (_req, res) => {
    res.json(storeState);
  });

  // Real-time Server-Sent Events stream for instant storefront updates
  app.get('/api/store/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: store-update\ndata: ${JSON.stringify(storeState)}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Public guest order endpoint (stores copy for Admin Panel; returns no PII)
  app.post('/api/orders', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const orderNumber =
      sanitizeText(body.orderNumber, 24) ||
      `FRC-${Date.now().toString().slice(-6)}`;
    const customerName = sanitizeText(body.customerName, 80);
    const customerPhone = sanitizeText(body.customerPhone, 24);
    const city = sanitizeText(body.city, 60);
    const address = sanitizeText(body.address, 180);
    const note = sanitizeText(body.note, 240);
    const rawLat =
      body.deliveryLat === undefined || body.deliveryLat === null
        ? undefined
        : Number(body.deliveryLat);
    const rawLng =
      body.deliveryLng === undefined || body.deliveryLng === null
        ? undefined
        : Number(body.deliveryLng);
    const deliveryLat =
      rawLat !== undefined && Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90
        ? Number(rawLat.toFixed(6))
        : undefined;
    const deliveryLng =
      rawLng !== undefined && Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180
        ? Number(rawLng.toFixed(6))
        : undefined;
    const paymentMethod = VALID_PAYMENT_METHODS.includes(
      body.paymentMethod as PaymentMethod
    )
      ? (body.paymentMethod as PaymentMethod)
      : 'cash';

    if (
      customerName.length < 2 ||
      customerPhone.replace(/\D/g, '').length < 9 ||
      address.length < 4
    ) {
      res.status(400).json({ error: 'Invalid order details' });
      return;
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items: OrderItemRecord[] = rawItems
      .slice(0, 50)
      .map((item) => {
        const obj = (item || {}) as Record<string, unknown>;
        return {
          productId: sanitizeText(obj.productId, 64) || 'item',
          productName: sanitizeText(obj.productName, 100) || 'Mahsulot',
          size: sanitizeText(obj.size, 16) || 'M',
          colorName: sanitizeText(obj.colorName, 40) || 'Standard',
          colorHex: sanitizeColorHex(String(obj.colorHex || '#141413')),
          unitPrice: Math.max(0, Math.round(Number(obj.unitPrice) || 0)),
          quantity: Math.min(50, Math.max(1, Math.round(Number(obj.quantity) || 1))),
        };
      });

    if (items.length === 0) {
      res.status(400).json({ error: 'Order must contain at least one item' });
      return;
    }

    if(rawItems.length>50||items.some(item=>{
      const p=storeState.products.find(p=>p.id===item.productId)
      return !p||p.isVisible===false||p.inStock===false||!p.sizes.includes(item.size)||item.unitPrice!==p.price||!Number.isInteger(item.quantity)
    })){res.status(409).json({error:'Refresh cart'});return}
    const pickup=body.fulfillment==='pickup'
    const subtotal = items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const deliveryFee =
      pickup || subtotal >= storeState.settings.freeDeliveryThreshold
        ? 0
        : storeState.settings.standardDeliveryFee;
    const totalAmount = subtotal + deliveryFee;

    const now = new Date().toISOString();
    const record: OrderRecord = {
      id: `ord_${crypto.randomUUID().slice(0, 8)}`,
      orderNumber,
      customerName,
      customerPhone,
      city: pickup?'Do‘kondan olib ketish':city || storeState.settings.districtUz,
      address: pickup?storeState.settings.addressUz:address,
      ...(deliveryLat !== undefined && deliveryLng !== undefined
        ? { deliveryLat, deliveryLng }
        : {}),
      paymentMethod,
      ...(note ? { note } : {}),
      subtotal,
      deliveryFee,
      totalAmount,
      itemCount,
      status: 'pending',
      items,
      createdAt: now,
      updatedAt: now,
    };

    ordersList = [record, ...ordersList].slice(0, 500);
    writeJsonFile(ORDERS_FILE, ordersList);

    res.status(201).json({
      ok: true,
      id: record.id,
      orderNumber: record.orderNumber,
      totalAmount: record.totalAmount,
      itemCount: record.itemCount,
      status: record.status,
    });
  });

  // Server-side Reverse Geocoding proxy (avoids browser CORS limits on Geocoding REST API)
  app.get('/api/geocode/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const langCode = req.query.lang === 'ru' ? 'ru' : 'uz';

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: 'Invalid coordinates' });
      return;
    }

    const apiKey = (
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();

    if (!apiKey) {
      res.json({ formattedAddress: '' });
      return;
    }

    try {
      const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
      url.searchParams.set('location.latitude', String(lat));
      url.searchParams.set('location.longitude', String(lng));
      url.searchParams.set('languageCode', langCode);
      url.searchParams.set('regionCode', 'UZ');

      const upstream = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      const payload = (await upstream.json().catch(() => ({}))) as {
        results?: Array<{ formattedAddress?: string; placeId?: string }>;
        error?: { status?: string };
      };

      if (
        upstream.status === 429 ||
        payload.error?.status === 'RESOURCE_EXHAUSTED'
      ) {
        res.status(429).json({ error: payload.error || { status: 'RESOURCE_EXHAUSTED' } });
        return;
      }

      if (!upstream.ok) {
        res.json({ formattedAddress: '' });
        return;
      }

      const first = payload.results?.[0];
      res.json({
        formattedAddress: first?.formattedAddress || '',
        placeId: first?.placeId || '',
      });
    } catch {
      res.json({ formattedAddress: '' });
    }
  });

  // Admin Auth Status & Login
  app.get('/api/admin/status', (req, res) => {
    res.json({
      mode: getAuthMode(),
      authenticated: verifyAdminToken(req.headers.authorization),
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    if (getAuthMode() !== 'claim') {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }
    const passcode = sanitizeText(
      (req.body as Record<string, unknown>)?.passcode,
      64
    );
    if (passcode.length < 4) {
      res.status(400).json({ error: 'Kod kamida 4 ta belgidan iborat bo‘lsin.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
    const authRecord: AdminAuthRecord = {
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    writeJsonFile(ADMIN_AUTH_FILE, authRecord);
    const session = signAdminToken();
    res.json({ ok: true, ...session });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'local';
    const now = Date.now();
    const record = loginFailures.get(ip);
    if (record && record.resetAt > now && record.count >= 12) {
      res.status(429).json({
        error: 'Juda ko‘p noto‘g‘ri urinish. Bir necha daqiqadan so‘ng urining.',
      });
      return;
    }

    if (getAuthMode() === 'claim') {
      res.status(409).json({ error: 'Admin kodi hali o‘rnatilmagan.' });
      return;
    }

    const passcode = sanitizeText(
      (req.body as Record<string, unknown>)?.passcode,
      64
    );
    if (!passcode || !verifyPasscode(passcode)) {
      const nextCount = record && record.resetAt > now ? record.count + 1 : 1;
      loginFailures.set(ip, { count: nextCount, resetAt: now + 10 * 60 * 1000 });
      res.status(401).json({ error: 'Noto‘g‘ri admin kodi.' });
      return;
    }

    loginFailures.delete(ip);
    const session = signAdminToken();
    res.json({ ok: true, ...session });
  });

  // Protected Admin Routes
  app.get('/api/admin/dashboard', requireAdminAuth, (_req, res) => {
    res.set('Cache-Control', 'private, no-store').json({
      store: storeState,
      orders: ordersList,
    });
  });

  app.post('/api/admin/products', requireAdminAuth, (req, res) => {
    const parsed = parseProductInput((req.body || {}) as Record<string, unknown>);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    storeState = {
      ...storeState,
      version: Date.now(),
      products: [parsed, ...storeState.products],
    };
    writeJsonFile(STORE_STATE_FILE, storeState);
    broadcastStoreUpdate();
    res.status(201).json({ product: parsed, store: storeState });
  });

  app.put('/api/admin/products/:id', requireAdminAuth, (req, res) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = storeState.products.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Mahsulot topilmadi.' });
      return;
    }
    const parsed = parseProductInput(
      (req.body || {}) as Record<string, unknown>,
      existing
    );
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    storeState = {
      ...storeState,
      version: Date.now(),
      products: storeState.products.map((p) => (p.id === id ? parsed : p)),
    };
    writeJsonFile(STORE_STATE_FILE, storeState);
    broadcastStoreUpdate();
    res.json({ product: parsed, store: storeState });
  });

  app.delete('/api/admin/products/:id', requireAdminAuth, (req, res) => {
    const id = sanitizeText(req.params.id, 80);
    const exists = storeState.products.some((p) => p.id === id);
    if (!exists) {
      res.status(404).json({ error: 'Mahsulot topilmadi.' });
      return;
    }
    storeState = {
      ...storeState,
      version: Date.now(),
      products: storeState.products.filter((p) => p.id !== id),
    };
    writeJsonFile(STORE_STATE_FILE, storeState);
    broadcastStoreUpdate();
    res.json({ ok: true, store: storeState });
  });

  app.put('/api/admin/categories/:key', requireAdminAuth, (req, res) => {
    const key = sanitizeText(req.params.key, 32);
    const existing = storeState.categories.find((c) => c.key === key);
    if (!existing) {
      res.status(404).json({ error: 'Bo‘lim topilmadi.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const rawImage = sanitizeText(body.image, 500);
    const updated: CategoryCardConfig = {
      ...existing,
      titleUz: sanitizeText(body.titleUz, 60) || existing.titleUz,
      titleRu: sanitizeText(body.titleRu, 60) || existing.titleRu,
      subtitleUz: sanitizeText(body.subtitleUz, 120) || existing.subtitleUz,
      subtitleRu: sanitizeText(body.subtitleRu, 120) || existing.subtitleRu,
      image: rawImage && isSafeUrl(rawImage, true) ? rawImage : existing.image,
      isVisible:
        body.isVisible === undefined ? existing.isVisible : Boolean(body.isVisible),
    };

    storeState = {
      ...storeState,
      version: Date.now(),
      categories: storeState.categories.map((c) => (c.key === key ? updated : c)),
    };
    writeJsonFile(STORE_STATE_FILE, storeState);
    broadcastStoreUpdate();
    res.json({ category: updated, store: storeState });
  });

  app.put('/api/admin/settings', requireAdminAuth, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const cur = storeState.settings;
    const phone = sanitizeText(body.phone, 32) || cur.phone;
    const rawMapUrl = sanitizeText(body.mapUrl, 300);
    const threshold = Number(body.freeDeliveryThreshold);
    const fee = Number(body.standardDeliveryFee);
    const lat = Number(body.lat);
    const lon = Number(body.lon);

    const updated: StoreSettings = {
      brand: sanitizeText(body.brand, 40) || cur.brand,
      phone,
      telHref: normalizeTelHref(phone),
      branchNameUz: sanitizeText(body.branchNameUz, 80) || cur.branchNameUz,
      branchNameRu: sanitizeText(body.branchNameRu, 80) || cur.branchNameRu,
      districtUz: sanitizeText(body.districtUz, 80) || cur.districtUz,
      districtRu: sanitizeText(body.districtRu, 80) || cur.districtRu,
      addressUz: sanitizeText(body.addressUz, 160) || cur.addressUz,
      addressRu: sanitizeText(body.addressRu, 160) || cur.addressRu,
      hoursUz: sanitizeText(body.hoursUz, 80) || cur.hoursUz,
      hoursRu: sanitizeText(body.hoursRu, 80) || cur.hoursRu,
      mapUrl:
        rawMapUrl && isSafeUrl(rawMapUrl, false) ? rawMapUrl : cur.mapUrl,
      lat: Number.isFinite(lat) ? lat : cur.lat,
      lon: Number.isFinite(lon) ? lon : cur.lon,
      freeDeliveryThreshold:
        Number.isFinite(threshold) && threshold >= 0
          ? Math.round(threshold)
          : cur.freeDeliveryThreshold,
      standardDeliveryFee:
        Number.isFinite(fee) && fee >= 0
          ? Math.round(fee)
          : cur.standardDeliveryFee,
    };

    storeState = {
      ...storeState,
      version: Date.now(),
      settings: updated,
    };
    writeJsonFile(STORE_STATE_FILE, storeState);
    broadcastStoreUpdate();
    res.json({ settings: updated, store: storeState });
  });

  app.patch('/api/admin/orders/:id', requireAdminAuth, (req, res) => {
    const id = sanitizeText(req.params.id, 64);
    const status = String(
      (req.body as Record<string, unknown>)?.status || ''
    ) as OrderStatus;
    if (!VALID_ORDER_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Buyurtma holati noto‘g‘ri.' });
      return;
    }
    const existing = ordersList.find((o) => o.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Buyurtma topilmadi.' });
      return;
    }
    const updated: OrderRecord = {
      ...existing,
      status,
      updatedAt: new Date().toISOString(),
    };
    ordersList = ordersList.map((o) => (o.id === id ? updated : o));
    writeJsonFile(ORDERS_FILE, ordersList);
    res.json({ order: updated });
  });

  const httpServer = http.createServer(app);

  // Frontend Serving (Vite dev middleware or built dist/)
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FRANCOLLI server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
