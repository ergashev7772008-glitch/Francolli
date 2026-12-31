import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS } from './src/data/catalog.js';
import {
  catalogFilter,
  department,
  departments,
  fittingSlot,
  matches,
} from './src/departments.js';

test('Each visible item belongs to one of five browsable departments', () => {
  assert.equal(departments.length, 5);
  for (const product of PRODUCTS.filter((p) => p.isVisible !== false)) {
    assert.equal(
      departments.filter((d) => matches(product, d.key)).length,
      1,
      product.sku,
    );
  }
  for (const { key } of departments) {
    assert.ok(
      PRODUCTS.some((p) => matches(p, key)),
      key,
    );
    assert.equal(catalogFilter('#catalog/' + key), key);
  }
  assert.equal(catalogFilter('#catalog/other'), 'all');
});

test('The original cards keep their full collections, including trousers and caps', () => {
  for (const p of PRODUCTS) {
    assert.equal(matches(p, 'new'), p.isNewCollection);
    assert.equal(matches(p, 'clothing'), p.category === 'clothing');
    assert.equal(matches(p, 'accessories'), p.category === 'accessories');
    if (p.illustrationType === 'cap') assert.equal(department(p), 'headwear');
    if (p.illustrationType === 'jeans') assert.equal(department(p), 'trousers');
  }
});

test('Fitting room and catalog classify garments consistently', () => {
  for (const p of PRODUCTS) {
    assert.equal(
      fittingSlot(p),
      {
        tops: 0,
        trousers: 1,
        footwear: 2,
        headwear: 5,
        extras:
          p.illustrationType === 'bag'
            ? 3
            : p.illustrationType === 'belt'
              ? 4
              : 6,
      }[department(p)],
    );
  }
  const plain = { ...PRODUCTS[0], illustrationType: undefined, nameRu: '' };
  assert.equal(department({ ...plain, nameUz: 'Yozgi shim' }), 'trousers');
  assert.equal(
    department({ ...plain, nameUz: 'Jilet va shim to‘plami' }),
    'tops',
  );
  assert.equal(department({ ...plain, nameUz: 'Junli kepka' }), 'headwear');
});
