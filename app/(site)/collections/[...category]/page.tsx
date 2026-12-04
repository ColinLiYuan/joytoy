// 分类落地页（/collections/{a}/{b}... catch-all）。
// 渲染逻辑已抽到 components/category/category-landing.tsx，
// 供 /collections/[slug]（集合落地页）在查无集合时回退共用。
import type { Metadata } from 'next';
import { categoryService } from '@/services/categoryService';
import { productService } from '@/services/productService';
import CategoryLanding from '@/components/category/category-landing';
import { isHiddenCategory } from '@/lib/constants/hidden-categories';

export const revalidate = 86400;

function titleFromSlug(slug: string): string {
    return slug.split('-').map((s: string) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ category: string | string[] }>;
}): Promise<Metadata> {
    const resolvedParams = await params;
    const urlSegments = Array.isArray(resolvedParams.category)
        ? resolvedParams.category
        : [resolvedParams.category];
    const fullSlug = urlSegments.join('/');
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.mythtoy.com';

    // 本地常量（构建时从后端生成）兜底 name/description
    let localName = titleFromSlug(urlSegments[urlSegments.length - 1]);
    let localDescription = '';
    try {
        const allCategories = await categoryService.getCategories();
        const found = allCategories.find(cat => cat.slug === fullSlug);
        if (found) {
            localName = found.name || localName;
            localDescription = found.description || '';
        }
    } catch {
        // 分类树拉取失败时用 slug 兜底
    }

    // 运行时分类详情（含分类页内容与 SEO 字段；失败回退本地常量）
    let detail: Awaited<ReturnType<typeof categoryService.getDetailBySlug>> = null;
    if (fullSlug !== 'all') {
        detail = await categoryService.getDetailBySlug(fullSlug);
    }
    const name = detail?.name || localName;

    // 商品数 = 0 的分类 → noindex
    let productCount = -1;
    try {
        const page = await productService.getProductsByCategory(fullSlug, 0, 1, {
            priceRange: undefined,
            colors: [] as string[],
            features: [] as string[],
            materials: [] as string[],
            sortBy: 'createdAt' as const,
            sortDirection: 'DESC' as const,
        });
        productCount = (page as any)?.totalElements ?? (page as any)?.content?.length ?? 0;
    } catch {
        // 统计失败不拦 noindex 判断（隐藏分类仍走 noindex）
    }

    const noIndex = isHiddenCategory([fullSlug])
        || detail?.robots === 'noindex'
        || productCount === 0;

    // <title> = seo_title || name；description = seo_description（空则回退本地描述）
    const pageTitle = fullSlug === 'all' ? 'All Products' : (detail?.seoTitle || name);
    const pageDescription = detail?.seoDescription || localDescription || undefined;

    return {
        title: pageTitle,
        description: pageDescription,
        // canonical 恒为无参数版本（?page=2 / ?color=xxx 等筛选都指向本 URL）
        alternates: { canonical: `${baseUrl}/collections/${fullSlug}` },
        robots: noIndex ? { index: false } : undefined,
        openGraph: detail?.ogImage ? { images: [detail.ogImage] } : undefined,
    };
}

export default async function ProductListPage({
    params,
}: {
    params: Promise<{ category: string | string[] }>;
}) {
    const resolvedParams = await params;
    const urlSegments = Array.isArray(resolvedParams.category)
        ? resolvedParams.category
        : [resolvedParams.category];

    return <CategoryLanding urlSegments={urlSegments} />;
}
