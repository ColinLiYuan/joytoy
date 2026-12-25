'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

/**
 * 页面访问埋点（本地缓冲 + 批量上报，降低 Vercel 函数调用）：
 * - 每次浏览写入 localStorage 队列，不立即发请求
 * - 队列攒满 100 条发送
 * - 攒不满时兜底：队列最旧数据超过 24 小时 → 发送（每天最多一次左右）
 * - 发送失败自动重试，最多 3 次（10s / 60s 间隔）
 * - 3 次都失败：整批丢到历史存档（pvArchive），不再发送
 * 行为分析字段：durationMs（页面停留时长，离开时回填上一页）、utm_source/medium/campaign
 */
const QUEUE_KEY = 'pvQueue'
const ATTEMPTS_KEY = 'pvAttempts'
const ARCHIVE_KEY = 'pvArchive'
const FLUSH_THRESHOLD = 100
const MAX_QUEUE = 200
const MAX_ARCHIVE = 500
const STALE_MS = 24 * 60 * 60 * 1000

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

/** 当前页面进入时间（模块级；离开时回填上一页停留时长） */
let pageStartTs = 0
let lastItemTs = 0

function getSessionId(): string {
    if (typeof document === 'undefined') return ''
    try {
        const match = document.cookie.match(/(?:^|;\s*)CART_SESSION_ID=([^;]*)/)
        return match ? match[1] : ''
    } catch {
        return ''
    }
}

function readQueue(): PvItem[] {
    try {
        const raw = localStorage.getItem(QUEUE_KEY)
        const arr = raw ? JSON.parse(raw) : []
        return Array.isArray(arr) ? arr : []
    } catch {
        return []
    }
}

function writeQueue(items: PvItem[]) {
    try {
        localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(0, MAX_QUEUE)))
    } catch { /* 静默 */ }
}

function readAttempts(): number {
    try {
        const n = parseInt(localStorage.getItem(ATTEMPTS_KEY) || '0', 10)
        return Number.isFinite(n) ? n : 0
    } catch {
        return 0
    }
}

function writeAttempts(n: number) {
    try {
        localStorage.setItem(ATTEMPTS_KEY, String(n))
    } catch { /* 静默 */ }
}

/** 3 次失败 → 丢历史存档 */
function archive(items: PvItem[]) {
    try {
        const raw = localStorage.getItem(ARCHIVE_KEY)
        const arr = raw ? JSON.parse(raw) : []
        const merged = Array.isArray(arr) ? [...arr, ...items] : [...items]
        localStorage.setItem(ARCHIVE_KEY, JSON.stringify(merged.slice(-MAX_ARCHIVE)))
    } catch { /* 静默 */ }
}

let retryTimer: ReturnType<typeof setTimeout> | null = null
let flushing = false

async function flushQueue() {
    if (flushing) return
    const items = readQueue()
    if (items.length === 0) return

    flushing = true
    let ok = false
    try {
        const res = await fetch('/api/V1/analytics/pageviews/batch', {
            method: 'POST',
            keepalive: true,
            headers: {
                'Content-Type': 'application/json',
                'X-Session-Id': getSessionId(),
            },
            body: JSON.stringify(items.slice(0, FLUSH_THRESHOLD)),
        })
        ok = res.ok
    } catch { /* 请求失败，走重试 */ }

    if (ok) {
        // 发送成功：从队列移除已发送部分，重试计数清零
        writeQueue(items.slice(FLUSH_THRESHOLD))
        writeAttempts(0)
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
        flushing = false
        return
    }

    // 失败：最多重试 3 次（10s / 60s 后），3 次都失败丢历史存档
    const attempts = readAttempts() + 1
    if (attempts >= 3) {
        archive(items.slice(0, FLUSH_THRESHOLD))
        writeQueue(items.slice(FLUSH_THRESHOLD))
        writeAttempts(0)
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
    } else {
        writeAttempts(attempts)
        if (retryTimer) clearTimeout(retryTimer)
        retryTimer = setTimeout(() => { retryTimer = null; flushQueue() }, attempts === 1 ? 10000 : 60000)
    }
    flushing = false
}

export default function PageViewTracker() {
    const pathname = usePathname()
    const lastPath = useRef<string>('')

    // 入队：每次浏览一条；回填上一页停留时长；满 100 条发送
    useEffect(() => {
        if (!pathname || lastPath.current === pathname) return
        lastPath.current = pathname

        const now = Date.now()

        // 回填上一页停留时长
        if (pageStartTs > 0 && lastItemTs > 0) {
            const queue = readQueue()
            const prevIdx = queue.findIndex(i => i.ts === lastItemTs)
            if (prevIdx >= 0 && queue[prevIdx].durationMs == null) {
                queue[prevIdx] = { ...queue[prevIdx], durationMs: Math.max(0, now - pageStartTs) }
                writeQueue(queue)
            }
        }

        // UTM 参数
        const searchParams = new URLSearchParams(window.location.search)
        const utmSource = searchParams.get('utm_source') || undefined
        const utmMedium = searchParams.get('utm_medium') || undefined
        const utmCampaign = searchParams.get('utm_campaign') || undefined

        const item: PvItem = {
            page: pathname,
            referrer: document.referrer || '',
            title: document.title || '',
            ts: now,
        }
        if (utmSource) item.utmSource = utmSource
        if (utmMedium) item.utmMedium = utmMedium
        if (utmCampaign) item.utmCampaign = utmCampaign

        const queue = readQueue()
        queue.push(item)
        writeQueue(queue)
        lastItemTs = now
        pageStartTs = now

        if (queue.length >= FLUSH_THRESHOLD) {
            flushQueue()
        } else {
            maybeFlushStale()
        }
    }, [pathname])

    // 兜底：攒不满 100 条时，队列里最旧数据超过 24 小时就发送（每天最多一次左右）
    const maybeFlushStale = () => {
        const queue = readQueue()
        if (queue.length === 0) return
        const oldest = queue[0]?.ts || 0
        if (oldest > 0 && Date.now() - oldest > STALE_MS) {
            flushQueue()
        }
    }

    useEffect(() => {
        const timer = setInterval(maybeFlushStale, 60 * 60 * 1000)
        return () => clearInterval(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // 页面关闭：回填当前页停留时长，并用 keepalive 把本次会话数据发出去
    // （一次会话一个请求；数据当天可见，不用等攒满 100 条）
    useEffect(() => {
        const onHide = () => {
            if (pageStartTs <= 0 || lastItemTs <= 0) return
            const now = Date.now()
            const queue = readQueue()
            const idx = queue.findIndex(i => i.ts === lastItemTs)
            if (idx >= 0 && queue[idx].durationMs == null) {
                queue[idx] = { ...queue[idx], durationMs: Math.max(0, now - pageStartTs) }
                writeQueue(queue)
            }
            flushQueue()
        }
        window.addEventListener('pagehide', onHide)
        return () => window.removeEventListener('pagehide', onHide)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    return null
}
