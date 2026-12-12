'use client';

import { useState } from 'react';

export const EXPORT_RUN_LIMIT = 6;

declare global {
  interface Window {
    RunShareHtml?: {
      save(element: Element, filename: string, options?: { omit?: string; description?: string }): Promise<void>;
      chartPoints(element: Element): { x: number; text: string }[];
    };
  }
}

export default function SaveHtmlButton({ apiBase, ready }: { apiBase: string; ready: boolean }) {
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!ready) return;
    setBusy(true);
    try {
      if (!window.RunShareHtml?.chartPoints) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = `${apiBase}/run-share-html.js?v=20261213-6`;
          script.onload = () => { script.remove(); resolve(); };
          script.onerror = () => { script.remove(); reject(new Error('HTML保存機能を読み込めません。')); };
          document.head.append(script);
        });
      }
      const page = document.getElementById('run-page');
      if (!page || !window.RunShareHtml) throw new Error('画面を読み込んでから保存してください。');
      if (!page.querySelector('[id^="run-card-"]')) throw new Error('ラン一覧の読み込み完了後に保存してください。');
      const charts = page.querySelectorAll('[data-html-export-only] [data-export-chart-values]');
      if (charts.length !== 2) throw new Error('保存用グラフの読み込み完了後に保存してください。');
      for (const chart of charts) {
        window.RunShareHtml.chartPoints(chart);
      }
      const remainingCards = Array.from(page.querySelectorAll('[id^="run-card-"]'))
        .slice(EXPORT_RUN_LIMIT)
        .map(card => `#${CSS.escape(card.id)}`);
      await window.RunShareHtml.save(page, `runs-${new Date().toISOString().slice(0, 10)}.html`, {
        omit: ['header', '.fixed', '[role="dialog"]', '[data-html-export-omit]', ...remainingCards].join(', '),
        description: 'AntiGravity Next — 先頭6件までのランとその推移グラフ',
      });
    } catch (error) {
      alert(error instanceof Error ? error.message : 'HTMLを保存できませんでした。');
    } finally {
      setBusy(false);
    }
  }

  return <button type="button" data-html-export-omit disabled={busy || !ready} onClick={save}
    className="ml-auto shrink-0 rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
    {busy ? 'HTML作成中…' : ready ? 'HTML保存' : 'ランデータ読み込み待ち'}
  </button>;
}
