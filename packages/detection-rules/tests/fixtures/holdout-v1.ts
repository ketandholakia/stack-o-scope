/** Frozen v1 holdout negatives from the previous F04 checkpoint; do not tune rules against these. */
export const frozenHoldoutV1 = [
  '<meta name="description" content="WordPress 6.7 Drupal 11 Joomla Ghost">',
  '<p>Built with Vue, Angular, React, Next.js and Nuxt. Shopify and Webflow.</p>',
  '<script src="/assets/jqueryish-3.7.1.min.js"></script><link rel="stylesheet" href="/assets/bootstrap-copy.css">',
  '<div id="nextjs"></div><div class="shopify-section-copy"></div>',
  '<meta name="generator" content="WordPress beta">',
  '<meta name="generator" content="Squarespace 7.1.2-beta">',
  '<script src="https://unrelated.test/gtm.js?id=GTM-ABCD123"></script>',
  '<script src="https://www.googletagmanager.com/gtm-preview.js?id=GTM-ABCD123"></script>',
  '<script src="https://unrelated.test/gtag/js?id=G-ABCD123"></script>',
  '<script src="https://www.googletagmanager.com/gtag/other.js?id=G-ABCD123"></script>',
  '<meta name="generator" content="Joomla! Community Management">',
] as const;

export const frozenHoldoutV1Results = {
  fixtures: 11,
  tp: 0,
  fp: 0,
  fn: 0,
  tn: 88,
  falseHighConfidence: 0,
} as const;
