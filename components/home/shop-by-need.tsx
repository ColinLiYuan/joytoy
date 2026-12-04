// components/home/shop-by-need.tsx
// 首页「Shop by need」模块：按需求场景的集合入口（4–6 个大卡片，横向一行展示）。
// 位置：精选产品（Editor's Choice）下方。
// 图标优先级：集合 icon 图片 → 集合主图（封面图）→ 默认 ✨ 图标。
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { getProductImageUrl } from '@/lib/image-utils';
import { CollectionResponse } from '@/types/collection';

interface ShopByNeedProps {
    collections: CollectionResponse[];
}

export default function ShopByNeed({ collections }: ShopByNeedProps) {
    if (!collections || collections.length === 0) return null;

    return (
        <section id="shop-by-need" className="w-full bg-white py-20 md:py-24">
            <div className="container max-w-7xl mx-auto px-6">
                {/* Header（与 Curated Categories 区块同风格） */}
                <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-2">
                    <div>
                        <span className="text-[#C5A059] text-xs font-bold tracking-[0.25em] uppercase block mb-3">
                            Find Your Fit
                        </span>
                        <h2 className="text-3xl md:text-4xl font-serif text-[#1A1A1A]">
                            Shop by need
                        </h2>
                    </div>
                </div>

                {/* 横向一行大卡片（窄屏可横向滑动） */}
                <div className="flex gap-5 md:gap-6 overflow-x-auto pb-3 snap-x snap-mandatory scrollbar-thin">
                    {collections.map(collection => {
                        const iconSrc = collection.icon || collection.image || '';
                        return (
                            <Link
                                key={collection.id}
                                href={`/collections/${collection.slug}`}
                                className="group snap-start shrink-0 w-52 sm:w-60 flex flex-col items-center gap-5 rounded-2xl bg-white
                                           border border-gray-100 shadow-sm px-4 py-10 text-center
                                           transition-all duration-300 hover:border-[#C5A059]/50 hover:shadow-xl hover:-translate-y-1"
                            >
                                {iconSrc ? (
                                    <img
                                        src={getProductImageUrl(undefined, iconSrc)}
                                        alt={collection.name}
                                        className="w-24 h-24 rounded-full object-cover ring-1 ring-gray-100"
                                    />
                                ) : (
                                    <span className="w-24 h-24 rounded-full bg-[#FAF8F5] flex items-center justify-center
                                                     text-[#1A1A1A] transition-colors duration-300 group-hover:bg-[#C5A059] group-hover:text-white">
                                        <Sparkles className="h-10 w-10" strokeWidth={1.25} />
                                    </span>
                                )}
                                <span className="text-lg font-serif text-[#1A1A1A] leading-snug group-hover:text-[#C5A059] transition-colors duration-300">
                                    {collection.name}
                                </span>
                                {collection.productCount > 0 && (
                                    <span className="text-xs text-gray-400 -mt-2">
                                        {collection.productCount} products
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
