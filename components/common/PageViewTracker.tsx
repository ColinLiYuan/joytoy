'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

/**
 * 页面访问埋点（实时直发，经 Vercel 边缘直连后端，不消耗函数 CPU）：
 * - 每次导航：发送「上一页」的事件（带停留时长）
 * - 页面关闭（pagehide）：发送当前页事件（带停留时长，keepalive）
 * - 一次性迁移：把旧客户端队列方案（pvQueue/pvArchive）里攒的数据批量补发后清掉
 */
interface PvItem {
    page: string
    referrer: string
    title: string
    ts: number
    durationMs?: number
    utmSource?: string
    utmMedium?: string
    utmCampaign?: string
}

function getSessionId(): string {
    if (typeof document === 'undefined') return ''
    try {
        // 优先购物车会话（httpOnly，购物车操作后才有）
        const match = document.cookie.match(/(?:^|;\s*)CART_SESSION_ID=([^;]*)/)
        if (match) return match[1]
        // 兜底：自生成稳定会话 ID，存非 httpOnly cookie（30 天），保证纯浏览也有唯一会话
        const fallback = document.cookie.match(/(?:^|;\s*)ANALYTICS_SESSION_ID=([^;]*)/)
        if (fallback) return fallback[1]
        const id = 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 9)
        document.cookie = `ANALYTICS_SESSION_ID=${id}; max-age=2592000; path=/; sameSite=lax`
        return id
    } catch {
        return ''
    }
}

function getAccessToken(): string | null {
    if (typeof window === 'undefined') return null
    try {
        const local = localStorage.getItem('accessToken')
        if (local) return local
        const m = document.cookie.match(/(?:^|;\s*)accessToken=([^;]*)/)
        return m ? decodeURIComponent(m[1]) : null
    } catch {
        return null
    }
}

/** 埋点请求头：会话 ID +（登录态）账号令牌——登录后行为按账号归属 */
function trackingHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Session-Id': getSessionId(),
    }
    const token = getAccessToken()
    if (token) headers['Authorization'] = `Bearer ${token}`
    return headers
}

async function sendOne(item: PvItem) {
    try {
        await fetch('/api/V1/analytics/pageview', {
            method: 'POST',
            keepalive: true,
            headers: trackingHeaders(),
            body: JSON.stringify(item),
        })
    } catch { /* 静默 */ }
}

function buildItem(page: string): PvItem {
    const item: PvItem = {
        page,
        referrer: document.referrer || '',
        title: document.title || '',
        ts: Date.now(),
    }
    try {
        const sp = new URLSearchParams(window.location.search)
        const s = sp.get('utm_source')
        const m = sp.get('utm_medium')
        const c = sp.get('utm_campaign')
        if (s) item.utmSource = s
        if (m) item.utmMedium = m
        if (c) item.utmCampaign = c
    } catch { /* 静默 */ }
    return item
}

/** 一次性补发旧方案遗留数据（pvQueue + pvArchive），发完即清 */
async function flushLegacyQueues() {
    try {
        const raw = localStorage.getItem('pvQueue')
        const rawArchive = localStorage.getItem('pvArchive')
        localStorage.removeItem('pvQueue')
        localStorage.removeItem('pvArchive')
        localStorage.removeItem('pvAttempts')
        const arr = raw ? JSON.parse(raw) : []
        const archive = rawArchive ? JSON.parse(rawArchive) : []
        const merged = [...(Array.isArray(arr) ? arr : []), ...(Array.isArray(archive) ? archive : [])]
            .slice(0, 100)
            .map((i: any) => ({
                page: i?.page,
                referrer: i?.referrer,
                title: i?.title,
                ts: i?.ts,
                durationMs: i?.durationMs,
                utmSource: i?.utmSource,
                utmMedium: i?.utmMedium,
                utmCampaign: i?.utmCampaign,
            }))
            .filter((i: any) => i.page && i.ts)
        if (merged.length === 0) return
        await fetch('/api/V1/analytics/pageviews/batch', {
            method: 'POST',
            keepalive: true,
            headers: trackingHeaders(),
            body: JSON.stringify(merged),
        })
    } catch { /* 静默 */ }
}

let pending: PvItem | null = null
let pageStartTs = 0

export default function PageViewTracker() {
    const pathname = usePathname()
    const lastPath = useRef<string>('')

    // 导航：发上一页（带停留时长），登记当前页
    useEffect(() => {
        if (!pathname || lastPath.current === pathname) return
        lastPath.current = pathname

        flushLegacyQueues()

        const now = Date.now()
        if (pending) {
            const prev = { ...pending, durationMs: Math.max(0, now - pageStartTs) }
            pending = null
            sendOne(prev)
        }
        pending = buildItem(pathname)
        pageStartTs = now
    }, [pathname])

    // 页面关闭/切走：发当前页（带停留时长）。
    // pagehide 之外再挂 visibilitychange（hidden）兜底——直接关标签页、切后台时
    // pagehide 不一定触发，hidden 更可靠；双保险保证单页访问也能记到统计。
    useEffect(() => {
        const flushPending = () => {
            if (!pending) return
            const item = { ...pending, durationMs: Math.max(0, Date.now() - pageStartTs) }
            pending = null
            sendOne(item)
        }
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') {
                flushPending()
            }
        }
        window.addEventListener('pagehide', flushPending)
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
            window.removeEventListener('pagehide', flushPending)
            document.removeEventListener('visibilitychange', onVisibility)
        }
    }, [])

    return null
}
