import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOfferPrice,
  db,
  getAverageRating,
  getOrderingPrice,
  nextId,
  updateOrderTotalPrice,
} from './store.js';

test('computeOfferPrice computes integer discounted price', () => {
  assert.deepEqual(computeOfferPrice(1000, 15), { offer: 15, offer_price: 850 });
  assert.deepEqual(computeOfferPrice(1299, 10), { offer: 10, offer_price: 1169 });
});

test('computeOfferPrice clears offer when null, undefined, or zero', () => {
  assert.deepEqual(computeOfferPrice(500, null), { offer: null, offer_price: null });
  assert.deepEqual(computeOfferPrice(500, 0), { offer: null, offer_price: null });
  assert.deepEqual(computeOfferPrice(500, undefined), { offer: null, offer_price: null });
});

test('computeOfferPrice rejects invalid price and out-of-range offer', () => {
  assert.throws(() => computeOfferPrice(0, 10));
  assert.throws(() => computeOfferPrice(-50, 10));
  assert.throws(() => computeOfferPrice(100, 120));
  assert.throws(() => computeOfferPrice(100, -5));
});

test('getOrderingPrice prefers offer_price when present', () => {
  const sample = db.products.get(1);
  assert.ok(sample);
  assert.equal(getOrderingPrice(sample), sample.offer_price);
});

test('getAverageRating returns null for unrated product and computes mean for rated', () => {
  const prodId = nextId('products');
  assert.equal(getAverageRating(prodId), null);

  const r1 = nextId('productRatings');
  const r2 = nextId('productRatings');
  db.productRatings.set(r1, {
    id: r1,
    product: prodId,
    user: 1,
    stars: 4,
    created_at: new Date().toISOString(),
  });
  db.productRatings.set(r2, {
    id: r2,
    product: prodId,
    user: 2,
    stars: 5,
    created_at: new Date().toISOString(),
  });
  assert.equal(getAverageRating(prodId), 4.5);

  db.productRatings.delete(r1);
  db.productRatings.delete(r2);
});

test('updateOrderTotalPrice sums line item costs accurately', () => {
  const orderId = nextId('orders');
  const now = new Date().toISOString();
  db.orders.set(orderId, {
    id: orderId,
    buyer: 2,
    address: 1,
    first_name: 'Test',
    last_name: 'User',
    phone: '09120000002',
    created: now,
    updated: now,
    status: 'awaiting_payment',
    total_price: 0,
  });

  const i1 = nextId('orderItems');
  const i2 = nextId('orderItems');
  db.orderItems.set(i1, { id: i1, order: orderId, product: 1, price: 250, quantity: 2 });
  db.orderItems.set(i2, { id: i2, order: orderId, product: 2, price: 100, quantity: 3 });

  const total = updateOrderTotalPrice(orderId);
  assert.equal(total, 800);
  assert.equal(db.orders.get(orderId)?.total_price, 800);

  db.orderItems.delete(i1);
  db.orderItems.delete(i2);
  db.orders.delete(orderId);
});
