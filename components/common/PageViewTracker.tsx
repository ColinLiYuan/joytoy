'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

/**
 * 页面访问埋点（本地缓冲 + 批量上报，降低 Vercel 函数调用）：
 * - 每次浏览写入 localStorage 队列（不立即发请求）
 * - 队列攒满 100 条 → 一次 POST 批量上报
 * - 队列里有超过 10 分钟的旧数据 → 定时兜底上报（低流量不滞留）
 * - 页面关闭（pagehide）→ fetch keepalive 把剩余发掉，尽量不丢
 */
const QUEUE_KEY = 'pvQueue'
const FLUSH_THRESHOLD = 100
const MAX_QUEUE = 200
const OLD_DATA_MS = 10 * 60 * 1000

interface PvItem {
    page: string
    referrer: string
    title: string
    ts: number
}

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
    } catch { /* 存储失败静默 */ }
}

async function flushQueue() {
    const items = readQueue()
    if (items.length === 0) return
    try {
        const res = await fetch('/api/V1/analytics/pageviews/batch', {
            method: 'POST',
            keepalive: true,
            headers: {
                'Content-Type': 'application/json',
                'X-Session-Id': getSessionId(),
            },
            body: JSON.stringify(items),
        })
        if (res.ok) {
            writeQueue([])
        }
        // 失败保留队列，下次再试
    } catch { /* 静默 */ }
}

export default function PageViewTracker() {
    const pathname = usePathname()
    const lastPath = useRef<string>('')

    // 入队：每次浏览一条；满 100 条立即冲刷
    useEffect(() => {
        if (!pathname || lastPath.current === pathname) return
        lastPath.current = pathname

        const queue = readQueue()
        queue.push({
            page: pathname,
            referrer: document.referrer || '',
            title: document.title || '',
            ts: Date.now(),
        })
        writeQueue(queue)

        if (queue.length >= FLUSH_THRESHOLD) {
            flushQueue()
        }
    }, [pathname])

    // 兜底定时冲刷：旧数据（>10 分钟）不滞留
    useEffect(() => {
        const timer = setInterval(() => {
            const queue = readQueue()
            if (queue.length === 0) return
            if (queue.length >= FLUSH_THRESHOLD) {
                flushQueue()
                return
            }
            const oldest = queue[0]?.ts || 0
            if (oldest > 0 && Date.now() - oldest > OLD_DATA_MS) {
                flushQueue()
            }
        }, 60 * 1000)
        return () => clearInterval(timer)
    }, [])

    // 页面关闭：剩余数据 keepalive 发掉
    useEffect(() => {
        const onHide = () => {
            if (readQueue().length > 0) {
                flushQueue()
            }
        }
        window.addEventListener('pagehide', onHide)
        return () => window.removeEventListener('pagehide', onHide)
    }, [])

    return null
}
