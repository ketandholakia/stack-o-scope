import type { HoldoutCase } from './holdout-v2.js';

/** Fresh Magento-only holdout for the exact core catalog add-to-cart form shape. */
export const holdoutV13: readonly HoldoutCase[] = [
  {
    name: 'Magento core catalog add-to-cart form conventions',
    markup:
      '<!doctype html><html><head><title>Outdoor goods</title></head><body><main><form data-role="tocart-form" data-mage-init="{&quot;catalogAddToCart&quot;:{}}" data-product-sku="SKU-PRIVATE-CANARY" action="/checkout/cart/add?private=URL-CANARY"><input name="form_key" value="FORM-VALUE-CANARY"><button>Add to cart</button></form></main></body></html>',
    expected: ['magento'],
    kind: 'positive',
  },
  {
    name: 'unrelated purchase form without Magento core role/initializer pair',
    markup:
      '<!doctype html><html><head><title>Outdoor goods</title></head><body><main><form action="/cart"><button>Add to cart</button></form></main></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Magento word and mage initializer on a non-form element are insufficient',
    markup:
      '<!doctype html><html><head><title>Platform review</title></head><body><main><p>Magento is reviewed here.</p><div data-role="tocart-form" data-mage-init="{}">Example only</div></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
