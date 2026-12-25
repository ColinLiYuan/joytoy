import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// 1. 定义 301 重定向规则 (Moved Permanently)
// 键是旧路径，值是新路径
const redirectMap: Record<string, string> = {
    '/toys/female-sex-toys/bullet-vibrators/matte-red-lipstick-bullet-vibes': '/toys/female-sex-toys/bullet-vibrators/dart-precision-bullet',
    '/toys/female-sex-toys/bullet-vibrators/bullet-vibes-5-color-522': '/toys/female-sex-toys/bullet-vibrators/rouge-lipstick-bullet',
    '/toys/male-sex-toys/male-masturbators/auto-suction-masturbator-fire': '/toys/male-sex-toys/masturbators/titan-electric-cup',
    '/toys/female-sex-toys/clit-vibrators/rose-vibes-tongue': '/toys/female-sex-toys/clit-vibrators/rose-licking-vibrator',
    '/toys/sex-toys/butt-plugs/medal-butt-plug-ht019': '/toys/sex-toys/butt-plugs/gem-remote-metal-plug',
    // the-pen 分类调整：wand-vibrators → g-spot-vibrators
    '/toys/female-sex-toys/wand-vibrators/the-pen': '/toys/female-sex-toys/g-spot-vibrators/the-pen',
    // 博客改 slug 301（SEO 迁移）
    '/blog/science-of-stamina-training-for-men': '/blog/stamina-training-edging-guide',
    '/blog/couples-play-introducing-toys-guide': '/blog/couples-play-guide',
    '/blog/battery-health-long-term-storage': '/blog/battery-care-charging-guide',
    '/blog/ultimate-toy-care-guide': '/blog/ultimate-cleaning-routine-toy-care',
    '/blog/decibel-test-quietest-vibrators': '/blog/quietest-vibrators-sound-engineering',
    '/blog/art-of-discreet-pleasure': '/blog/discreet-storage-solutions-guide',
    '/blog/best-male-masturbator-for-beginners': '/blog/male-masturbator-beginners-guide',
    // 商品改 slug 301
    '/toys/male-sex-toys/cock-rings/bond-textured-ring': '/toys/male-sex-toys/cock-rings/the-loop',
    // 分类 slug 升级为全路径（后端为准）：旧短链接跳转
    '/collections/new-arrivals': '/collections/all/new-arrivals',
    '/collections/best-sellers': '/collections/all/best-sellers',
    '/collections/pussy-masturbators': '/male-sex-toys/manual-strokers',
    '/female-sex-toys/bullet-vibrators/the-brush': 'https://www.mythtoy.com/toys/female-sex-toys/bullet-vibrators/the-brush',
    '/female-sex-toys/bullet-vibrators/the-rouge-ii': 'https://www.mythtoy.com/toys/female-sex-toys/bullet-vibrators/the-rouge-ii',
    '/contact': '/pages/contact',
    '/about': '/pages/about',
    // 博客文章下线 301 (主题最接近的存活文章)
    '/blog/the-autonomy-of-desire-reclaiming-self-care': '/blog/the-loneliness-epidemic-and-sensory-connection',
};

// 2. 定义 410 删除规则 (Gone)
// 使用 Set 提高查找性能 (O(1))，比数组 includes (O(n)) 快
const gonePaths = new Set([
    '/$',
    '/female-sex-toys/nipple-toys/quiet-nipple-pleasure',
    '/female-sex-toys/bullet-vibrators/matte-red-lipstick-bullet-vibes',
    '/sex-toys/butt-plugs/medal-butt-plug-HT019',
    '/male-sex-toys/pussy-masturbators/life-like-miru',
    '/products/vibrator-g-sucking-usb-szm',
    '/products/vibrator-silicone-sucking-mirro',
    '/membership',
    '/products/suction-sex-toy-soft-szm',
    '/products/sex-doll-vagina-dghs',
    '/collections/male-sex-toys/pocket-pussy',
    '/collections/female-sex-toys/fairy-dildos',
    '/collections/sex-toys/pocket-pussy',
    '/toys/male-sex-toys/sex-doll/mini-sex-doll-cui',
    '/collections/sex-toys/vibrator',
    '/collections/male-sex-toys/silicone-male-masturbator',
    '/toys/female-sex-toys/clit-suction-vibrators/suction-sex-toy-soft-szm',
    '/toys/female-sex-toys/clit-suction-vibrators/squirrel-auto-suction-vibes',
    '/toys/female-sex-toys/clit-suction-vibrators/charming-vibes',
    '/toys/female-sex-toys/vibrators/vibrators-g-sucking-usb-szm',
    '/toys/female-sex-toys/vibrators/suction-sex-toy-soft-szm',
    '/toys/female-sex-toys/vibrator/suction-sex-toy-soft-szm',
    '/toys/female-sex-toys/vibrator/vibrator-g-sucking-usb-szm',
    '/toys/male-sex-toys/nipple-toys',
    '/toys/male-sex-toys/sex-doll/sex-doll-vagina-dghs',
    '/toys/male-sex-toys/pocket-pussy/funny-peach-pussy',
    '/toys/male-sex-toys/pocket-pussy/realistic-pocket-pussy-snow',
    '/toys/male-sex-toys/pocket-pussy/realistic-pocket-pussy-south',
    '/toys/male-sex-toys/pocket-pussy/realistic-pocket-pussy-dream',
    '/collections/vibrator',
    '/collections/sextoy',
    '/collections/pocket-pussy',
    '/collections/female-sex-toys/realistic-dildos',
    '/collections/lingerie/cos-play',
    '/collections/sex-lingerie',
    '/male-sex-toys/male-masturbators/auto-suction-masturbator-fire',
    '/female-sex-toys/clit-vibrators/charming-vibes',
    '/collections/male-sex-toys/sex-doll',
    '/collections/female-sex-toys/vibrators',
    '/collections/new',
    '/collections/male',
    '/collections/fairy-dildos',
    '/collections/valentine',
    '/collections/nipple-toys',
    '/collections/silicone-male-masturbator',
    '/collections/female',
    // 新增下架产品路径
    '/sex-toys/butt-plugs/gem-remote-metal-plug',
    '/female-sex-toys/g-spot-vibrators/the-emerald',
    '/male-sex-toys/male-masturbators/the-shadow',
    '/male-sex-toys/male-masturbators/realistic-pocket-pussy-snow',
    '/female-sex-toys/wand-vibrators/scepter-smart-wand',
    '/blog/why-do-men-sleep-after-sex',
    '/female-sex-toys/g-spot-vibrators/the-link',
    '/toys/female-sex-toys/clit-vibrators/secret-wearable-app-vibe',
    '/toys/male-sex-toys/prostate-toys/remote-control-p-vibrator',
    '/toys/female-sex-toys/clit-vibrators/power-clit-vibrator',
    '/toys/female-sex-toys/g-spot-vibrators/g-spot-green-191',
    '/toys/male-sex-toys/male-masturbators/funny-peach-pussy',
    '/toys/female-sex-toys/g-spot-vibrators/charming-vibes',
    '/toys/female-sex-toys/dildos/realistic-dildos-aley',
    '/toys/sex-toys/butt-plugs/medal-butt-plug-HT019',
    '/female-sex-toys/rabbit-vibrators/mythtoy-jade-rabbit-heated',
    '/male-sex-toys/pussy-masturbators/realistic-pocket-pussy-dream',
    '/female-sex-toys/bullet-vibrators/dart-precision-bullet',
    '/toys/male-sex-toys/male-masturbators/auto-suction-masturbator-fire',
    // 下架产品
    '/toys/female-sex-toys/clit-vibrators/vibrator-g-sucking-usb-szm',
    '/toys/female-sex-toys/clit-vibrators/squirrel-auto-suction-vibes',
    '/toys/male-sex-toys/pussy-masturbators/silicone-life-like-pussy',
    '/toys/female-sex-toys/clit-vibrators/suction-sex-toy-soft-szm',
    '/toys/male-sex-toys/male-masturbators/realistic-pocket-pussy-snow',
    '/toys/male-sex-toys/pussy-masturbators/realistic-pocket-pussy-dream',
    '/toys/male-sex-toys/sex-dolls/sex-doll-linda',
]);

// 3. 定义 410 前缀匹配规则
const gonePrefixes = [
    '/collections/vibrators',
    '/products'
];

export async function middleware(request: NextRequest) {
    const { pathname, searchParams } = request.nextUrl;

    // 0. 埋点请求边缘直连后端：不经过 serverless 函数（不消耗 Fluid CPU），数据实时落服务器
    if (pathname.startsWith('/api/V1/analytics/')) {
        const backend = process.env.NEXT_PUBLIC_BACKEND_BASE_URL
            || process.env.BACKEND_BASE_URL
            || 'http://47.82.116.234:9359';
        const target = `${backend}${pathname}${request.nextUrl.search}`;
        const headers = new Headers(request.headers);
        headers.set('Host', new URL(backend).host);
        headers.delete('accept-encoding');
        headers.delete('content-length');
        try {
            const res = await fetch(target, {
                method: request.method,
                headers,
                body: request.method === 'GET' || request.method === 'HEAD'
                    ? undefined
                    : await request.text(),
                redirect: 'manual',
            });
            return new NextResponse(res.body, { status: res.status, headers: res.headers });
        } catch {
            return NextResponse.json({ success: false, message: 'analytics proxy error' }, { status: 502 });
        }
    }

    // 1. 跳过其他 API 路由和静态资源
    if (pathname.startsWith('/api/') || pathname.startsWith('/_next/')) {
        return NextResponse.next();
    }

    // 注意：www 重定向由 Vercel 自动处理，不需要在 middleware 中处理
    // 避免与 Vercel 的域名配置冲突

    // 1. 移除 ?page=0 参数
    if (searchParams.get('page') === '0') {
        const url = request.nextUrl.clone();
        searchParams.delete('page');
        url.search = searchParams.toString();
        return NextResponse.redirect(url, { status: 301 });
    }

    // 2. 处理 301 重定向
    if (redirectMap[pathname]) {
        const destination = new URL(redirectMap[pathname], request.url);
        return NextResponse.redirect(destination, { status: 301 });
    }

    // 2.0 处理 410 删除 - 精确匹配（在前缀重定向之前，避免误重定向）
    if (gonePaths.has(pathname)) {
        return new Response('Gone', { status: 410, headers: { 'Content-Type': 'text/plain', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' } });
    }

    // 2.1 处理 /female-sex-toys/* 重定向到 /toys/female-sex-toys/*
    if (pathname.startsWith('/female-sex-toys/')) {
        const newPath = pathname.replace('/female-sex-toys/', '/toys/female-sex-toys/');
        const destination = new URL(newPath + request.nextUrl.search, request.url);
        return NextResponse.redirect(destination, { status: 301 });
    }

    // 2.2 处理 /male-sex-toys/* 重定向到 /toys/male-sex-toys/*
    if (pathname.startsWith('/male-sex-toys/')) {
        const newPath = pathname.replace('/male-sex-toys/', '/toys/male-sex-toys/');
        const destination = new URL(newPath + request.nextUrl.search, request.url);
        return NextResponse.redirect(destination, { status: 301 });
    }

    // 2.3 处理 /sex-toys/* 重定向到 /toys/sex-toys/*
    if (pathname.startsWith('/sex-toys/')) {
        const newPath = pathname.replace('/sex-toys/', '/toys/sex-toys/');
        const destination = new URL(newPath + request.nextUrl.search, request.url);
        return NextResponse.redirect(destination, { status: 301 });
    }

    // 2.4 处理 /lingerie/* 重定向到 /toys/lingerie/*
    if (pathname.startsWith('/lingerie/')) {
        const newPath = pathname.replace('/lingerie/', '/toys/lingerie/');
        const destination = new URL(newPath + request.nextUrl.search, request.url);
        return NextResponse.redirect(destination, { status: 301 });
    }

    // 4. 处理 410 删除 - 前缀匹配
    for (const prefix of gonePrefixes) {
        if (pathname.startsWith(prefix)) {
            return new Response('Gone', { status: 410, headers: { 'Content-Type': 'text/plain', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' } });
        }
    }

    return NextResponse.next();
}

// Config 主要是为了性能，让 Middleware 只在特定路径触发：
// 1) 埋点接口（边缘直连后端）；2) 页面路径（301/410 等重定向）；其他 /api 不经过
export const config = {
    matcher: [
        '/api/V1/analytics/:path*',
        '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
}
