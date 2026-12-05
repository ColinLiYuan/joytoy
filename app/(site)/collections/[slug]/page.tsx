// 集合落地页（/collections/{slug}）。
// 路由优先级：静态段 > [slug] > [...category]，本页接管单段 URL。
// 先查后端集合（/api/V1/collections/{slug}）：
//   - 命中 → 渲染集合落地页（元数据 + 商品按后台 product_ids 顺序分页）
//   - 未命中 → 回退分类渲染（CategoryLanding，与旧 [...category] 页行为一致），
//     保证既有分类 URL（/collections/female-sex-toys 等）不受影响。
// 集合 slug 与分类 slug 重名时集合优先，由后台运营避免重名。
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { collectionService } from '@/services/collectionService';
import { productService } from '@/services/productService';
import { blogService } from '@/services/blogService';
import { categoryService } from '@/services/categoryService';
import CategoryLanding from '@/components/category/category-landing';
import CollectionPageClient from '@/components/collection/collection-page-client';
import { isHiddenCategory } from '@/lib/constants/hidden-categories';

const ITEMS_PER_PAGE = 12;

export const revalidate = 86400;

function titleFromSlug(slug: string): string {
    return slug.split('-').map((s: string) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ slug: string }>;
}): Promise<Metadata> {
    const { slug } = await params;
    const collection = await collectionService.getBySlug(slug, 0, 1);
    // 隐藏分类（realistic / torso）的集合页或分类回退页都不让 Google 收录
    const hiddenRobots = isHiddenCategory([slug]) ? { robots: { index: false } } : {};
    if (collection) {
        const noIndex = hiddenRobots.robots?.index === false
            || collection.robots === 'noindex'
            || (collection.products?.totalElements ?? collection.products?.content?.length ?? 0) === 0;
        return {
            // <title> = seo_title || metaTitle || name
            title: collection.seoTitle || collection.metaTitle || collection.name,
            // description = seo_description（空回退 metaDescription/description）
            description: collection.seoDescription || collection.metaDescription || collection.description || undefined,
            alternates: { canonical: `/collections/${slug}` },
            robots: noIndex ? { index: false } : undefined,
            openGraph: collection.ogImage ? { images: [collection.ogImage] } : undefined,
        };
    }
    // 回退分类（查无集合 = 分类 URL）：与集合模板同规则读 seoTitle/seoDescription，
    // 标题不拼品牌；canonical 指向分类页本身（避免继承全局 canonical 指向首页）
    const detail = await categoryService.getDetailBySlug(slug);
    let localName = titleFromSlug(slug);
    try {
        const all = await categoryService.getCategories();
        const found = all.find(c => c.slug === slug);
        if (found) localName = found.name || localName;
    } catch { /* 本地常量兜底失败不拦 */ }
    const name = detail?.name || localName;

    let productCount = -1;
    try {
        const page = await productService.getProductsByCategory(slug, 0, 1, {
            priceRange: undefined,
            colors: [] as string[],
            features: [] as string[],
            materials: [] as string[],
            sortBy: 'createdAt' as const,
            sortDirection: 'DESC' as const,
        });
        productCount = (page as any)?.totalElements ?? (page as any)?.content?.length ?? 0;
    } catch { /* 统计失败不拦 noindex 判断 */ }

    const noIndex = hiddenRobots.robots?.index === false
        || detail?.robots === 'noindex'
        || productCount === 0;

    return {
        // <title> = seo_title || name（不拼品牌）
        title: detail?.seoTitle || name,
        description: detail?.seoDescription || undefined,
        alternates: { canonical: `/collections/${slug}` },
        robots: noIndex ? { index: false } : undefined,
        openGraph: detail?.ogImage ? { images: [detail.ogImage] } : undefined,
    };
}

export default async function CollectionLandingPage({
    params,
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const collection = await collectionService.getBySlug(slug, 0, ITEMS_PER_PAGE);

    if (collection) {
        const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.mythtoy.com';
        const canonicalUrl = `${baseUrl}/collections/${slug}`;

        // 置顶商品（featured_product_slugs → 前置到第 0 页）
        if (collection.featuredProductSlugs) {
            try {
                const slugs: string[] = JSON.parse(collection.featuredProductSlugs);
                if (Array.isArray(slugs) && slugs.length > 0) {
                    const results = await Promise.allSettled(
                        slugs.slice(0, 6).map(s => productService.getProductBySlug(s))
                    );
                    const pinned = results
                        .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
                        .map(r => r.value)
                        .filter((p: any) => p && p.id);
                    if (pinned.length > 0) {
                        const pinnedIds = new Set(pinned.map((p: any) => p.id));
                        collection.products.content = [
                            ...pinned,
                            ...collection.products.content.filter((p: any) => !pinnedIds.has(p.id))
                        ];
                    }
                }
            } catch { /* 非法 JSON 忽略 */ }
        }

        // FAQ：集合配置 [{q,a}]
        interface FaqItem { q: string; a: string; }
        let faqItems: FaqItem[] = [];
        if (collection.faq) {
            try {
                const parsed = JSON.parse(collection.faq);
                if (Array.isArray(parsed)) {
                    faqItems = parsed
                        .filter((x: any) => x && typeof x.q === 'string' && typeof x.a === 'string')
                        .map((x: any) => ({ q: x.q, a: x.a }));
                }
            } catch { /* 非法 JSON 忽略 */ }
        }

        // 关联博客（锚文本用存好的 anchor）
        interface BlogAnchor { slug: string; anchor?: string; }
        let blogAnchors: BlogAnchor[] = [];
        if (collection.relatedBlogSlugs) {
            try {
                const parsed = JSON.parse(collection.relatedBlogSlugs);
                if (Array.isArray(parsed)) {
                    blogAnchors = parsed
                        .filter((x: any) => x && typeof x.slug === 'string')
                        .map((x: any) => ({ slug: x.slug, anchor: typeof x.anchor === 'string' ? x.anchor : undefined }));
                }
            } catch { /* 非法 JSON 忽略 */ }
        }
        const anchorBySlug = new Map(blogAnchors.map(a => [a.slug, a.anchor]));
        let relatedGuides: any[] = [];
        if (blogAnchors.length > 0) {
            const blogResults = await Promise.allSettled(
                blogAnchors.slice(0, 3).map(a => blogService.getBySlug(a.slug))
            );
            relatedGuides = blogResults
                .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
                .map(r => r.value)
                .filter(g => g?.slug);
        }

        // 关联分类（解析名称用）
        let relatedCategories: { slug: string; name: string }[] = [];
        if (collection.relatedCategorySlugs) {
            try {
                const slugs: string[] = JSON.parse(collection.relatedCategorySlugs);
                if (Array.isArray(slugs) && slugs.length > 0) {
                    const all = await categoryService.getCategories();
                    relatedCategories = slugs
                        .map(s => all.find(c => c.slug === s))
                        .filter((c): c is NonNullable<typeof c> => !!c)
                        .map(c => ({ slug: c.slug, name: c.name }));
                }
            } catch { /* 非法 JSON 忽略 */ }
        }

        const productSchemas = collection.products.content.slice(0, 20).map((product: any, index: number) => ({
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
                    "availability": "https://schema.org/InStock",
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
                    "name": `${collection.name} — MythToy`,
                    "description": collection.description || `Shop the ${collection.name} collection at MythToy.`,
                    "isPartOf": { "@id": `${baseUrl}/#website` },
                    ...(collection.products.content.length > 0 ? {
                        "mainEntity": { "@id": `${canonicalUrl}#products` }
                    } : {})
                },
                ...(collection.products.content.length > 0 ? [{
                    "@type": "ItemList",
                    "@id": `${canonicalUrl}#products`,
                    "itemListOrder": "https://schema.org/ItemListOrderAscending",
                    "numberOfItems": collection.products.content.length,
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

        return (
            <>
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionPageSchema, (_k, v) => (v === null ? undefined : v)) }}
                />
                <Suspense fallback={
                    <div className="min-h-[400px] flex justify-center items-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black"></div>
                    </div>
                }>
                    <CollectionPageClient
                        initialCollection={collection}
                        pageH1={collection.h1 || collection.name}
                        introHtml={collection.introHtml || ''}
                        buyingGuideHtml={collection.buyingGuideHtml || ''}
                        faqItems={faqItems}
                        relatedGuides={relatedGuides}
                        guideAnchorTexts={relatedGuides.map((g: any) => anchorBySlug.get(g.slug) || g.title || g.slug)}
                        relatedCategories={relatedCategories}
                    />
                </Suspense>
            </>
        );
    }

    // 查无集合 → 回退分类落地页（既有分类 URL 行为不变）
    return <CategoryLanding urlSegments={[slug]} />;
}
