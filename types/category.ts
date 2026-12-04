// types/category.ts

export interface CategoryResponse {
    slug: string;
    name: string;
    title: string;
    image?: string;
    /** 总览卡片小图（空 = 回退 image；与集合 icon 同语义） */
    icon?: string;
    description: string;
    root?: string;
    priority?: number;
    changefreq?: string;
    lastModified?: string;
    categories?: CategoryResponse[];
    /** 分类页内容与 SEO（2026-12-05） */
    seoTitle?: string;
    seoDescription?: string;
    h1?: string;
    introHtml?: string;
    buyingGuideHtml?: string;
    faq?: string;
    relatedBlogSlugs?: string;
    relatedCategorySlugs?: string;
    featuredProductSlugs?: string;
    sortRule?: string;
    robots?: string;
    ogImage?: string;
}

export interface RootResponse {
    slug: string;
    name: string;
    title: string;
    image?: string;
    /** 总览卡片小图（空 = 回退 image；与集合 icon 同语义） */
    icon?: string;
    description: string;
    root?: string;
    priority?: number;
    changefreq?: string;
    lastModified?: string;
    categories?: CategoryResponse[];
}

// 保持不变
export interface CategoryItem {
    slug: string;
    name: string;
    title: string;
    image?: string;
    /** 总览卡片小图（空 = 回退 image；与集合 icon 同语义） */
    icon?: string;
    description: string;
    priority: number;
    changefreq: string;
    root?: string;
    categories?: CategoryItem[];
    /** 分类页内容与 SEO（2026-12-05；运行时经 GET /api/V1/categories/detail 获取） */
    seoTitle?: string;
    seoDescription?: string;
    h1?: string;
    introHtml?: string;
    buyingGuideHtml?: string;
    faq?: string;
    relatedBlogSlugs?: string;
    relatedCategorySlugs?: string;
    featuredProductSlugs?: string;
    sortRule?: string;
    robots?: string;
    ogImage?: string;
}

export interface CategoriesData {
    category: {
        roots: CategoryItem[];
    };
}