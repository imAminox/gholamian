import { useEffect } from 'react';
import { useStore } from '../context/StoreContext';

function upsertMeta(attrName: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(
    `meta[${attrName}="${key}"]`
  ) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(data: Record<string, unknown> | null) {
  const existing = document.head.querySelector('#gholamian-jsonld');
  if (!data) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'gholamian-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function SeoHead() {
  const { currentPath, currentSearch, products, categories } = useStore();

  useEffect(() => {
    const origin = window.location.origin;
    const canonicalUrl = `${origin}${currentPath}${currentSearch}`;

    let title = 'GHOLAMIAN — Menswear House';
    let description =
      'Tailored menswear, architectural outerwear, and signature scents from Gholamian. English editorial campaign with Persian RTL shopping experience.';
    let ogType = 'website';
    let jsonLd: Record<string, unknown> | null = {
      '@context': 'https://schema.org',
      '@type': 'ClothingStore',
      name: 'GHOLAMIAN Menswear House',
      url: origin,
      description,
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Tehran',
        addressCountry: 'IR',
      },
    };

    if (currentPath.startsWith('/shop')) {
      const params = new URLSearchParams(currentSearch);
      const catId = params.get('category');
      const cat = catId ? categories.find((c) => c.id === catId) : null;
      title = cat
        ? `${cat.labelEn} (${cat.labelFa}) — The Collection | GHOLAMIAN`
        : 'The Collection — Tailored Menswear | GHOLAMIAN';
      description = cat
        ? cat.descriptionEn
        : 'Explore the complete Gholamian menswear collection across tailored suits, shirts, trousers, knitwear, outerwear, and scents.';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        url: canonicalUrl,
        description,
      };
    } else if (currentPath.startsWith('/contact')) {
      title = 'Contact & Tehran Atelier — GHOLAMIAN';
      description =
        'Private fitting appointments, concierge inquiries, and direct communication with the Gholamian Menswear House atelier in Tehran.';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: title,
        url: canonicalUrl,
        description,
      };
    } else if (currentPath.startsWith('/account')) {
      title = 'Customer Account — GHOLAMIAN';
      description = 'Manage your orders, shipping addresses, and profile at Gholamian Menswear House.';
      jsonLd = null;
    } else if (currentPath.startsWith('/admin')) {
      title = 'Admin Operations — GHOLAMIAN';
      description = 'Gholamian store administration portal.';
      jsonLd = null;
    } else if (currentPath.startsWith('/payment/callback')) {
      title = 'Payment Verification — GHOLAMIAN';
      description = 'Verify order payment status at Gholamian Menswear House.';
      jsonLd = null;
    } else if (currentPath.startsWith('/product/')) {
      const slug = currentPath.replace(/^\/product\//, '').split('/')[0] || '';
      const product = products.find((p) => p.id === slug);
      if (product) {
        title = `${product.nameEn} · ${product.nameFa} — GHOLAMIAN`;
        description = `${product.descriptionEn} (${product.fabricFa} · ${product.fitFa})`;
        ogType = 'product';
        const imageAbsolute = product.imageUrl.startsWith('http')
          ? product.imageUrl
          : `${origin}${product.imageUrl}`;
        jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: `${product.nameEn} — ${product.nameFa}`,
          description,
          sku: product.id,
          image: [imageAbsolute],
          brand: {
            '@type': 'Brand',
            name: 'GHOLAMIAN',
          },
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            priceCurrency: 'IRR',
            price: String(product.effectivePriceToman * 10),
            availability:
              product.totalStock > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
          },
        };
      } else {
        title = 'Garment Detail — GHOLAMIAN';
      }
    }

    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertCanonical(canonicalUrl);
    upsertJsonLd(jsonLd);
  }, [currentPath, currentSearch, products, categories]);

  return null;
}
