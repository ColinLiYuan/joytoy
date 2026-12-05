// components/collection/collection-page-client.tsx
// 集合落地页客户端：服务端出初始数据，翻页时 ?page=N 驱动重取（与分类页 CategoryPageClient 同模式）。
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { collectionService } from '@/services/collectionService';
import { CollectionDetailResponse } from '@/types/collection';
import { ProductListResponse } from '@/types/product';
import Breadcrumb, { BreadcrumbItem } from '@/components/common/breadcrumb';
import CollectionHero from '@/components/collection/collection-hero';
import SimpleProductGrid from '@/components/product/simple-product-grid';
import Pagination from '@/components/common/pagination';

const ITEMS_PER_PAGE = 12;

interface CollectionPageClientProps {
    initialCollection: CollectionDetailResponse;
    /** 页面 H1（集合配置 h1，空回退 name） */
    pageH1?: string;
    /** 列表上方介绍（HTML） */
    introHtml?: string;
    /** 列表下方购买指南（HTML） */
    buyingGuideHtml?: string;
    /** 集合配置 FAQ（服务端已渲染可见 FAQ） */
    faqItems?: { q: string; a: string }[];
    /** 关联博客（锚文本用配置 anchor） */
    relatedGuides?: any[];
    guideAnchorTexts?: string[];
    /** 关联分类 */
    relatedCategories?: { slug: string; name: string }[];
}

export default function CollectionPageClient({
    initialCollection,
    pageH1,
    introHtml,
    buyingGuideHtml,
    faqItems,
    relatedGuides,
    guideAnchorTexts,
    relatedCategories,
}: CollectionPageClientProps) {
    const searchParams = useSearchParams();
    const router = useRouter();
    const isInitialMount = useRef(true);

    const [productsData, setProductsData] = useState<ProductListResponse>(initialCollection.products);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            const params = new URLSearchParams(window.location.search);
            const page = parseInt(params.get('page') || '0') || 0;
            const collection = await collectionService.getBySlug(initialCollection.slug, page, ITEMS_PER_PAGE);
            if (collection) {
                setProductsData(collection.products);
            } else {
                setError('Failed to load collection products');
            }
        } catch (err: any) {
            setError(err.message || 'Failed to load collection products');
        } finally {
            setLoading(false);
        }
    }, [initialCollection.slug]);

    // 翻页：?page=N 写回 URL 后由 searchParams 变化触发重取
    useEffect(() => {
        if (isInitialMount.current) {
            isInitialMount.current = false;
            return;
        }
        fetchData();
    }, [fetchData, searchParams]);

    const handlePageChange = (page: number) => {
        const params = new URLSearchParams(window.location.search);
        if (page === 0) {
            params.delete('page');
        } else {
            params.set('page', String(page));
        }
        const qs = params.toString();
        router.push(`/collections/${initialCollection.slug}${qs ? `?${qs}` : ''}`, { scroll: true });
    };

    if (error) {
        return (
            <section className="min-h-[400px] bg-white flex justify-center items-center">
                <div className="text-center">
                    <p className="text-red-500 mb-4">{error}</p>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-4 py-2 bg-black text-white rounded hover:bg-gray-800"
                    >
                        Retry
                    </button>
                </div>
            </section>
        );
    }

    const breadcrumbs: BreadcrumbItem[] = [
        { name: 'Home', path: '/' },
        { name: initialCollection.name, path: null },
    ];

    return (
        <section className="min-h-screen bg-white w-full max-w-full overflow-x-hidden">
            <div className="container mx-auto px-4 sm:px-6 max-w-7xl pt-4 pb-4">
                <Breadcrumb items={breadcrumbs} showLastItem={true} />
            </div>

            <CollectionHero
                title={pageH1 || initialCollection.name}
                description={initialCollection.seoDescription || initialCollection.description || undefined}
                imagePath={initialCollection.image || undefined}
            />

            {/* 列表上方介绍（intro_html；左边距与 hero 文字对齐） */}
            {introHtml && (
                <div className="px-4 md:px-16 mt-10">
                    <div
                        className="prose-content mx-auto md:mx-0 text-gray-600"
                        dangerouslySetInnerHTML={{ __html: introHtml }}
                    />
                </div>
            )}

            <div className="container mx-auto px-4 sm:px-6 max-w-7xl pb-16">
                {loading && productsData.content.length === 0 ? (
                    <div className="min-h-[400px] flex justify-center items-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black"></div>
                    </div>
                ) : productsData.content.length > 0 ? (
                    <>
                        <SimpleProductGrid products={productsData.content} />
                        <Pagination
                            currentPage={productsData.currentPage}
                            totalPages={productsData.totalPages}
                            totalElements={productsData.totalElements}
                            onPageChange={handlePageChange}
                        />
                    </>
                ) : (
                    <div className="text-center py-16 text-gray-500">
                        No products in this collection yet.
                    </div>
                )}
            </div>

            {/* 列表下方购买指南（buying_guide_html；左边距与 hero 文字对齐） */}
            {buyingGuideHtml && (
                <div className="px-4 md:px-16 mt-12">
                    <div
                        className="prose-content mx-auto md:mx-0 text-gray-600"
                        dangerouslySetInnerHTML={{ __html: buyingGuideHtml }}
                    />
                </div>
            )}

            {/* FAQ（可见 + FAQPage schema 已由服务端输出） */}
            {faqItems && faqItems.length > 0 && (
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

            {/* 相关分类（子分类互链） */}
            {relatedCategories && relatedCategories.length > 0 && (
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

            {/* 关联博客（锚文本用配置 anchor） */}
            {relatedGuides && relatedGuides.length > 0 && (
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
                                        {guideAnchorTexts?.[idx] || guide.title}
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
        </section>
    );
}
