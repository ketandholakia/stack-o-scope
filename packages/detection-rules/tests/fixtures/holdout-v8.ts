import type { HoldoutCase } from './holdout-v2.js';

/** Independent PrestaShop candidate holdout, including descriptor-only collection. */
export const holdoutV8: readonly HoldoutCase[] = [
  {
    name: 'PrestaShop storefront exposes its core frontend global descriptor',
    markup:
      '<!doctype html><html><head><title>Market goods</title></head><body><main><h1>Market goods</h1></main></body></html>',
    expected: ['prestashop'],
    kind: 'positive',
  },
  {
    name: 'unrelated storefront with product-like content but no PrestaShop global',
    markup:
      '<!doctype html><html><head><title>Goods market</title></head><body><main><h1>Goods market</h1><p>Cart and product information</p></main></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'page mentions PrestaShop without exposing its frontend global',
    markup:
      '<!doctype html><html><head><title>Platform review</title></head><body><main><p>PrestaShop is reviewed here as one e-commerce platform.</p></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
