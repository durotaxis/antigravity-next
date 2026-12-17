# COROS受信エラーの引き継ぎ

2026-12-17（JST）

## 実機で報告された症状

- 新画面でCOROSから受信した際のエラーは「必要なCOROS MCPツールがありません」。
- `.ctx.fit` で終わるFITファイルも識別できなかった。

PCで実行中だったコミット、アプリ側の `tools/list` の実レスポンス、`.ctx.fit` を含む実レスポンスは未確認。

## 取り込み停止箇所

### 1. MCPツール名

`coros_direct_mcp.js` の手動受信は、MCPクライアントを開いて `listTools()` の結果を取得してから、名前でツールを選ぶ。今回の文言は、その一覧に呼び出す名前が見つからないときにアプリが出す。OAuth接続の失敗を示す文言ではない。

- `main` の手動受信は `getActivityDetail` を固定で呼ぶ。引数の組み立てが欠落ツール名を表示しないため、実機の文言だけでは欠けていた名前を確定できない。
- COROSの現行ツールガイドでは、活動の集計は `queryActivitySummary`。`queryActivityDetail` は機材・天候などを返す別ツール。
- `fix/coros-activity-summary` は `getActivityDetail` が公開されていればそれを使い、公開されていなければ `queryActivitySummary` を呼ぶ。ツールが見つからない場合は不足した名前もエラーに表示する。
- 公式ガイドに載っている `querySportRecords`、`queryActivitySummary`、`queryActivityDetail`、`queryActivityFitFileDownloadUrls` を返すスタブで、`main` は報告と同じ文言を出し、修正ブランチは `queryActivitySummary` を選ぶことを確認した。

[mainの呼び出し](https://github.com/durotaxis/antigravity-next/blob/7e1ddedfc650ad1e22ac78b87bddd70ddefc94be/coros_direct_mcp.js#L258-L310) · [ブランチの呼び出し](coros_direct_mcp.js#L258-L278) · [COROS公式ツールガイド](https://github.com/coroslab/COROS-MCP/blob/main/docs/en/tools.md#queryactivitysummary)

### 2. `.ctx.fit` のファイル名

`fitUrl()` は、COROSが返すテキスト形式のダウンロード案内で、ファイル名の本体に `[A-Za-z0-9_-]+` を要求する。このため途中にドットがある `run.ctx.fit` は、FITをダウンロードする前に「活動のFIT URLを一意に特定できません。」で止まる。修正ブランチの関数に合成した応答を渡し、`run.fit` と `run_ctx.fit` は通り、`run.ctx.fit` は落ちることを確認した。

再現用の応答形式

```text
Activity FIT file download URL(s):
1. run.ctx.fit
   https://files.coros.com/sample.fit
```

[ファイル名とURLの検証](coros_direct_mcp.js#L156-L181)

## PC側Codexで確認する順序

1. 実行中のAPIサーバーが使っているチェックアウトとコミットを確認する。対象のCOROS受信で `tools/list` が返すツール名と、エラー全文に不足ツール名が付くかを確認する。
2. `queryActivitySummary` を選ぶ状態で、対象のラン1件がFIT URL取得まで進むか確認する。概要と機材詳細のツールは使い分ける。
3. 実レスポンスでも `.ctx.fit` がファイル名として返る場合は、テキスト応答のファイル名判定を対応させる。ファイル名をパスとして使わず、既存の1件限定、公式COROSのHTTPSホスト、FITバイナリの検証を通して取り込む。
4. `coros_direct_mcp.test.js` で現行ツール名だけを公開する応答と、途中にドットのあるファイル名のケースを確認する。その後、新画面の受信結果と旧画面RUN ANALYZERでのCOROS FIT選択を実機で確認する。

このコミットは引き継ぎ文書の追加のみ。実機での再受信やフルテストは未実施。
