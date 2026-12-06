// types/product.ts
import { Review } from './review';

export interface ProductResponse {
    id: number;
    slug: string;
    title: string;
    name: string;
    sourceVendor?: string;
    colors?: string[];
    categories?: string[];
    originalPrice: number;
    currentPrice: number;
    minOrder: string;
    description: string;
    image: string;
    /** 主图撑满显示（object-cover；false = 白底融合） */
    imageFull?: boolean;
    /** 第二主图（悬停图）：卡片 hover 交叉淡入显示，可空 */
    image2?: string;
    /** 悬停图撑满显示 */
    image2Full?: boolean;
    galleries?: Array<{
        url: string;
        alt?: string;
        type?: 'image' | 'video';
        poster?: string;
        /** 撑满显示（object-cover） */
        isFull?: boolean;
    }>;
    // 更新规格类型
    specifications?: Array<{
        specKey: string;
        specValue: string;
    }>;
    boxContents?: string;
    highlightData?: string;
    /** 详情内容区块（按 sortOrder 渲染；旧 highlightData/boxContents 兜底） */
    contentBlocks?: ContentBlock[];
    features?: string[];
    favorited?: boolean;
    color?: string;
    // 新增 SKU 相关字段
    productSkus?: ProductSku[];
    sku?: string;
    badge?: string;
    brand?: string;
    alt?: string;
    rating?: number;
    reviewCount?: number;
    status?: string;
    reviews?: Review[];
    updatedAt?: string;
    createdAt?: string;
}

export interface ProductListResponse {
    content: ProductResponse[];
    currentPage: number;
    pageSize: number;
    totalElements: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
}

export interface ProductSku {
    id: number;
    sku: string;
    color: string;
    size?: string;
    price?: number;
    stock: number;
    lockedStock: number;
    // SKU 图库（后端 product_sku_image，按 displayOrder 升序返回）
    images?: Array<{
        id?: number;
        url: string;
        alt?: string;
        displayOrder?: number;
        /** 撑满显示（object-cover；false = 白底融合） */
        isFull?: boolean;
    }>;
}

export interface HighlightData {
    title: string;
    body: string;
    image: string;
    imageBox: string;
    imageTail: string;
}

/** 产品详情内容区块（product_content_block） */
export interface ContentBlock {
    type: 'HIGHLIGHT' | 'BOX_CONTENTS' | string;
    title?: string;
    body?: string;
    /** HIGHLIGHT 约定 [主图, box图, tail图] */
    images?: string[];
    extra?: string;
    sortOrder?: number;
}