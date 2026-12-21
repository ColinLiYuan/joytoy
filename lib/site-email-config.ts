// lib/site-email-config.ts
// 站点邮件收件配置（server 端模块）：读后端公开接口 /api/V1/site/email-config，
// 运营在 admin 站点配置页修改；读取失败/未配置时回退默认值（fail-open，照常发信）。

import { SITE_HEADERS } from '@/lib/api-config';

const BACKEND_URL = process.env.BACKEND_BASE_URL
    || (process.env.NODE_ENV === 'development' ? 'http://localhost:9356' : 'http://47.82.116.234:9359');

export interface SiteEmailConfig {
    /** 客服邮箱（订单邮件模板展示） */
    supportAddress: string;
    /** 联系表单收件 */
    contactTo: string;
    /** Pioneer 申请收件 */
    pioneerTo: string;
    /** 新订阅通知收件 */
    newsletterNotifyTo: string;
    /** 批发申请收件 */
    wholesaleTo: string;
    /** Waitlist 通知收件 */
    waitlistTo: string;
}

const DEFAULTS: SiteEmailConfig = {
    supportAddress: 'support@mythtoy.com',
    contactTo: 'support@mythtoy.com',
    pioneerTo: 'support@mythtoy.com',
    newsletterNotifyTo: 'support@mythtoy.com',
    wholesaleTo: 'wholesale@mythtoy.com',
    waitlistTo: 'support@mythtoy.com',
};

/** 读取站点邮件收件配置（带 5 分钟缓存；任何失败回退默认值） */
export async function getSiteEmailConfig(): Promise<SiteEmailConfig> {
    try {
        const res = await fetch(`${BACKEND_URL}/api/V1/site/email-config`, {
            headers: SITE_HEADERS,
            next: { revalidate: 300 },
        });
        if (!res.ok) return DEFAULTS;
        const json = await res.json();
        const data: Record<string, unknown> = json?.data ?? {};
        const pick = (key: keyof SiteEmailConfig): string => {
            const v = data[key];
            return typeof v === 'string' && v.trim() ? v.trim() : DEFAULTS[key];
        };
        return {
            supportAddress: pick('supportAddress'),
            contactTo: pick('contactTo'),
            pioneerTo: pick('pioneerTo'),
            newsletterNotifyTo: pick('newsletterNotifyTo'),
            wholesaleTo: pick('wholesaleTo'),
            waitlistTo: pick('waitlistTo'),
        };
    } catch (err) {
        console.warn('[SiteEmailConfig] 读取邮件收件配置失败，使用默认值:', err);
        return DEFAULTS;
    }
}
