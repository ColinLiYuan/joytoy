// scripts/generate-color-map.mjs
// 从后端颜色字典（GET /api/V1/filters/color-map，公开）生成 lib/constants/color-map-generated.ts：
//   GENERATED_COLORS  = { 小写英文名: hex }
//   GENERATED_COLOR_ZH = { 英文名: 中文名 }
// 后端未部署/失败时生成空映射（非致命，回退本地 COLOR_SYSTEM），避免阻塞前端构建。
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// 同 category-data：BACKEND_BASE_URL 优先，兜底生产后端直连（不走 Vercel 边缘）
const BACKEND = process.env.BACKEND_BASE_URL
  || process.env.NEXT_PUBLIC_BACKEND_BASE_URL
  || 'http://47.82.116.234:9359';

const OUTPUT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../lib/constants/color-map-generated.ts'
);

const writeEmpty = (note) => {
  const ts = `// lib/constants/color-map-generated.ts
// ⚠️ 由 scripts/generate-color-map.mjs 生成；${note}
export const GENERATED_COLORS: Record<string, string> = {};
export const GENERATED_COLOR_ZH: Record<string, string> = {};
`;
  writeFileSync(OUTPUT, ts, 'utf-8');
};

if (process.env.SKIP_COLOR_SYNC === '1') {
  console.log('[color-sync] SKIP_COLOR_SYNC=1，跳过颜色字典同步');
  writeEmpty('已跳过同步（SKIP_COLOR_SYNC=1）');
  process.exit(0);
}

console.log(`[color-sync] 拉取颜色字典: ${BACKEND}/api/V1/filters/color-map`);
try {
  const res = await fetch(`${BACKEND}/api/V1/filters/color-map`, {
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: 'application/json' },
  });
  const body = await res.json();
  if (!res.ok || !body?.success) {
    console.warn(`[color-sync] 接口不可用（HTTP ${res.status}），回退本地颜色配置`);
    writeEmpty('后端接口不可用，回退本地 COLOR_SYSTEM');
    process.exit(0);
  }
  const items = Array.isArray(body.data) ? body.data : [];
  const colors = {};
  const zh = {};
  for (const item of items) {
    if (!item?.label) continue;
    if (item.value) colors[String(item.label).toLowerCase()] = item.value;
    if (item.labelZh) zh[item.label] = item.labelZh;
  }
  const ts = `// lib/constants/color-map-generated.ts
// ⚠️ 由 scripts/generate-color-map.mjs 生成（构建时从后端 /api/V1/filters/color-map 拉取），请勿手改；
//    颜色字典在 admin「字典管理」维护（label 英文名 / labelZh 中文名 / value hex 色值）。
export const GENERATED_COLORS: Record<string, string> = ${JSON.stringify(colors, null, 4)};
export const GENERATED_COLOR_ZH: Record<string, string> = ${JSON.stringify(zh, null, 4)};
`;
  writeFileSync(OUTPUT, ts, 'utf-8');
  console.log(`[color-sync] 已生成（颜色 ${Object.keys(colors).length} 个）`);
} catch (e) {
  console.warn(`[color-sync] 拉取失败（${e.message}），回退本地颜色配置`);
  writeEmpty('后端接口不可用，回退本地 COLOR_SYSTEM');
}
