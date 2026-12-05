// components/category/category-landing.tsx
// 分类落地页服务端组件（从 app/(site)/collections/[...category]/page.tsx 抽出，
// 供分类页与集合页回退共用：/collections/[slug] 查无集合时回退到分类渲染）。
import { Suspense } from 'react';
import { categoryService } from '@/services/categoryService';
import { productService } from '@/services/productService';
import { filterService } from '@/services/filterService';
import { blogService } from '@/services/blogService';
import { CategoryResponse, RootResponse } from '@/types/category';
import { BlogResponse } from '@/types/site/blog';
import { getRelatedBlogSlugs } from '@/lib/constants/related-guides';
import CategoryPageClient from '@/app/(site)/collections/[...category]/CategoryPageClient';

const ITEMS_PER_PAGE = 12;

function extractFilterArray(data: any): string[] {
    if (!data) return [];
    if (Array.isArray(data) && data.length > 0 && typeof data[0] === 'string') return data;
    if (Array.isArray(data) && data.length > 0 && data[0]?.keyWord) return data.map((item: any) => item.keyWord);
    return [];
}

export default async function CategoryLanding({ urlSegments }: { urlSegments: string[] }) {
    const fullSlug = urlSegments.join('/');

    const [rootsResult, colorsResult, featuresResult, materialsResult, detailResult] =
        await Promise.allSettled([
            categoryService.getRoots(),
            filterService.getFilters('colors'),
            filterService.getFilters('features'),
            filterService.getFilters('materials'),
            fullSlug !== 'all' ? categoryService.getDetailBySlug(fullSlug) : Promise.resolve(null)
        ]);

    // 运行时分类详情（分类页内容与 SEO 字段；失败回退本地常量）
    const detail: CategoryResponse | null = detailResult.status === 'fulfilled' ? detailResult.value : null;

    // 排序规则映射（分类配置 sort_rule；未配置默认 MANUAL = 最新）
    const SORT_MAPPING: Record<string, { sortBy: string; sortDirection: string }> = {
        MANUAL: { sortBy: 'createdAt', sortDirection: 'DESC' },
        NEWEST: { sortBy: 'createdAt', sortDirection: 'DESC' },
        BESTSELLER: { sortBy: 'reviewCount', sortDirection: 'DESC' },
        PRICE: { sortBy: 'currentPrice', sortDirection: 'ASC' },
    };
    const defaultSort = SORT_MAPPING[(detail?.sortRule || 'MANUAL').toUpperCase()] || SORT_MAPPING.MANUAL;

    // Fetch default state server-side (page 0, no filters) for SEO（默认排序按分类配置）
    const defaultFilters = {
        priceRange: undefined,
        colors: [] as string[],
        features: [] as string[],
        materials: [] as string[],
        sortBy: defaultSort.sortBy,
        sortDirection: defaultSort.sortDirection,
    };

    const productsResult = await Promise.allSettled([
        productService.getProductsByCategory(fullSlug, 0, ITEMS_PER_PAGE, defaultFilters as any)
    ]).then(r => r[0]);

    const rootsData: RootResponse[] = rootsResult.status === 'fulfilled' ? rootsResult.value : [];
    const productsData = productsResult.status === 'fulfilled' ? productsResult.value : {
        content: [],
        totalPages: 0,
        totalElements: 0,
        currentPage: 0,
        pageSize: ITEMS_PER_PAGE,
        hasNext: false,
        hasPrevious: false
    };

    // 置顶商品：分类配置 featured_product_slugs → 按 slug 拉取，前置到第 0 页
    let featuredProducts: any[] = [];
    if (detail?.featuredProductSlugs) {
        try {
            const slugs: string[] = JSON.parse(detail.featuredProductSlugs);
            if (Array.isArray(slugs) && slugs.length > 0) {
                const results = await Promise.allSettled(
                    slugs.slice(0, 6).map(s => productService.getProductBySlug(s))
                );
                featuredProducts = results
                    .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
                    .map(r => r.value)
                    .filter(p => p && p.id);
            }
        } catch { /* 非法 JSON 忽略 */ }
    }
    if (featuredProducts.length > 0 && productsData.currentPage === 0) {
        const pinnedIds = new Set(featuredProducts.map((p: any) => p.id));
        productsData.content = [
            ...featuredProducts,
            ...(productsData.content || []).filter((p: any) => !pinnedIds.has(p.id))
        ];
    }
    const availableFilters = {
        colors: extractFilterArray(colorsResult.status === 'fulfilled' ? colorsResult.value : []),
        features: extractFilterArray(featuresResult.status === 'fulfilled' ? featuresResult.value : []),
        materials: extractFilterArray(materialsResult.status === 'fulfilled' ? materialsResult.value : [])
    };

    // Find current category and parent
    let currentCategory: CategoryResponse | RootResponse | null = null;
    let parentCategory: RootResponse | null = null;

    if (rootsData.length > 0) {
        const rootSlug = urlSegments[0];
        const rootMatch = rootsData.find(root => root.slug === rootSlug);

        if (urlSegments.length === 1) {
            currentCategory = rootMatch || null;
        } else if (urlSegments.length >= 2 && rootMatch) {
            parentCategory = rootMatch;
            const subSlug = urlSegments.slice(1).join('/');
            if (rootMatch.categories && rootMatch.categories.length > 0) {
                currentCategory = rootMatch.categories.find(sub => {
                    if (sub.slug === fullSlug) return true;
                    if (sub.slug.endsWith(`/${subSlug}`)) return true;
                    const lastSegment = urlSegments[urlSegments.length - 1];
                    if (sub.slug.endsWith(`/${lastSegment}`)) return true;
                    return false;
                }) || null;
            }
        }
    }

    if (!currentCategory) {
        try {
            const allCategories = await categoryService.getCategories();
            currentCategory = allCategories.find(cat => cat.slug === fullSlug) || null;
            if (currentCategory && (currentCategory as any).root) {
                const rootSlug = (currentCategory as any).root;
                parentCategory = rootsData.find(root => root.slug === rootSlug) || null;
            }
        } catch {}
    }

    if (!currentCategory) {
        const lastSegment = urlSegments[urlSegments.length - 1];
        currentCategory = {
            name: lastSegment.split('-').map((s: string) => s.charAt(0).toUpperCase() + s.slice(1)).join(' '),
            slug: fullSlug,
            id: 0,
        } as any;
    }

    const isAllSlug = fullSlug === 'all';
    const categoryName = isAllSlug ? 'All Products' : (currentCategory?.name || 'Collection');
    // H1 = h1 || name（<title> 已在 generateMetadata 用 seo_title || name 处理）
    const pageH1 = isAllSlug ? 'All Products' : (detail?.h1 || categoryName);
    const categoryDescription = (currentCategory as any)?.description || '';
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.mythtoy.com';
    const canonicalUrl = `${baseUrl}/collections/${fullSlug}`;

    // 关联博客：优先分类配置的 [{slug, anchor}]（锚文本用存好的 anchor，不用博客标题）；
    // 未配置回退本地映射（旧行为）
    const parentSlug = parentCategory?.slug || urlSegments[0];
    interface BlogAnchor { slug: string; anchor?: string; }
    let configuredBlogAnchors: BlogAnchor[] = [];
    if (detail?.relatedBlogSlugs) {
        try {
            const parsed = JSON.parse(detail.relatedBlogSlugs);
            if (Array.isArray(parsed)) {
                configuredBlogAnchors = parsed
                    .filter((x: any) => x && typeof x.slug === 'string')
                    .map((x: any) => ({ slug: x.slug, anchor: typeof x.anchor === 'string' ? x.anchor : undefined }));
            }
        } catch { /* 非法 JSON 忽略，回退本地映射 */ }
    }
    const anchorBySlug = new Map(configuredBlogAnchors.map(a => [a.slug, a.anchor]));
    const legacySlugs = configuredBlogAnchors.length === 0 ? getRelatedBlogSlugs(fullSlug, parentSlug) : [];
    const blogSlugsToFetch = configuredBlogAnchors.length > 0
        ? configuredBlogAnchors.map(a => a.slug)
        : legacySlugs;
    let relatedGuides: BlogResponse[] = [];
    let guideAnchorTexts: string[] = [];
    if (blogSlugsToFetch.length > 0 && fullSlug !== 'all') {
        const blogResults = await Promise.allSettled(
            blogSlugsToFetch.slice(0, 3).map(slug => blogService.getBySlug(slug))
        );
        relatedGuides = blogResults
            .filter((r): r is PromiseFulfilledResult<BlogResponse> => r.status === 'fulfilled')
            .map(r => r.value)
            .filter(g => g?.slug);
        guideAnchorTexts = relatedGuides.map(g =>
            anchorBySlug.get(g.slug) || g.title || g.slug);
    }

    // 关联分类（子分类互链）：解析 slugs → 本地分类树解析名称（未知 slug 跳过）
    let relatedCategories: { slug: string; name: string }[] = [];
    if (detail?.relatedCategorySlugs) {
        try {
            const slugs: string[] = JSON.parse(detail.relatedCategorySlugs);
            if (Array.isArray(slugs) && slugs.length > 0) {
                const all = await categoryService.getCategories();
                relatedCategories = slugs
                    .map(s => all.find(c => c.slug === s))
                    .filter((c): c is NonNullable<typeof c> => !!c)
                    .map(c => ({ slug: c.slug, name: c.name }));
            }
        } catch { /* 非法 JSON 忽略 */ }
    }

    // FAQ：分类配置的 [{q,a}]；未配置回退本地 FAQ_DATA（客户端旧 FAQSection 兜底）
    interface FaqItem { q: string; a: string; }
    let faqItems: FaqItem[] = [];
    if (detail?.faq) {
        try {
            const parsed = JSON.parse(detail.faq);
            if (Array.isArray(parsed)) {
                faqItems = parsed
                    .filter((x: any) => x && typeof x.q === 'string' && typeof x.a === 'string')
                    .map((x: any) => ({ q: x.q, a: x.a }));
            }
        } catch { /* 非法 JSON 忽略 */ }
    }

    // Build schema
    const breadcrumbItems = [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": baseUrl },
    ];
    if (parentCategory) {
        breadcrumbItems.push({
            "@type": "ListItem",
            "position": 2,
            "name": parentCategory.name,
            "item": `${baseUrl}/collections/${parentCategory.slug}`
        });
    }
    breadcrumbItems.push({
        "@type": "ListItem",
        "position": parentCategory ? 3 : 2,
        "name": categoryName,
        "item": canonicalUrl
    });

    const productSchemas = productsData.content.slice(0, 20).map((product: any, index: number) => ({
        "@type": "ListItem",
        "position": index + 1,
        "url": `${baseUrl}/toys${product.slug}`,
        "item": {
            "@type": "Product",
            "name": product.name,
            "image": product.primaryImage || product.image || '',
            "brand": { "@type": "Brand", "name": "MythToy" },
            "offers": {
                "@type": "Offer",
                "price": product.currentPrice || product.price || '',
                "priceCurrency": "USD",
                "availability": product.stock > 0
                    ? "https://schema.org/InStock"
                    : "https://schema.org/OutOfStock",
                "url": `${baseUrl}/toys${product.slug}`
            }
        }
    }));

    const collectionPageSchema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": `${canonicalUrl}#collection`,
                "url": canonicalUrl,
                "name": `${categoryName} — MythToy`,
                "description": categoryDescription || `Shop premium ${categoryName.toLowerCase()} at MythToy. Body-safe materials, discreet shipping, 1-year warranty.`,
                "isPartOf": { "@id": `${baseUrl}/#website` },
                ...(productsData.content.length > 0 ? {
                    "mainEntity": { "@id": `${canonicalUrl}#products` }
                } : {})
            },
            {
                "@type": "BreadcrumbList",
                "@id": `${canonicalUrl}#breadcrumb`,
                "itemListElement": breadcrumbItems
            },
            ...(productsData.content.length > 0 ? [{
                "@type": "ItemList",
                "@id": `${canonicalUrl}#products`,
                "itemListOrder": "https://schema.org/ItemListOrderAscending",
                "numberOfItems": productsData.content.length,
                "itemListElement": productSchemas
            }] : []),
            ...(faqItems.length > 0 ? [{
                "@type": "FAQPage",
                "@id": `${canonicalUrl}#faq`,
                "mainEntity": faqItems.map((f) => ({
                    "@type": "Question",
                    "name": f.q,
                    "acceptedAnswer": { "@type": "Answer", "text": f.a }
                }))
            }] : [])
        ]
    };

    // 序列化时剔除 null 值（修复解析失败的 null JSON-LD）
    const stripNulls = (_key: string, value: unknown) => (value === null ? undefined : value);
    const schemaJson = JSON.stringify(collectionPageSchema, stripNulls);

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: schemaJson }}
            />

            <Suspense fallback={
                <div className="min-h-[400px] flex justify-center items-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black"></div>
                </div>
            }>
                <CategoryPageClient
                    initialData={{
                        rootsData,
                        productsData,
                        availableFilters,
                        currentCategory,
                        parentCategory,
                        urlSegments,
                        fullSlug,
                        pageH1,
                        // Hero 副标题 = seoDescription（空回退本地描述）
                        heroDescription: detail?.seoDescription || categoryDescription,
                        introHtml: detail?.introHtml || '',
                        buyingGuideHtml: detail?.buyingGuideHtml || '',
                        hasCustomFaq: faqItems.length > 0,
                        defaultSort,
                    }}
                />
            </Suspense>

            {/* 相关分类（子分类互链） */}
            {relatedCategories.length > 0 && (
                <section className="w-full bg-[#F9FAFB] py-14 border-t border-gray-100">
                    <div className="container mx-auto px-4 sm:px-6 max-w-7xl">
                        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-6">
                            Explore Related Categories
                        </h2>
                        <div className="flex flex-wrap gap-3">
                            {relatedCategories.map(rc => (
                                <a
                                    key={rc.slug}
                                    href={`/collections/${rc.slug}`}
                                    className="px-5 py-2.5 rounded-full bg-white border border-gray-100 text-sm text-[#1A1A1A] hover:border-[#C5A059] hover:text-[#C5A059] transition-colors"
                                >
                                    {rc.name}
                                </a>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* 分类 FAQ（必须可见；有配置时服务端渲染，无配置回退客户端本地 FAQ） */}
            {faqItems.length > 0 && (
                <section className="w-full bg-white py-16 border-t border-gray-100">
                    <div className="container mx-auto px-4 sm:px-6 max-w-3xl">
                        <h2 className="text-2xl md:text-3xl font-serif text-[#1A1A1A] text-center mb-10">
                            Frequently Asked Questions
                        </h2>
                        <div className="space-y-4">
                            {faqItems.map((f, idx) => (
                                <details
                                    key={idx}
                                    className="group rounded-xl border border-gray-100 bg-white px-6 py-4 open:shadow-md"
                                >
                                    <summary className="cursor-pointer list-none flex items-center justify-between text-left font-medium text-[#1A1A1A]">
                                        {f.q}
                                        <span className="ml-4 text-[#C5A059] text-xl leading-none group-open:rotate-45 transition-transform">+</span>
                                    </summary>
                                    <p className="mt-3 text-sm text-gray-500 leading-relaxed whitespace-pre-line">{f.a}</p>
                                </details>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* Related Guides — bottom of category page for SEO internal linking */}
            {relatedGuides.length > 0 && (
                <section className="w-full bg-[#F9FAFB] py-16 border-t border-gray-100">
                    <div className="container mx-auto px-4 sm:px-6 max-w-7xl">
                        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-6">
                            Related Guides
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {relatedGuides.map((guide, idx) => (
                                <a
                                    key={guide.id}
                                    href={`/blog/${guide.slug}`}
                                    className="group block p-6 rounded-xl bg-white border border-gray-100 hover:border-gray-300 hover:shadow-md transition-all"
                                >
                                    <h3 className="text-sm font-semibold text-[#1A1A1A] group-hover:text-black transition-colors line-clamp-2">
                                        {guideAnchorTexts[idx] || guide.title}
                                    </h3>
                                    {guide.summary && (
                                        <p className="text-xs text-gray-500 mt-2 line-clamp-2">
                                            {guide.summary}
                                        </p>
                                    )}
                                    <span className="inline-block mt-3 text-xs font-medium text-gray-400 group-hover:text-gray-600 transition-colors">
                                        Read more →
                                    </span>
                                </a>
                            ))}
                        </div>
                    </div>
                </section>
            )}
        </>
    );
}
